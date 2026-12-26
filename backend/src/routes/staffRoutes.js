import crypto from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { isPgConfigured, pgAll, pgGet, pgQuery } from '../pgDb.js'
import { hashPassword, logAudit, requireAuth, requireRole } from '../auth.js'

export function initStaffModule() {
  const cols = db.prepare('PRAGMA table_info(staff_profiles)').all().map((c) => c.name)
  if (!cols.includes('staff_category')) {
    db.exec("ALTER TABLE staff_profiles ADD COLUMN staff_category TEXT NOT NULL DEFAULT 'Teaching';")
  }
  if (!cols.includes('department')) {
    db.exec("ALTER TABLE staff_profiles ADD COLUMN department TEXT DEFAULT 'Academics';")
  }
  if (!cols.includes('employee_id')) {
    db.exec("ALTER TABLE staff_profiles ADD COLUMN employee_id TEXT DEFAULT '';")
  }

  const attCols = db.prepare('PRAGMA table_info(staff_attendance)').all().map((c) => c.name)
  if (attCols.length > 0 && !attCols.includes('remarks')) {
    db.exec("ALTER TABLE staff_attendance ADD COLUMN remarks TEXT DEFAULT '';")
  }
  if (attCols.length > 0 && !attCols.includes('check_in_time')) {
    db.exec("ALTER TABLE staff_attendance ADD COLUMN check_in_time TEXT DEFAULT '';")
  }
  if (attCols.length > 0 && !attCols.includes('check_out_time')) {
    db.exec("ALTER TABLE staff_attendance ADD COLUMN check_out_time TEXT DEFAULT '';")
  }
  if (attCols.length > 0 && !attCols.includes('break_minutes')) {
    db.exec('ALTER TABLE staff_attendance ADD COLUMN break_minutes INTEGER NOT NULL DEFAULT 0;')
  }
  if (attCols.length > 0 && !attCols.includes('working_minutes')) {
    db.exec('ALTER TABLE staff_attendance ADD COLUMN working_minutes INTEGER NOT NULL DEFAULT 0;')
  }
  if (attCols.length > 0 && !attCols.includes('is_late_arrival')) {
    db.exec('ALTER TABLE staff_attendance ADD COLUMN is_late_arrival INTEGER NOT NULL DEFAULT 0;')
  }
  if (attCols.length > 0 && !attCols.includes('is_early_departure')) {
    db.exec('ALTER TABLE staff_attendance ADD COLUMN is_early_departure INTEGER NOT NULL DEFAULT 0;')
  }
  if (attCols.length > 0 && !attCols.includes('source')) {
    db.exec("ALTER TABLE staff_attendance ADD COLUMN source TEXT NOT NULL DEFAULT 'Manual';")
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_responsibilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT '',
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS staff_appraisals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 4,
      strengths TEXT NOT NULL DEFAULT '',
      improvements TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS staff_payroll_slips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      basic_salary REAL NOT NULL DEFAULT 0,
      allowances REAL NOT NULL DEFAULT 0,
      deductions REAL NOT NULL DEFAULT 0,
      net_salary REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Pending',
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(staff_user_id, month),
      FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS staff_certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL,
      cert_type TEXT NOT NULL,
      cert_no TEXT NOT NULL UNIQUE,
      issued_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      issued_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS staff_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_attendance_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      orig_status TEXT NOT NULL DEFAULT '',
      orig_check_in TEXT NOT NULL DEFAULT '',
      orig_check_out TEXT NOT NULL DEFAULT '',
      orig_break_minutes INTEGER NOT NULL DEFAULT 0,
      new_status TEXT NOT NULL,
      new_check_in TEXT NOT NULL DEFAULT '',
      new_check_out TEXT NOT NULL DEFAULT '',
      new_break_minutes INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      requested_by INTEGER,
      reviewed_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT,
      FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `)

  // Ensure all 8 core school departments exist (Root Admin can add/delete more anytime)
  const insDept = db.prepare('INSERT OR IGNORE INTO staff_departments (name, description) VALUES (?, ?)')
  const coreDepts = [
    ['Teaching Staff', 'Classroom teaching, curriculum and examinations'],
    ['Administration', 'Office records, admissions and coordination'],
    ['Accounts Department', 'Fees, payroll and school accounting'],
    ['Library Staff', 'Library catalog, issue/return and reading room'],
    ['Laboratory Staff', 'Science and computer labs'],
    ['Transport Staff', 'School bus routes, drivers and safety'],
    ['Security Staff', 'Campus security and gate monitoring'],
    ['Support Staff', 'Housekeeping, maintenance and campus support'],
  ]
  for (const [n, d] of coreDepts) insDept.run(n, d)

  const insSet = db.prepare('INSERT OR IGNORE INTO staff_settings (key, value) VALUES (?, ?)')
  insSet.run('annual_leave_quota', '18')
  insSet.run('casual_leave_quota', '12')
  insSet.run('payroll_day_of_month', '1')
  insSet.run('working_days_per_month', '26')
  insSet.run('shift_start_time', '09:00')
  insSet.run('shift_end_time', '16:00')
  insSet.run('late_grace_minutes', '10')
  insSet.run('biometric_mode', 'standby')
}

function normalizeAttStatus(status) {
  const s = String(status || '').trim()
  if (s === 'Late Arrival') return 'Late'
  if (s === 'Half Day') return 'Half-day'
  if (s === 'On Leave' || s === 'Holiday') return 'Approved Leave'
  if (['Present', 'Absent', 'Late', 'Half-day', 'Approved Leave'].includes(s)) return s
  return 'Present'
}

function toMinutes(hhmm) {
  if (!/^\d{2}:\d{2}$/.test(String(hhmm || ''))) return null
  const [h, m] = String(hhmm).split(':').map(Number)
  return h * 60 + m
}

function getShiftConfig() {
  const get = (k, d) => db.prepare('SELECT value FROM staff_settings WHERE key = ?').get(k)?.value || d
  return {
    shift_start_time: get('shift_start_time', '09:00'),
    shift_end_time: get('shift_end_time', '16:00'),
    late_grace_minutes: Number(get('late_grace_minutes', '10')) || 10,
    biometric_mode: get('biometric_mode', 'standby'),
  }
}

function computeShiftMetrics(checkIn, checkOut, breakMinutes) {
  const cfg = getShiftConfig()
  const inM = toMinutes(checkIn)
  const outM = toMinutes(checkOut)
  const startM = toMinutes(cfg.shift_start_time) ?? 540
  const endM = toMinutes(cfg.shift_end_time) ?? 960
  const brk = Math.max(0, Math.min(240, Number(breakMinutes) || 0))

  const isLate = inM !== null && inM > startM + cfg.late_grace_minutes ? 1 : 0
  const isEarly = outM !== null && outM < endM ? 1 : 0
  const workingMinutes = inM !== null && outM !== null ? Math.max(0, outM - inM - brk) : 0
  return { isLate, isEarly, workingMinutes, breakMinutes: brk, cfg }
}

const router = Router()
router.use(requireAuth)
router.use(requireRole('Admin'))

// List all staff (filterable by ?category=Teaching|Non-Teaching)
router.get('/', async (req, res) => {
  const category = req.query.category
  if (isPgConfigured()) {
    try {
      const pgParams = []
      let pgWhere = "WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, FALSE) = FALSE"
      if (category === 'Teaching' || category === 'Non-Teaching') {
        pgParams.push(category)
        pgWhere += ` AND COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) = $${pgParams.length}`
      }
      const staff = await pgAll(`
        SELECT u.id, u.full_name, u.email, u.phone, u.is_active, r.name AS role_name,
               COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) AS staff_category,
               COALESCE(dep.name, 'Academics') AS department,
               COALESCE(des.name, r.name) AS designation,
               COALESCE(sp.employee_id, u.employee_id, '') AS employee_id,
               COALESCE(sp.qualification, '') AS qualification,
               COALESCE(sp.joining_date::text, '') AS joining_date,
               COALESCE(sp.monthly_salary, 0)::float8 AS monthly_salary,
               (SELECT COUNT(*)::int FROM timetables t WHERE t.teacher_user_id = u.id) AS periods_per_week
        FROM users u
        JOIN roles r ON r.id = u.role_id
        LEFT JOIN staff_profiles sp ON sp.user_id = u.id
        LEFT JOIN departments dep ON dep.id = COALESCE(sp.department_id, u.department_id)
        LEFT JOIN designations des ON des.id = COALESCE(sp.designation_id, u.designation_id)
        ${pgWhere}
        ORDER BY u.full_name
      `, pgParams)
      return res.json({ data_source: 'supabase', staff })
    } catch (err) {
      console.warn('[PG /staff-mgmt fallback]', err.message)
    }
  }
  const params = []
  let where = "WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, 0) = 0"
  if (category === 'Teaching' || category === 'Non-Teaching') {
    where += " AND COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) = ?"
    params.push(category)
  }

  const staff = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, u.is_active, r.name AS role_name,
           COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) AS staff_category,
           COALESCE(sp.department, u.department, 'Academics') AS department,
           COALESCE(sp.designation, u.designation, r.name) AS designation,
           COALESCE(sp.employee_id, u.employee_id, '') AS employee_id,
           COALESCE(sp.qualification, '') AS qualification,
           COALESCE(sp.joining_date, '') AS joining_date,
           COALESCE(sp.monthly_salary, 0) AS monthly_salary,
           (SELECT COUNT(*) FROM timetables t WHERE t.teacher_user_id = u.id) AS periods_per_week
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    ${where}
    ORDER BY u.full_name
  `).all(...params)

  return res.json({ staff })
})

// Add new Teaching / Non-Teaching staff member
router.post('/', async (req, res) => {
  const fullName = String(req.body?.full_name || '').trim()
  const email = String(req.body?.email || '').trim().toLowerCase()
  const phone = String(req.body?.phone || '').trim().slice(0, 20)
  const staffCategory = req.body?.staff_category === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching'
  const department = String(req.body?.department || 'Academics').trim().slice(0, 80)
  const designation = String(req.body?.designation || (staffCategory === 'Teaching' ? 'Teacher' : 'Staff')).trim().slice(0, 80)
  const employeeId = String(req.body?.employee_id || '').trim().slice(0, 40)
  const qualification = String(req.body?.qualification || '').trim().slice(0, 120)
  const joiningDate = String(req.body?.joining_date || new Date().toISOString().slice(0, 10)).trim()
  const monthlySalary = Math.max(0, Number(req.body?.monthly_salary || 0))
  const tempPwd = String(req.body?.password || `Staff#${crypto.randomBytes(4).toString('hex')}`)

  if (fullName.length < 2 || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid full name and email are required.' })
  }

  if (isPgConfigured()) {
    try {
      const existing = await pgGet('SELECT id FROM users WHERE LOWER(email) = $1', [email])
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists in Supabase.' })
      }
      const roleName = staffCategory === 'Teaching' ? 'Teacher' : 'Admin'
      const roleRow = await pgGet('SELECT id FROM roles WHERE name = $1', [roleName])
      const depRes = await pgQuery(
        'INSERT INTO departments (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id',
        [department]
      )
      const desRes = await pgQuery(
        'INSERT INTO designations (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id',
        [designation]
      )
      const uRes = await pgQuery(`
        INSERT INTO users (email, full_name, role_id, password_hash, phone, employee_id, department_id, designation_id, is_active, is_root_admin)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, FALSE)
        RETURNING id
      `, [email, fullName, roleRow.id, hashPassword(tempPwd), phone, employeeId, depRes.rows[0].id, desRes.rows[0].id])
      const uid = Number(uRes.rows[0].id)
      await pgQuery(`
        INSERT INTO staff_profiles (user_id, employee_id, department_id, designation_id, staff_category, qualification, joining_date, monthly_salary)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [uid, employeeId, depRes.rows[0].id, desRes.rows[0].id, staffCategory, qualification, joiningDate || null, monthlySalary])

      logAudit(req.user.id, 'STAFF_CREATED_PG', 'users', uid, `${staffCategory} ${email} (${designation})`)
      return res.status(201).json({ data_source: 'supabase', id: uid, full_name: fullName, email, staff_category: staffCategory })
    } catch (err) {
      return res.status(500).json({ error: `Could not create staff in Supabase: ${err.message}` })
    }
  }
  if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' })
  }

  const roleName = staffCategory === 'Teaching' ? 'Teacher' : 'Admin'
  const roleId = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName).id
  const r = db.prepare(`
    INSERT INTO users (email, full_name, role_id, password_hash, phone, is_active, is_root_admin)
    VALUES (?, ?, ?, ?, ?, 1, 0)
  `).run(email, fullName, roleId, hashPassword(tempPwd), phone)
  const uid = Number(r.lastInsertRowid)

  db.prepare(`
    INSERT INTO staff_profiles (user_id, designation, qualification, joining_date, monthly_salary, staff_category, department, employee_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uid, designation, qualification, joiningDate, monthlySalary, staffCategory, department, employeeId)

  logAudit(req.user.id, 'STAFF_CREATED', 'users', uid, `${staffCategory} ${email} (${designation})`)
  return res.status(201).json({ id: uid, full_name: fullName, email, staff_category: staffCategory })
})

// Full profile for a single staff member
router.get('/:id/profile', (req, res) => {
  const uid = Number(req.params.id)
  if (!Number.isInteger(uid)) return res.status(400).json({ error: 'Invalid staff id.' })
  const u = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, u.is_active, r.name AS role_name,
           COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) AS staff_category,
           COALESCE(sp.department, u.department, 'Academics') AS department,
           COALESCE(sp.designation, u.designation, r.name) AS designation,
           COALESCE(sp.employee_id, u.employee_id, '') AS employee_id,
           COALESCE(sp.qualification, '') AS qualification,
           COALESCE(sp.joining_date, '') AS joining_date,
           COALESCE(sp.monthly_salary, 0) AS monthly_salary
    FROM users u JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE u.id = ?
  `).get(uid)
  if (!u) return res.status(404).json({ error: 'Staff member not found.' })

  const responsibilities = db.prepare('SELECT * FROM staff_responsibilities WHERE staff_user_id = ? ORDER BY id DESC').all(uid)
  const appraisals = db.prepare('SELECT * FROM staff_appraisals WHERE staff_user_id = ? ORDER BY id DESC').all(uid)
  const certificates = db.prepare('SELECT * FROM staff_certificates WHERE staff_user_id = ? ORDER BY id DESC').all(uid)
  const attendance = db.prepare('SELECT * FROM staff_attendance WHERE staff_user_id = ? ORDER BY date DESC LIMIT 20').all(uid)
  const leaves = db.prepare('SELECT * FROM staff_leaves WHERE staff_user_id = ? ORDER BY id DESC LIMIT 10').all(uid)
  const timetable = db.prepare(`
    SELECT t.id, t.day_of_week, t.start_time, t.end_time, sub.name AS subject, st.label || '-' || d.name AS class_label
    FROM timetables t
    JOIN subjects sub ON sub.id = t.subject_id
    JOIN divisions d ON d.id = t.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE t.teacher_user_id = ?
    ORDER BY t.day_of_week, t.start_time
  `).all(uid)

  return res.json({ profile: u, responsibilities, appraisals, certificates, attendance, leaves, timetable })
})

// Departments & Designations
router.get('/departments', (_req, res) => {
  return res.json({ departments: db.prepare('SELECT * FROM staff_departments ORDER BY name').all() })
})

router.post('/departments', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80)
  const description = String(req.body?.description || '').trim().slice(0, 200)
  if (name.length < 2) return res.status(400).json({ error: 'Department name required.' })
  db.prepare('INSERT OR IGNORE INTO staff_departments (name, description) VALUES (?, ?)').run(name, description)
  logAudit(req.user.id, 'STAFF_DEPT_CREATE', 'staff_departments', null, name)
  return res.status(201).json({ departments: db.prepare('SELECT * FROM staff_departments ORDER BY name').all() })
})

router.delete('/departments/:id', (req, res) => {
  db.prepare('DELETE FROM staff_departments WHERE id = ?').run(Number(req.params.id))
  return res.json({ departments: db.prepare('SELECT * FROM staff_departments ORDER BY name').all() })
})

// Staff Responsibilities
router.get('/responsibilities', (_req, res) => {
  const rows = db.prepare(`
    SELECT sr.*, u.full_name, u.email
    FROM staff_responsibilities sr JOIN users u ON u.id = sr.staff_user_id
    ORDER BY sr.id DESC
  `).all()
  return res.json({ responsibilities: rows })
})

router.post('/responsibilities', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const title = String(req.body?.title || '').trim().slice(0, 120)
  const scope = String(req.body?.scope || '').trim().slice(0, 120)
  if (!Number.isInteger(uid) || !title) return res.status(400).json({ error: 'Staff member and responsibility title required.' })
  const r = db.prepare('INSERT INTO staff_responsibilities (staff_user_id, title, scope) VALUES (?, ?, ?)').run(uid, title, scope)
  logAudit(req.user.id, 'STAFF_RESPONSIBILITY_ASSIGN', 'staff_responsibilities', r.lastInsertRowid, title)
  return res.status(201).json({ id: r.lastInsertRowid })
})

router.delete('/responsibilities/:id', (req, res) => {
  db.prepare('DELETE FROM staff_responsibilities WHERE id = ?').run(Number(req.params.id))
  return res.json({ ok: true })
})

// Staff Attendance — Today's Dashboard (live from DB, supports all 6 statuses)
router.get('/attendance/today', (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10)

  const totalStaff = db.prepare(`
    SELECT COUNT(*) AS c
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, 0) = 0 AND u.is_active = 1
  `).get().c

  const rows = db.prepare(`
    SELECT status, COUNT(*) AS cnt
    FROM staff_attendance
    WHERE date = ?
    GROUP BY status
  `).all(date)

  const counts = {
    present: 0,
    absent: 0,
    late_arrival: 0,
    half_day: 0,
    on_leave: 0,
    holiday: 0,
  }
  for (const r of rows) {
    if (r.status === 'Present') counts.present += r.cnt
    else if (r.status === 'Absent') counts.absent += r.cnt
    else if (r.status === 'Late Arrival' || r.status === 'Late') counts.late_arrival += r.cnt
    else if (r.status === 'Half Day' || r.status === 'Half-day') counts.half_day += r.cnt
    else if (r.status === 'On Leave' || r.status === 'Approved Leave') counts.on_leave += r.cnt
    else if (r.status === 'Holiday') counts.holiday += r.cnt
  }

  const effectivePresent = counts.present + counts.late_arrival + counts.half_day
  const attendancePct = totalStaff > 0 ? Math.round((effectivePresent / totalStaff) * 100) : 0

  return res.json({
    date,
    total_staff: totalStaff,
    present: counts.present,
    absent: counts.absent,
    late_arrival: counts.late_arrival,
    half_day: counts.half_day,
    on_leave: counts.on_leave,
    holiday: counts.holiday,
    marked_total: effectivePresent + counts.absent + counts.on_leave + counts.holiday,
    attendance_pct: attendancePct,
  })
})

// Department-Wise Attendance breakdown (all configured departments + live counts)
router.get('/attendance/by-department', (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10)

  const depts = db.prepare('SELECT name FROM staff_departments ORDER BY name').all().map((d) => d.name)
  const staff = db.prepare(`
    SELECT u.id,
           COALESCE(sp.department, u.department, 'Administration') AS department,
           sa.status,
           sl.reason AS approved_leave_reason
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    LEFT JOIN staff_attendance sa ON sa.staff_user_id = u.id AND sa.date = ?
    LEFT JOIN staff_leaves sl ON sl.staff_user_id = u.id AND sl.leave_date = ? AND sl.status = 'Approved'
    WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, 0) = 0 AND u.is_active = 1
  `).all(date, date)

  const bucket = new Map()
  for (const d of depts) {
    bucket.set(d, { department: d, total_staff: 0, present: 0, absent: 0, late: 0, half_day: 0, on_leave: 0, not_marked: 0 })
  }
  for (const s of staff) {
    if (!bucket.has(s.department)) {
      bucket.set(s.department, { department: s.department, total_staff: 0, present: 0, absent: 0, late: 0, half_day: 0, on_leave: 0, not_marked: 0 })
    }
    const b = bucket.get(s.department)
    b.total_staff += 1
    if (s.approved_leave_reason || s.status === 'Approved Leave' || s.status === 'On Leave') b.on_leave += 1
    else if (s.status === 'Present') b.present += 1
    else if (s.status === 'Absent') b.absent += 1
    else if (s.status === 'Late' || s.status === 'Late Arrival') b.late += 1
    else if (s.status === 'Half-day' || s.status === 'Half Day') b.half_day += 1
    else b.not_marked += 1
  }

  const rows = [...bucket.values()].map((b) => {
    const effectivePresent = b.present + b.late + b.half_day
    return {
      ...b,
      attendance_pct: b.total_staff > 0 ? Math.round((effectivePresent / b.total_staff) * 100) : 0,
    }
  })

  return res.json({ date, departments: rows })
})

// Daily Staff Attendance Sheet (all employees + auto-detect approved leave as 'On Leave')
router.get('/attendance/sheet', (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10)

  const staff = db.prepare(`
    SELECT u.id, u.full_name, u.email, r.name AS role_name,
           COALESCE(sp.staff_category, CASE WHEN r.name = 'Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) AS staff_category,
           COALESCE(sp.department, u.department, 'Academics') AS department,
           COALESCE(sp.designation, u.designation, r.name) AS designation,
           COALESCE(sp.employee_id, u.employee_id, '') AS employee_id,
           sa.status AS saved_status,
           COALESCE(sa.remarks, '') AS saved_remarks,
           sl.reason AS approved_leave_reason
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    LEFT JOIN staff_attendance sa ON sa.staff_user_id = u.id AND sa.date = ?
    LEFT JOIN staff_leaves sl ON sl.staff_user_id = u.id AND sl.leave_date = ? AND sl.status = 'Approved'
    WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, 0) = 0 AND u.is_active = 1
    ORDER BY u.full_name
  `).all(date, date)

  const rows = staff.map((s) => {
    const onApprovedLeave = Boolean(s.approved_leave_reason)
    // Staff on approved leave automatically appear as On Leave (never Absent!)
    const status = onApprovedLeave ? 'On Leave' : (s.saved_status || 'Present')
    const remarks = onApprovedLeave && !s.saved_remarks
      ? `Approved Leave: ${s.approved_leave_reason}`
      : s.saved_remarks
    return {
      staff_user_id: s.id,
      full_name: s.full_name,
      email: s.email,
      employee_id: s.employee_id,
      department: s.department,
      designation: s.designation,
      staff_category: s.staff_category,
      on_approved_leave: onApprovedLeave,
      approved_leave_reason: s.approved_leave_reason || '',
      status,
      remarks,
    }
  })

  return res.json({ date, rows })
})

// Bulk Save Staff Attendance for a selected date
router.post('/attendance/bulk', (req, res) => {
  const date = String(req.body?.date || '').trim()
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : []
  const allowed = new Set(['Present', 'Absent', 'Late', 'Late Arrival', 'Half Day', 'Half-day', 'On Leave', 'Holiday'])

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || entries.length === 0) {
    return res.status(400).json({ error: 'Valid date and at least one attendance entry required.' })
  }

  const checkLeave = db.prepare("SELECT reason FROM staff_leaves WHERE staff_user_id = ? AND leave_date = ? AND status = 'Approved'")
  const upsert = db.prepare(`
    INSERT INTO staff_attendance (staff_user_id, date, status, remarks, marked_by)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(staff_user_id, date) DO UPDATE SET
      status = excluded.status,
      remarks = excluded.remarks,
      marked_by = excluded.marked_by
  `)

  let saved = 0
  for (const e of entries) {
    const uid = Number(e?.staff_user_id)
    if (!Number.isInteger(uid)) continue
    const leave = checkLeave.get(uid, date)
    let status = String(e?.status || 'Present')
    let remarks = String(e?.remarks || '').trim().slice(0, 250)
    if (!allowed.has(status)) continue
    // Protect approved leave from accidentally being marked Absent
    if (leave && status === 'Absent') {
      status = 'On Leave'
      if (!remarks) remarks = `Approved Leave: ${leave.reason}`
    }
    upsert.run(uid, date, normalizeAttStatus(status), remarks, req.user.id)
    saved += 1
  }

  logAudit(req.user.id, 'STAFF_ATTENDANCE_BULK', 'staff_attendance', null, `${date} saved=${saved}`)
  return res.json({ ok: true, date, saved })
})

// Check-In & Check-Out log for a date (live working hours, late/early detection, missing checkout alerts)
router.get('/attendance/checkin-log', (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10)
  const cfg = getShiftConfig()
  const rows = db.prepare(`
    SELECT u.id AS staff_user_id, u.full_name, u.email,
           COALESCE(sp.employee_id, u.employee_id, '') AS employee_id,
           COALESCE(sp.department, u.department, 'Academics') AS department,
           COALESCE(sa.status, '') AS status,
           COALESCE(sa.check_in_time, '') AS check_in_time,
           COALESCE(sa.check_out_time, '') AS check_out_time,
           COALESCE(sa.break_minutes, 0) AS break_minutes,
           COALESCE(sa.working_minutes, 0) AS working_minutes,
           COALESCE(sa.is_late_arrival, 0) AS is_late_arrival,
           COALESCE(sa.is_early_departure, 0) AS is_early_departure,
           COALESCE(sa.source, 'Manual') AS source
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    LEFT JOIN staff_attendance sa ON sa.staff_user_id = u.id AND sa.date = ?
    WHERE r.name IN ('Teacher', 'Admin') AND COALESCE(u.is_root_admin, 0) = 0 AND u.is_active = 1
    ORDER BY u.full_name
  `).all(date).map((r) => ({
    ...r,
    missing_checkout: Boolean(r.check_in_time && !r.check_out_time),
    working_hours_label: r.working_minutes > 0
      ? `${Math.floor(r.working_minutes / 60)}h ${r.working_minutes % 60}m`
      : '—',
  }))

  const missingCheckouts = rows.filter((r) => r.missing_checkout).length
  return res.json({ date, config: cfg, missing_checkouts: missingCheckouts, rows })
})

// Save Check-In / Check-Out / Break duration (auto-computes working hours, late arrival, early departure)
router.post('/attendance/checkin', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).trim()
  const checkIn = String(req.body?.check_in_time || '').trim()
  const checkOut = String(req.body?.check_out_time || '').trim()
  const breakMins = Number(req.body?.break_minutes || 0)

  if (!Number.isInteger(uid) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Valid staff member and date required.' })
  }
  const m = computeShiftMetrics(checkIn, checkOut, breakMins)
  const status = m.isLate ? 'Late' : 'Present'

  db.prepare(`
    INSERT INTO staff_attendance (
      staff_user_id, date, status, check_in_time, check_out_time,
      break_minutes, working_minutes, is_late_arrival, is_early_departure, source, marked_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', ?)
    ON CONFLICT(staff_user_id, date) DO UPDATE SET
      status = CASE WHEN staff_attendance.status = 'On Leave' THEN staff_attendance.status ELSE excluded.status END,
      check_in_time = excluded.check_in_time,
      check_out_time = excluded.check_out_time,
      break_minutes = excluded.break_minutes,
      working_minutes = excluded.working_minutes,
      is_late_arrival = excluded.is_late_arrival,
      is_early_departure = excluded.is_early_departure,
      source = 'Manual',
      marked_by = excluded.marked_by
  `).run(uid, date, status, checkIn, checkOut, m.breakMinutes, m.workingMinutes, m.isLate, m.isEarly, req.user.id)

  logAudit(req.user.id, 'STAFF_CHECKIN_RECORD', 'staff_attendance', uid, `${date} in=${checkIn} out=${checkOut} mins=${m.workingMinutes}`)
  return res.json({
    ok: true,
    working_minutes: m.workingMinutes,
    is_late_arrival: m.isLate === 1,
    is_early_departure: m.isEarly === 1,
    missing_checkout: Boolean(checkIn && !checkOut),
  })
})

// Biometric device webhook endpoint (ready to connect when hardware is enabled)
router.post('/biometric/punch', (req, res) => {
  const empId = String(req.body?.employee_id || '').trim()
  const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).trim()
  const time = String(req.body?.time || '').trim()
  const punchType = String(req.body?.punch_type || 'IN').toUpperCase()
  if (!empId || !/^\d{2}:\d{2}$/.test(time)) {
    return res.status(400).json({ error: 'employee_id and time (HH:MM) required.' })
  }
  const sp = db.prepare('SELECT user_id FROM staff_profiles WHERE employee_id = ?').get(empId)
  if (!sp) return res.status(404).json({ error: `Employee ID ${empId} not found.` })

  const cur = db.prepare('SELECT check_in_time, check_out_time, break_minutes FROM staff_attendance WHERE staff_user_id = ? AND date = ?').get(sp.user_id, date)
  const checkIn = punchType === 'IN' ? time : (cur?.check_in_time || '')
  const checkOut = punchType === 'OUT' ? time : (cur?.check_out_time || '')
  const m = computeShiftMetrics(checkIn, checkOut, cur?.break_minutes || 0)

  db.prepare(`
    INSERT INTO staff_attendance (
      staff_user_id, date, status, check_in_time, check_out_time,
      break_minutes, working_minutes, is_late_arrival, is_early_departure, source, marked_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Biometric', ?)
    ON CONFLICT(staff_user_id, date) DO UPDATE SET
      check_in_time = excluded.check_in_time,
      check_out_time = excluded.check_out_time,
      working_minutes = excluded.working_minutes,
      is_late_arrival = excluded.is_late_arrival,
      is_early_departure = excluded.is_early_departure,
      source = 'Biometric'
  `).run(sp.user_id, date, m.isLate ? 'Late' : 'Present', checkIn, checkOut, m.breakMinutes, m.workingMinutes, m.isLate, m.isEarly, req.user.id)

  logAudit(req.user.id, 'STAFF_BIOMETRIC_PUNCH', 'staff_attendance', sp.user_id, `${date} ${punchType} ${time}`)
  return res.json({ ok: true, mode: 'biometric_webhook_ready', employee_id: empId, punch_type: punchType, time, working_minutes: m.workingMinutes })
})

// Staff Attendance Corrections (NEVER silently overwrite — original snapshot always preserved!)
router.get('/attendance/corrections', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*,
           u.full_name AS staff_name,
           req.full_name AS requested_by_name,
           rev.full_name AS reviewed_by_name
    FROM staff_attendance_corrections c
    JOIN users u ON u.id = c.staff_user_id
    LEFT JOIN users req ON req.id = c.requested_by
    LEFT JOIN users rev ON rev.id = c.reviewed_by
    ORDER BY c.id DESC
  `).all()
  return res.json({ corrections: rows })
})

function applyStaffCorrectionRow(corr, reviewerId) {
  const m = computeShiftMetrics(corr.new_check_in, corr.new_check_out, corr.new_break_minutes)
  db.prepare(`
    INSERT INTO staff_attendance (
      staff_user_id, date, status, check_in_time, check_out_time,
      break_minutes, working_minutes, is_late_arrival, is_early_departure, source, marked_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', ?)
    ON CONFLICT(staff_user_id, date) DO UPDATE SET
      status = excluded.status,
      check_in_time = excluded.check_in_time,
      check_out_time = excluded.check_out_time,
      break_minutes = excluded.break_minutes,
      working_minutes = excluded.working_minutes,
      is_late_arrival = excluded.is_late_arrival,
      is_early_departure = excluded.is_early_departure,
      marked_by = excluded.marked_by
  `).run(
    corr.staff_user_id,
    corr.date,
    normalizeAttStatus(corr.new_status),
    corr.new_check_in,
    corr.new_check_out,
    m.breakMinutes,
    m.workingMinutes,
    m.isLate,
    m.isEarly,
    reviewerId
  )
}

router.post('/attendance/corrections', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const date = String(req.body?.date || '').trim()
  const newStatus = String(req.body?.new_status || 'Present').trim()
  const newCheckIn = String(req.body?.new_check_in || '').trim()
  const newCheckOut = String(req.body?.new_check_out || '').trim()
  const newBreak = Math.max(0, Math.min(240, Number(req.body?.new_break_minutes || 0)))
  const reason = String(req.body?.reason || '').trim().slice(0, 300)

  if (!Number.isInteger(uid) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || reason.length < 3) {
    return res.status(400).json({ error: 'Staff member, valid date, and correction reason (3+ chars) are required.' })
  }

  // Snapshot ORIGINAL record before any change
  const orig = db.prepare('SELECT status, check_in_time, check_out_time, break_minutes FROM staff_attendance WHERE staff_user_id = ? AND date = ?').get(uid, date)
  const isRoot = db.prepare('SELECT is_root_admin FROM users WHERE id = ?').get(req.user.id)?.is_root_admin === 1
  const initialStatus = isRoot && req.body?.apply_now !== false ? 'Approved' : 'Pending'

  const r = db.prepare(`
    INSERT INTO staff_attendance_corrections (
      staff_user_id, date,
      orig_status, orig_check_in, orig_check_out, orig_break_minutes,
      new_status, new_check_in, new_check_out, new_break_minutes,
      reason, status, requested_by, reviewed_by, reviewed_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid, date,
    orig?.status || 'Unmarked', orig?.check_in_time || '', orig?.check_out_time || '', orig?.break_minutes || 0,
    newStatus, newCheckIn, newCheckOut, newBreak,
    reason, initialStatus, req.user.id,
    initialStatus === 'Approved' ? req.user.id : null,
    initialStatus === 'Approved' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null
  )

  const corrId = Number(r.lastInsertRowid)
  if (initialStatus === 'Approved') {
    const corr = db.prepare('SELECT * FROM staff_attendance_corrections WHERE id = ?').get(corrId)
    applyStaffCorrectionRow(corr, req.user.id)
  }

  logAudit(req.user.id, 'STAFF_ATTENDANCE_CORRECTION_SUBMIT', 'staff_attendance_corrections', corrId, `${date} ${orig?.status || 'Unmarked'} -> ${newStatus} (${initialStatus}) reason=${reason}`)
  return res.status(201).json({ ok: true, id: corrId, status: initialStatus })
})

router.patch('/attendance/corrections/:id', (req, res) => {
  const isRoot = db.prepare('SELECT is_root_admin FROM users WHERE id = ?').get(req.user.id)?.is_root_admin === 1
  if (!isRoot) {
    return res.status(403).json({ error: 'Only the Root Admin can approve or reject staff attendance corrections.' })
  }
  const id = Number(req.params.id)
  const decision = String(req.body?.status || '')
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Status must be Approved or Rejected.' })
  }
  const corr = db.prepare('SELECT * FROM staff_attendance_corrections WHERE id = ?').get(id)
  if (!corr) return res.status(404).json({ error: 'Correction request not found.' })
  if (corr.status !== 'Pending') return res.status(409).json({ error: 'Correction request already reviewed.' })

  db.prepare("UPDATE staff_attendance_corrections SET status = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?")
    .run(decision, req.user.id, id)
  if (decision === 'Approved') {
    applyStaffCorrectionRow(corr, req.user.id)
  }
  logAudit(req.user.id, 'STAFF_ATTENDANCE_CORRECTION_REVIEW', 'staff_attendance_corrections', id, `${decision} (${corr.date})`)
  return res.json({ ok: true, status: decision })
})

// Leave Management (approve/reject)
router.patch('/leaves/:id', (req, res) => {
  const id = Number(req.params.id)
  const status = String(req.body?.status || '')
  if (!['Approved', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Status must be Approved or Rejected.' })
  db.prepare('UPDATE staff_leaves SET status = ? WHERE id = ?').run(status, id)
  logAudit(req.user.id, 'STAFF_LEAVE_REVIEW', 'staff_leaves', id, status)
  return res.json({ ok: true, status })
})

// Timetable & Workload
router.get('/timetable-workload', (_req, res) => {
  const workload = db.prepare(`
    SELECT u.id, u.full_name, COUNT(t.id) AS periods_per_week
    FROM users u JOIN roles r ON r.id = u.role_id
    LEFT JOIN timetables t ON t.teacher_user_id = u.id
    WHERE r.name = 'Teacher'
    GROUP BY u.id ORDER BY u.full_name
  `).all()
  const slots = db.prepare(`
    SELECT t.id, t.day_of_week, t.start_time, t.end_time,
           u.full_name AS teacher_name, sub.name AS subject, st.label || '-' || d.name AS class_label
    FROM timetables t
    JOIN users u ON u.id = t.teacher_user_id
    JOIN subjects sub ON sub.id = t.subject_id
    JOIN divisions d ON d.id = t.division_id
    JOIN standards st ON st.id = d.standard_id
    ORDER BY u.full_name, t.day_of_week, t.start_time
  `).all()
  return res.json({ workload, slots })
})

// Performance & Appraisals
router.get('/appraisals', (_req, res) => {
  const rows = db.prepare(`
    SELECT a.*, u.full_name, r.full_name AS reviewer_name
    FROM staff_appraisals a
    JOIN users u ON u.id = a.staff_user_id
    LEFT JOIN users r ON r.id = a.reviewed_by
    ORDER BY a.id DESC
  `).all()
  return res.json({ appraisals: rows })
})

router.post('/appraisals', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const period = String(req.body?.period || '2026-27').trim().slice(0, 40)
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 4)))
  const strengths = String(req.body?.strengths || '').trim().slice(0, 400)
  const improvements = String(req.body?.improvements || '').trim().slice(0, 400)
  if (!Number.isInteger(uid)) return res.status(400).json({ error: 'Select a staff member.' })
  const r = db.prepare(`
    INSERT INTO staff_appraisals (staff_user_id, period, rating, strengths, improvements, reviewed_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(uid, period, rating, strengths, improvements, req.user.id)
  logAudit(req.user.id, 'STAFF_APPRAISAL_CREATE', 'staff_appraisals', r.lastInsertRowid, `${period} rating=${rating}`)
  return res.status(201).json({ id: r.lastInsertRowid })
})

// Salary, Payroll & Slips
router.get('/payroll', (_req, res) => {
  const slips = db.prepare(`
    SELECT p.*, u.full_name, u.email, COALESCE(sp.designation, r.name) AS designation
    FROM staff_payroll_slips p
    JOIN users u ON u.id = p.staff_user_id
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    ORDER BY p.month DESC, u.full_name
  `).all()
  return res.json({ slips })
})

router.post('/payroll', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const month = String(req.body?.month || new Date().toISOString().slice(0, 7))
  const basic = Math.max(0, Number(req.body?.basic_salary || 0))
  const allowances = Math.max(0, Number(req.body?.allowances || 0))
  const deductions = Math.max(0, Number(req.body?.deductions || 0))
  const net = Math.max(0, basic + allowances - deductions)
  if (!Number.isInteger(uid) || !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: 'Valid staff member and month (YYYY-MM) required.' })
  }
  db.prepare(`
    INSERT INTO staff_payroll_slips (staff_user_id, month, basic_salary, allowances, deductions, net_salary, status)
    VALUES (?, ?, ?, ?, ?, ?, 'Pending')
    ON CONFLICT(staff_user_id, month) DO UPDATE SET
      basic_salary = excluded.basic_salary,
      allowances = excluded.allowances,
      deductions = excluded.deductions,
      net_salary = excluded.net_salary
  `).run(uid, month, basic, allowances, deductions, net)
  logAudit(req.user.id, 'STAFF_PAYROLL_GENERATE', 'staff_payroll_slips', uid, `${month} net=₹${net}`)
  return res.status(201).json({ ok: true, net_salary: net })
})

router.patch('/payroll/:id/pay', (req, res) => {
  const id = Number(req.params.id)
  db.prepare("UPDATE staff_payroll_slips SET status = 'Paid', paid_at = datetime('now') WHERE id = ?").run(id)
  logAudit(req.user.id, 'STAFF_PAYROLL_PAID', 'staff_payroll_slips', id, 'Marked Paid')
  return res.json({ ok: true })
})

// Documents
router.get('/documents', (_req, res) => {
  const files = db.prepare(`
    SELECT id, original_name, mime_type, size_bytes, entity_id, created_at
    FROM secure_files
    WHERE entity_type = 'staff'
    ORDER BY id DESC
  `).all()
  return res.json({ documents: files })
})

// Certificates & Experience
router.get('/certificates', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*, u.full_name, u.email
    FROM staff_certificates c JOIN users u ON u.id = c.staff_user_id
    ORDER BY c.id DESC
  `).all()
  return res.json({ certificates: rows })
})

router.post('/certificates', (req, res) => {
  const uid = Number(req.body?.staff_user_id)
  const certType = String(req.body?.cert_type || 'Experience Certificate').trim().slice(0, 60)
  const issuedDate = String(req.body?.issued_date || new Date().toISOString().slice(0, 10))
  const notes = String(req.body?.notes || '').trim().slice(0, 300)
  if (!Number.isInteger(uid)) return res.status(400).json({ error: 'Select a staff member.' })
  const certNo = `SC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
  const r = db.prepare(`
    INSERT INTO staff_certificates (staff_user_id, cert_type, cert_no, issued_date, notes, issued_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(uid, certType, certNo, issuedDate, notes, req.user.id)
  logAudit(req.user.id, 'STAFF_CERT_ISSUE', 'staff_certificates', r.lastInsertRowid, `${certType} ${certNo}`)
  return res.status(201).json({ id: r.lastInsertRowid, cert_no: certNo })
})

// Staff Reports
router.get('/reports', (_req, res) => {
  const totalStaff = db.prepare("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name IN ('Teacher','Admin') AND COALESCE(u.is_root_admin,0)=0").get().c
  const teachingCount = db.prepare("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN staff_profiles sp ON sp.user_id = u.id WHERE r.name IN ('Teacher','Admin') AND COALESCE(u.is_root_admin,0)=0 AND COALESCE(sp.staff_category, CASE WHEN r.name='Teacher' THEN 'Teaching' ELSE 'Non-Teaching' END) = 'Teaching'").get().c
  const nonTeachingCount = totalStaff - teachingCount
  const pendingLeaves = db.prepare("SELECT COUNT(*) AS c FROM staff_leaves WHERE status = 'Pending'").get().c
  const totalPayrollPaid = db.prepare("SELECT COALESCE(SUM(net_salary), 0) AS s FROM staff_payroll_slips WHERE status = 'Paid'").get().s
  const totalPayrollPending = db.prepare("SELECT COALESCE(SUM(net_salary), 0) AS s FROM staff_payroll_slips WHERE status = 'Pending'").get().s
  const avgRating = db.prepare('SELECT COALESCE(ROUND(AVG(rating), 1), 0) AS r FROM staff_appraisals').get().r
  const deptCount = db.prepare('SELECT COUNT(*) AS c FROM staff_departments').get().c
  return res.json({
    reports: {
      total_staff: totalStaff,
      teaching_staff: teachingCount,
      non_teaching_staff: nonTeachingCount,
      pending_leaves: pendingLeaves,
      payroll_paid: totalPayrollPaid,
      payroll_pending: totalPayrollPending,
      avg_appraisal_rating: avgRating,
      departments: deptCount,
    },
  })
})

// Staff Settings
router.get('/settings', (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM staff_settings ORDER BY key').all()
  const settings = {}
  for (const r of rows) settings[r.key] = r.value
  return res.json({ settings })
})

router.put('/settings', (req, res) => {
  const allowed = new Set([
    'annual_leave_quota',
    'casual_leave_quota',
    'payroll_day_of_month',
    'working_days_per_month',
    'shift_start_time',
    'shift_end_time',
    'late_grace_minutes',
    'biometric_mode',
  ])
  const input = req.body?.settings || req.body || {}
  const upsert = db.prepare(`
    INSERT INTO staff_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `)
  for (const [k, v] of Object.entries(input)) {
    if (!allowed.has(k)) continue
    upsert.run(k, String(v).slice(0, 40))
  }
  logAudit(req.user.id, 'STAFF_SETTINGS_UPDATE', 'staff_settings', null, JSON.stringify(input))
  const rows = db.prepare('SELECT key, value FROM staff_settings ORDER BY key').all()
  const settings = {}
  for (const r of rows) settings[r.key] = r.value
  return res.json({ ok: true, settings })
})

export default router
