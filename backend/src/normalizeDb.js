import { db } from './db.js'

/**
 * Safe, idempotent 3NF/BCNF normalization layer for Smart School AI.
 * Adds canonical lookup tables + FK-friendly indexes without losing any existing rows.
 */
export function initNormalizationLayer() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS designations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      db_event_type TEXT NOT NULL CHECK (db_event_type IN ('Holiday', 'Event', 'Exam'))
    );

    CREATE TABLE IF NOT EXISTS notification_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_status_map (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ui_label TEXT NOT NULL UNIQUE,
      db_status TEXT NOT NULL CHECK (db_status IN ('Present', 'Absent', 'Late', 'Half-day', 'Approved Leave'))
    );
  `)

  // Seed canonical departments from all existing tables (zero duplication!)
  const insDept = db.prepare('INSERT OR IGNORE INTO departments (name) VALUES (?)')
  const deptSources = [
    'SELECT name AS v FROM staff_departments',
    "SELECT DISTINCT department AS v FROM users WHERE COALESCE(department, '') != ''",
    "SELECT DISTINCT department AS v FROM staff_profiles WHERE COALESCE(department, '') != ''",
    "SELECT DISTINCT department AS v FROM sub_admin_role_templates WHERE COALESCE(department, '') != ''",
  ]
  for (const sql of deptSources) {
    try {
      for (const r of db.prepare(sql).all()) {
        if (r.v && String(r.v).trim()) insDept.run(String(r.v).trim())
      }
    } catch {}
  }

  // Seed canonical designations from existing rows
  const insDesig = db.prepare('INSERT OR IGNORE INTO designations (name) VALUES (?)')
  for (const sql of [
    "SELECT DISTINCT designation AS v FROM users WHERE COALESCE(designation, '') != ''",
    "SELECT DISTINCT designation AS v FROM staff_profiles WHERE COALESCE(designation, '') != ''",
  ]) {
    try {
      for (const r of db.prepare(sql).all()) {
        if (r.v && String(r.v).trim()) insDesig.run(String(r.v).trim())
      }
    } catch {}
  }

  // Seed canonical event categories -> constrained school_events.event_type
  const insCat = db.prepare('INSERT OR IGNORE INTO event_categories (name, db_event_type) VALUES (?, ?)')
  const cats = [
    ['Event', 'Event'],
    ['Holiday', 'Holiday'],
    ['Examination', 'Exam'],
    ['Exam', 'Exam'],
    ['Announcement', 'Event'],
    ['Parent Meeting', 'Event'],
    ['Activity', 'Event'],
    ['Staff Meeting', 'Event'],
    ['Notification', 'Event'],
    ['Festival', 'Holiday'],
    ['Vacation', 'Holiday'],
    ['Half-Day', 'Event'],
  ]
  for (const [n, t] of cats) insCat.run(n, t)

  // Seed notification channels
  const insChan = db.prepare('INSERT OR IGNORE INTO notification_channels (code, label) VALUES (?, ?)')
  insChan.run('in_app', 'In-App Notification Bell')
  insChan.run('email', 'Email')
  insChan.run('push', 'Browser / Mobile Push')
  insChan.run('sms', 'SMS')

  // Seed UI -> DB attendance status mapping
  const insAttMap = db.prepare('INSERT OR IGNORE INTO attendance_status_map (ui_label, db_status) VALUES (?, ?)')
  for (const [ui, dbs] of [
    ['Present', 'Present'],
    ['Absent', 'Absent'],
    ['Late', 'Late'],
    ['Late Arrival', 'Late'],
    ['Half Day', 'Half-day'],
    ['Half-day', 'Half-day'],
    ['On Leave', 'Approved Leave'],
    ['Approved Leave', 'Approved Leave'],
    ['Holiday', 'Approved Leave'],
  ]) insAttMap.run(ui, dbs)

  // Add normalized FK pointer columns safely where helpful (preserving legacy columns for compatibility)
  const addColIfMissing = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
    if (cols.length > 0 && !cols.includes(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`)
    }
  }
  addColIfMissing('users', 'department_id', 'INTEGER')
  addColIfMissing('users', 'designation_id', 'INTEGER')
  addColIfMissing('staff_profiles', 'department_id', 'INTEGER')
  addColIfMissing('staff_profiles', 'designation_id', 'INTEGER')
  addColIfMissing('school_events', 'event_category_id', 'INTEGER')

  // Backfill normalized FK IDs from text columns
  db.exec(`
    UPDATE users SET department_id = (SELECT id FROM departments d WHERE d.name = users.department)
    WHERE department_id IS NULL AND COALESCE(department, '') != '';
    UPDATE users SET designation_id = (SELECT id FROM designations d WHERE d.name = users.designation)
    WHERE designation_id IS NULL AND COALESCE(designation, '') != '';
    UPDATE staff_profiles SET department_id = (SELECT id FROM departments d WHERE d.name = staff_profiles.department)
    WHERE department_id IS NULL AND COALESCE(department, '') != '';
    UPDATE staff_profiles SET designation_id = (SELECT id FROM designations d WHERE d.name = staff_profiles.designation)
    WHERE designation_id IS NULL AND COALESCE(designation, '') != '';
    UPDATE school_events SET event_category_id = (SELECT id FROM event_categories c WHERE c.name = COALESCE(NULLIF(school_events.event_category, ''), school_events.event_type))
    WHERE event_category_id IS NULL;
  `)

  // Performance & referential lookup indexes
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_timetables_semester ON timetables(semester_id)',
    'CREATE INDEX IF NOT EXISTS idx_timetables_teacher_day ON timetables(teacher_user_id, day_of_week)',
    'CREATE INDEX IF NOT EXISTS idx_timetables_division_day ON timetables(division_id, day_of_week)',
    'CREATE INDEX IF NOT EXISTS idx_platform_notif_user_read ON platform_notifications(recipient_user_id, is_read)',
    'CREATE INDEX IF NOT EXISTS idx_platform_notif_event ON platform_notifications(event_id)',
    'CREATE INDEX IF NOT EXISTS idx_teacher_notif_user ON teacher_notifications(teacher_user_id, is_read)',
    'CREATE INDEX IF NOT EXISTS idx_staff_att_date ON staff_attendance(date, staff_user_id)',
    'CREATE INDEX IF NOT EXISTS idx_school_events_date_status ON school_events(event_date, status)',
    'CREATE INDEX IF NOT EXISTS idx_audit_logs_user_action ON audit_logs(user_id, action)',
    'CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, revoked_at)',
  ]
  for (const sql of indexes) {
    try { db.exec(sql) } catch { /* ignore if optional table not yet created */ }
  }

  // Clean FK integrity check (logs only if any orphan exists)
  const fkErrors = db.prepare('PRAGMA foreign_key_check').all()
  if (fkErrors.length > 0) {
    console.warn(`[normalizeDb] foreign_key_check found ${fkErrors.length} issue(s)`)
  }
}
