import crypto from 'node:crypto'
import { db } from './db.js'
import { hashPassword, logAudit } from './auth.js'

export const SUB_ADMIN_PERMISSIONS = [
  { key: 'manage_students', label: 'Manage Students & Admissions' },
  { key: 'manage_staff', label: 'Manage Teachers & Staff' },
  { key: 'manage_academics', label: 'Manage Timetable, Attendance, Homework & Exams' },
  { key: 'manage_fees', label: 'Manage Fees, Receipts & Accounting' },
  { key: 'manage_comms', label: 'Publish Notices & Parent Communications' },
  { key: 'manage_content', label: 'Approve Content Hub, GK & Daily News' },
  { key: 'manage_operations', label: 'Manage Transport & Library' },
  { key: 'view_reports', label: 'View Reports, Analytics & AI Suite' },
  { key: 'view_audit_logs', label: 'View School Audit Logs' },
]

export const ADMIN_SECTIONS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'today', label: 'Today' },
  { id: 'students', label: 'Students' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'homework', label: 'Homework' },
  { id: 'marks', label: 'Exams & Results' },
  { id: 'fees', label: 'Fees & Receipts' },
  { id: 'comms', label: 'Notices & Chat' },
  { id: 'transport', label: 'Transport' },
  { id: 'library', label: 'Library' },
  { id: 'ai-teacher', label: 'AI Cartoon Teacher' },
  { id: 'abacus', label: 'Abacus Academy' },
  { id: 'vedic', label: 'Vedic Maths' },
  { id: 'brain-gym', label: 'Brain Gym' },
  { id: 'daily-news', label: '2-Min Daily News' },
  { id: 'writing', label: 'Reading & Writing' },
  { id: 'academy', label: 'GK Academy' },
  { id: 'championship', label: 'Championship' },
  { id: 'ai-suite', label: 'AI Automation' },
  { id: 'reports', label: 'Reports & Analytics' },
  { id: 'content-hub', label: 'Content Hub' },
  { id: 'manage-learning', label: 'GK Approvals' },
  { id: 'staff', label: 'Staff Management' },
  { id: 'audit', label: 'Audit Logs' },
]

export const PERMISSION_MODULES = [
  { key: 'students', label: 'Students' },
  { key: 'teachers', label: 'Teachers' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'examinations', label: 'Examinations' },
  { key: 'fees', label: 'Fees' },
  { key: 'textbooks', label: 'Textbooks' },
  { key: 'ai_teacher', label: 'AI Teacher' },
  { key: 'gk_news', label: 'GK & News' },
  { key: 'reports', label: 'Reports' },
  { key: 'settings', label: 'Settings' },
]

export const PERMISSION_ACTIONS = ['view', 'add', 'edit', 'delete', 'approve']
const VALID_MODULE_KEYS = new Set(PERMISSION_MODULES.map((m) => m.key))

export const VALID_PERMISSION_KEYS = new Set(SUB_ADMIN_PERMISSIONS.map((p) => p.key))
export const VALID_SECTION_IDS = new Set(ADMIN_SECTIONS.map((s) => s.id))

const DEFAULT_SYSTEM_SETTINGS = [
  ['school_name', 'B.T. Shahani Navin Hind English Primary School'],
  ['allow_sub_admin_exports', 'false'],
  ['maintenance_mode', 'false'],
  ['session_timeout_hours', '8'],
  ['enforce_sub_admin_section_locks', 'true'],
  ['require_admin_2fa', 'false'],
  ['password_min_length', '8'],
  ['password_require_uppercase', 'true'],
  ['password_require_number', 'true'],
  ['password_require_symbol', 'false'],
]

export function initRootAdmin() {
  // Add is_root_admin, token_version, and Sub Admin profile columns safely if missing
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name)
  if (!cols.includes('is_root_admin')) {
    db.exec('ALTER TABLE users ADD COLUMN is_root_admin INTEGER NOT NULL DEFAULT 0;')
  }
  if (!cols.includes('token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;')
  }
  if (!cols.includes('username')) {
    db.exec('ALTER TABLE users ADD COLUMN username TEXT;')
  }
  if (!cols.includes('department')) {
    db.exec("ALTER TABLE users ADD COLUMN department TEXT DEFAULT '';")
  }
  if (!cols.includes('designation')) {
    db.exec("ALTER TABLE users ADD COLUMN designation TEXT DEFAULT '';")
  }
  if (!cols.includes('employee_id')) {
    db.exec("ALTER TABLE users ADD COLUMN employee_id TEXT DEFAULT '';")
  }
  if (!cols.includes('profile_photo_url')) {
    db.exec("ALTER TABLE users ADD COLUMN profile_photo_url TEXT DEFAULT '';")
  }
  if (!cols.includes('account_status')) {
    db.exec("ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'Active';")
  }
  if (!cols.includes('suspension_reason')) {
    db.exec("ALTER TABLE users ADD COLUMN suspension_reason TEXT DEFAULT '';")
  }
  if (!cols.includes('suspended_at')) {
    db.exec('ALTER TABLE users ADD COLUMN suspended_at TEXT;')
  }
  if (!cols.includes('archived_at')) {
    db.exec('ALTER TABLE users ADD COLUMN archived_at TEXT;')
  }
  if (!cols.includes('role_template_id')) {
    db.exec('ALTER TABLE users ADD COLUMN role_template_id INTEGER;')
  }
  if (!cols.includes('two_factor_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0;')
  }

  // Normalized Sub Admin permissions, section access, system settings & one-time invitations
  db.exec(`
    CREATE TABLE IF NOT EXISTS sub_admin_permissions (
      user_id INTEGER NOT NULL,
      permission_key TEXT NOT NULL,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, permission_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_sections (
      user_id INTEGER NOT NULL,
      section_id TEXT NOT NULL,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, section_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS account_invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sub_admin_role_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sub_admin_role_template_permissions (
      template_id INTEGER NOT NULL,
      permission_key TEXT NOT NULL,
      PRIMARY KEY (template_id, permission_key),
      FOREIGN KEY (template_id) REFERENCES sub_admin_role_templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_role_template_sections (
      template_id INTEGER NOT NULL,
      section_id TEXT NOT NULL,
      PRIMARY KEY (template_id, section_id),
      FOREIGN KEY (template_id) REFERENCES sub_admin_role_templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_module_permissions (
      user_id INTEGER NOT NULL,
      module_key TEXT NOT NULL,
      can_view INTEGER NOT NULL DEFAULT 0,
      can_add INTEGER NOT NULL DEFAULT 0,
      can_edit INTEGER NOT NULL DEFAULT 0,
      can_delete INTEGER NOT NULL DEFAULT 0,
      can_approve INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, module_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_scopes (
      user_id INTEGER PRIMARY KEY,
      all_standards INTEGER NOT NULL DEFAULT 1,
      all_divisions INTEGER NOT NULL DEFAULT 1,
      all_subjects INTEGER NOT NULL DEFAULT 1,
      can_export_reports INTEGER NOT NULL DEFAULT 0,
      can_approve_publish_content INTEGER NOT NULL DEFAULT 0,
      can_access_financials INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_scope_standards (
      user_id INTEGER NOT NULL,
      standard_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, standard_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_scope_divisions (
      user_id INTEGER NOT NULL,
      division_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, division_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_scope_subjects (
      user_id INTEGER NOT NULL,
      subject_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, subject_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      jti TEXT NOT NULL UNIQUE,
      device_label TEXT NOT NULL DEFAULT 'Web Browser',
      user_agent TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_2fa_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      challenge_token_hash TEXT NOT NULL UNIQUE,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `)

  // Seed initial editable example role templates only once (not hardcoded / can be edited or deleted by Root Admin)
  const templateCount = db.prepare('SELECT COUNT(*) AS c FROM sub_admin_role_templates').get().c
  if (templateCount === 0) {
    const examples = [
      {
        name: 'Academic Admin',
        department: 'Academics',
        description: 'Classes, subjects, timetable, homework and examinations',
        permissions: ['manage_academics', 'view_reports'],
        sections: ['dashboard', 'timetable', 'attendance', 'homework', 'marks', 'reports'],
      },
      {
        name: 'Student Admin',
        department: 'Admissions',
        description: 'Students, admissions and parent records',
        permissions: ['manage_students', 'manage_comms'],
        sections: ['dashboard', 'students', 'attendance', 'comms'],
      },
      {
        name: 'Finance Admin',
        department: 'Finance & Accounts',
        description: 'Fees, invoices, receipts and payments',
        permissions: ['manage_fees', 'view_reports'],
        sections: ['dashboard', 'fees', 'reports'],
      },
      {
        name: 'HR Admin',
        department: 'Human Resources',
        description: 'Teachers, staff profiles, attendance and leave records',
        permissions: ['manage_staff', 'manage_comms'],
        sections: ['dashboard', 'staff', 'attendance', 'comms'],
      },
      {
        name: 'Learning Admin',
        department: 'Smart Learning',
        description: 'Abacus, Vedic Maths, Brain Gym and championships',
        permissions: ['manage_content', 'view_reports'],
        sections: ['dashboard', 'abacus', 'vedic', 'brain-gym', 'championship', 'reports'],
      },
      {
        name: 'AI Admin',
        department: 'IT & Smart Learning',
        description: 'AI Cartoon Teacher, AI Automation and RAG management',
        permissions: ['manage_content', 'view_reports'],
        sections: ['dashboard', 'ai-teacher', 'ai-suite', 'content-hub', 'reports'],
      },
      {
        name: 'Content Admin',
        department: 'Content & Curriculum',
        description: 'GK, 2-Minute Daily News, reading and writing content',
        permissions: ['manage_content'],
        sections: ['dashboard', 'academy', 'daily-news', 'writing', 'content-hub', 'manage-learning'],
      },
    ]
    const insT = db.prepare('INSERT INTO sub_admin_role_templates (name, department, description) VALUES (?, ?, ?)')
    const insP = db.prepare('INSERT INTO sub_admin_role_template_permissions (template_id, permission_key) VALUES (?, ?)')
    const insS = db.prepare('INSERT INTO sub_admin_role_template_sections (template_id, section_id) VALUES (?, ?)')
    for (const ex of examples) {
      const r = insT.run(ex.name, ex.department, ex.description)
      const tid = Number(r.lastInsertRowid)
      for (const p of ex.permissions) insP.run(tid, p)
      for (const s of ex.sections) insS.run(tid, s)
    }
  }

  // Add all_academic_years & all_departments columns to sub_admin_scopes safely
  const scopeCols = db.prepare('PRAGMA table_info(sub_admin_scopes)').all().map((c) => c.name)
  if (scopeCols.length > 0 && !scopeCols.includes('all_academic_years')) {
    db.exec('ALTER TABLE sub_admin_scopes ADD COLUMN all_academic_years INTEGER NOT NULL DEFAULT 1;')
  }
  if (scopeCols.length > 0 && !scopeCols.includes('all_departments')) {
    db.exec('ALTER TABLE sub_admin_scopes ADD COLUMN all_departments INTEGER NOT NULL DEFAULT 1;')
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS sub_admin_scope_academic_years (
      user_id INTEGER NOT NULL,
      academic_year_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, academic_year_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_admin_scope_departments (
      user_id INTEGER NOT NULL,
      department_name TEXT NOT NULL,
      PRIMARY KEY (user_id, department_name),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `)

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)
  `)
  for (const [k, v] of DEFAULT_SYSTEM_SETTINGS) {
    insertSetting.run(k, v)
  }

  const rootEmail = String(process.env.ROOT_ADMIN_EMAIL || 'root@school.local').trim().toLowerCase()
  const rootPassword = String(process.env.ROOT_ADMIN_PASSWORD || 'RootAdmin@123')
  const adminRoleId = db.prepare("SELECT id FROM roles WHERE name = 'Admin'").get().id

  const existing = db.prepare('SELECT * FROM users WHERE is_root_admin = 1 OR email = ? LIMIT 1').get(rootEmail)
  if (!existing) {
    const r = db.prepare(`
      INSERT INTO users (email, full_name, role_id, password_hash, phone, is_active, is_root_admin, token_version)
      VALUES (?, 'System Root Admin', ?, ?, '0000000000', 1, 1, 1)
    `).run(rootEmail, adminRoleId, hashPassword(rootPassword))
    logAudit(r.lastInsertRowid, 'ROOT_ADMIN_CREATED', 'users', r.lastInsertRowid, 'Compulsory system-protected Root Admin created')
  } else {
    // Always guarantee Root Admin stays active, Admin role, and protected!
    db.prepare('UPDATE users SET role_id = ?, is_active = 1, is_root_admin = 1 WHERE id = ?')
      .run(adminRoleId, existing.id)
  }

  // Ensure existing seeded Admin account (non-root) has default full access if it has none configured yet
  const nonRootAdmins = db.prepare(`
    SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name = 'Admin' AND u.is_root_admin = 0
  `).all()
  for (const adm of nonRootAdmins) {
    const pCount = db.prepare('SELECT COUNT(*) AS c FROM sub_admin_permissions WHERE user_id = ?').get(adm.id).c
    const sCount = db.prepare('SELECT COUNT(*) AS c FROM sub_admin_sections WHERE user_id = ?').get(adm.id).c
    if (pCount === 0 && sCount === 0) {
      setSubAdminAccess(
        adm.id,
        SUB_ADMIN_PERMISSIONS.map((p) => p.key),
        ADMIN_SECTIONS.map((s) => s.id)
      )
    }
  }
}

export function isRootAdminUser(userId) {
  const row = db.prepare('SELECT is_root_admin FROM users WHERE id = ?').get(Number(userId))
  return row?.is_root_admin === 1
}

export function getSubAdminAccess(userId) {
  if (isRootAdminUser(userId)) {
    return {
      permissions: SUB_ADMIN_PERMISSIONS.map((p) => p.key),
      allowed_sections: ADMIN_SECTIONS.map((s) => s.id),
    }
  }
  const permissions = db
    .prepare('SELECT permission_key FROM sub_admin_permissions WHERE user_id = ? ORDER BY permission_key')
    .all(Number(userId))
    .map((r) => r.permission_key)
  const allowed_sections = db
    .prepare('SELECT section_id FROM sub_admin_sections WHERE user_id = ? ORDER BY section_id')
    .all(Number(userId))
    .map((r) => r.section_id)
  return { permissions, allowed_sections }
}

export function setSubAdminAccess(userId, permissions, allowedSections) {
  const uid = Number(userId)
  const cleanPerms = Array.isArray(permissions)
    ? [...new Set(permissions.filter((p) => VALID_PERMISSION_KEYS.has(p)))]
    : null
  const cleanSections = Array.isArray(allowedSections)
    ? [...new Set(allowedSections.filter((s) => VALID_SECTION_IDS.has(s)))]
    : null

  if (cleanPerms !== null) {
    db.prepare('DELETE FROM sub_admin_permissions WHERE user_id = ?').run(uid)
    const ins = db.prepare('INSERT INTO sub_admin_permissions (user_id, permission_key) VALUES (?, ?)')
    for (const p of cleanPerms) ins.run(uid, p)
  }
  if (cleanSections !== null) {
    db.prepare('DELETE FROM sub_admin_sections WHERE user_id = ?').run(uid)
    const ins = db.prepare('INSERT INTO sub_admin_sections (user_id, section_id) VALUES (?, ?)')
    for (const s of cleanSections) ins.run(uid, s)
  }
}

export function hasPermission(userId, permissionKey) {
  if (isRootAdminUser(userId)) return true
  const row = db
    .prepare('SELECT 1 FROM sub_admin_permissions WHERE user_id = ? AND permission_key = ?')
    .get(Number(userId), String(permissionKey))
  return Boolean(row)
}

export function hashInviteToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex')
}

export function createInvitationToken(userId, createdBy, ttlHours = 48) {
  const uid = Number(userId)
  // Invalidate any previous unused invitations for this account
  db.prepare("DELETE FROM account_invitations WHERE user_id = ? AND used_at IS NULL").run(uid)
  const rawToken = crypto.randomBytes(32).toString('base64url')
  const tokenHash = hashInviteToken(rawToken)
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19)
  db.prepare(`
    INSERT INTO account_invitations (user_id, token_hash, expires_at, created_by)
    VALUES (?, ?, ?, ?)
  `).run(uid, tokenHash, expiresAt, createdBy || null)
  return { rawToken, expiresAt }
}

export function sanitizeProfilePhoto(input) {
  const val = String(input || '').trim()
  if (!val) return ''
  // Allow only safe small image data URLs (PNG/JPEG/WEBP, <= ~700KB base64)
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) return ''
  if (val.length > 720000) return ''
  return val
}

export function listRoleTemplates() {
  const templates = db.prepare('SELECT id, name, department, description, created_at FROM sub_admin_role_templates ORDER BY name').all()
  return templates.map((t) => {
    const assignedUsers = db.prepare(`
      SELECT id, full_name, email, account_status
      FROM users
      WHERE role_template_id = ? AND COALESCE(account_status, 'Active') != 'Archived'
      ORDER BY full_name
    `).all(t.id)
    return {
      ...t,
      permissions: db.prepare('SELECT permission_key FROM sub_admin_role_template_permissions WHERE template_id = ? ORDER BY permission_key')
        .all(t.id)
        .map((r) => r.permission_key),
      allowed_sections: db.prepare('SELECT section_id FROM sub_admin_role_template_sections WHERE template_id = ? ORDER BY section_id')
        .all(t.id)
        .map((r) => r.section_id),
      assigned_count: assignedUsers.length,
      assigned_users: assignedUsers,
    }
  })
}

export function setRoleTemplateAccess(templateId, permissions, allowedSections) {
  const tid = Number(templateId)
  if (Array.isArray(permissions)) {
    const cleanPerms = [...new Set(permissions.filter((p) => VALID_PERMISSION_KEYS.has(p)))]
    db.prepare('DELETE FROM sub_admin_role_template_permissions WHERE template_id = ?').run(tid)
    const ins = db.prepare('INSERT INTO sub_admin_role_template_permissions (template_id, permission_key) VALUES (?, ?)')
    for (const p of cleanPerms) ins.run(tid, p)
  }
  if (Array.isArray(allowedSections)) {
    const cleanSections = [...new Set(allowedSections.filter((s) => VALID_SECTION_IDS.has(s)))]
    db.prepare('DELETE FROM sub_admin_role_template_sections WHERE template_id = ?').run(tid)
    const ins = db.prepare('INSERT INTO sub_admin_role_template_sections (template_id, section_id) VALUES (?, ?)')
    for (const s of cleanSections) ins.run(tid, s)
  }
}

export function getScopeCatalog() {
  const standards = db.prepare('SELECT id, std_number, label FROM standards ORDER BY std_number').all()
  const divisions = db.prepare(`
    SELECT d.id, d.standard_id, d.name, st.std_number, st.label AS standard_label
    FROM divisions d JOIN standards st ON st.id = d.standard_id
    ORDER BY st.std_number, d.name
  `).all()
  const subjects = db.prepare('SELECT id, code, name FROM subjects ORDER BY name').all()
  const academicYears = db.prepare('SELECT id, name, start_date, end_date, is_active FROM academic_years ORDER BY start_date DESC').all()
  const deptSet = new Set([
    'Administration',
    'Academics',
    'Admissions',
    'Finance & Accounts',
    'Human Resources',
    'Examinations',
    'Smart Learning',
    'Content & Curriculum',
    'Operations & Transport',
    'Library',
    'IT & Smart Learning',
  ])
  for (const r of db.prepare('SELECT DISTINCT department FROM sub_admin_role_templates').all()) {
    if (r.department) deptSet.add(r.department)
  }
  return {
    modules: PERMISSION_MODULES,
    actions: PERMISSION_ACTIONS,
    standards,
    divisions,
    subjects,
    academic_years: academicYears,
    departments: [...deptSet].sort(),
  }
}

export function getModulePermissionsAndScopes(userId) {
  const uid = Number(userId)
  if (isRootAdminUser(uid)) {
    const matrix = {}
    for (const m of PERMISSION_MODULES) {
      matrix[m.key] = { view: true, add: true, edit: true, delete: true, approve: true }
    }
    return {
      matrix,
      scopes: {
        all_standards: true,
        all_divisions: true,
        all_subjects: true,
        all_academic_years: true,
        all_departments: true,
        standard_ids: [],
        division_ids: [],
        subject_ids: [],
        academic_year_ids: [],
        department_names: [],
        can_export_reports: true,
        can_approve_publish_content: true,
        can_access_financials: true,
      },
    }
  }

  const rows = db.prepare(`
    SELECT module_key, can_view, can_add, can_edit, can_delete, can_approve
    FROM sub_admin_module_permissions WHERE user_id = ?
  `).all(uid)
  const matrix = {}
  for (const m of PERMISSION_MODULES) {
    matrix[m.key] = { view: false, add: false, edit: false, delete: false, approve: false }
  }
  for (const r of rows) {
    if (matrix[r.module_key]) {
      matrix[r.module_key] = {
        view: r.can_view === 1,
        add: r.can_add === 1,
        edit: r.can_edit === 1,
        delete: r.can_delete === 1,
        approve: r.can_approve === 1,
      }
    }
  }

  const scopeRow = db.prepare('SELECT * FROM sub_admin_scopes WHERE user_id = ?').get(uid)
  const standardIds = db.prepare('SELECT standard_id FROM sub_admin_scope_standards WHERE user_id = ?').all(uid).map((r) => r.standard_id)
  const divisionIds = db.prepare('SELECT division_id FROM sub_admin_scope_divisions WHERE user_id = ?').all(uid).map((r) => r.division_id)
  const subjectIds = db.prepare('SELECT subject_id FROM sub_admin_scope_subjects WHERE user_id = ?').all(uid).map((r) => r.subject_id)
  const academicYearIds = db.prepare('SELECT academic_year_id FROM sub_admin_scope_academic_years WHERE user_id = ?').all(uid).map((r) => r.academic_year_id)
  const departmentNames = db.prepare('SELECT department_name FROM sub_admin_scope_departments WHERE user_id = ?').all(uid).map((r) => r.department_name)

  return {
    matrix,
    scopes: {
      all_standards: scopeRow ? scopeRow.all_standards === 1 : true,
      all_divisions: scopeRow ? scopeRow.all_divisions === 1 : true,
      all_subjects: scopeRow ? scopeRow.all_subjects === 1 : true,
      all_academic_years: scopeRow ? (scopeRow.all_academic_years ?? 1) === 1 : true,
      all_departments: scopeRow ? (scopeRow.all_departments ?? 1) === 1 : true,
      standard_ids: standardIds,
      division_ids: divisionIds,
      subject_ids: subjectIds,
      academic_year_ids: academicYearIds,
      department_names: departmentNames,
      can_export_reports: scopeRow ? scopeRow.can_export_reports === 1 : false,
      can_approve_publish_content: scopeRow ? scopeRow.can_approve_publish_content === 1 : false,
      can_access_financials: scopeRow ? scopeRow.can_access_financials === 1 : false,
    },
  }
}

export function setModulePermissionsAndScopes(userId, matrix, scopes) {
  const uid = Number(userId)

  if (matrix && typeof matrix === 'object') {
    db.prepare('DELETE FROM sub_admin_module_permissions WHERE user_id = ?').run(uid)
    const ins = db.prepare(`
      INSERT INTO sub_admin_module_permissions (user_id, module_key, can_view, can_add, can_edit, can_delete, can_approve)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    for (const [modKey, perms] of Object.entries(matrix)) {
      if (!VALID_MODULE_KEYS.has(modKey) || !perms || typeof perms !== 'object') continue
      ins.run(
        uid,
        modKey,
        perms.view ? 1 : 0,
        perms.add ? 1 : 0,
        perms.edit ? 1 : 0,
        perms.delete ? 1 : 0,
        perms.approve ? 1 : 0
      )
    }
  }

  if (scopes && typeof scopes === 'object') {
    db.prepare(`
      INSERT INTO sub_admin_scopes (
        user_id, all_standards, all_divisions, all_subjects,
        all_academic_years, all_departments,
        can_export_reports, can_approve_publish_content, can_access_financials, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        all_standards = excluded.all_standards,
        all_divisions = excluded.all_divisions,
        all_subjects = excluded.all_subjects,
        all_academic_years = excluded.all_academic_years,
        all_departments = excluded.all_departments,
        can_export_reports = excluded.can_export_reports,
        can_approve_publish_content = excluded.can_approve_publish_content,
        can_access_financials = excluded.can_access_financials,
        updated_at = datetime('now')
    `).run(
      uid,
      scopes.all_standards ? 1 : 0,
      scopes.all_divisions ? 1 : 0,
      scopes.all_subjects ? 1 : 0,
      scopes.all_academic_years !== false ? 1 : 0,
      scopes.all_departments !== false ? 1 : 0,
      scopes.can_export_reports ? 1 : 0,
      scopes.can_approve_publish_content ? 1 : 0,
      scopes.can_access_financials ? 1 : 0
    )

    db.prepare('DELETE FROM sub_admin_scope_standards WHERE user_id = ?').run(uid)
    db.prepare('DELETE FROM sub_admin_scope_divisions WHERE user_id = ?').run(uid)
    db.prepare('DELETE FROM sub_admin_scope_subjects WHERE user_id = ?').run(uid)
    db.prepare('DELETE FROM sub_admin_scope_academic_years WHERE user_id = ?').run(uid)
    db.prepare('DELETE FROM sub_admin_scope_departments WHERE user_id = ?').run(uid)

    if (!scopes.all_standards && Array.isArray(scopes.standard_ids)) {
      const ins = db.prepare('INSERT OR IGNORE INTO sub_admin_scope_standards (user_id, standard_id) VALUES (?, ?)')
      for (const id of scopes.standard_ids) if (Number.isInteger(Number(id))) ins.run(uid, Number(id))
    }
    if (!scopes.all_divisions && Array.isArray(scopes.division_ids)) {
      const ins = db.prepare('INSERT OR IGNORE INTO sub_admin_scope_divisions (user_id, division_id) VALUES (?, ?)')
      for (const id of scopes.division_ids) if (Number.isInteger(Number(id))) ins.run(uid, Number(id))
    }
    if (!scopes.all_subjects && Array.isArray(scopes.subject_ids)) {
      const ins = db.prepare('INSERT OR IGNORE INTO sub_admin_scope_subjects (user_id, subject_id) VALUES (?, ?)')
      for (const id of scopes.subject_ids) if (Number.isInteger(Number(id))) ins.run(uid, Number(id))
    }
    if (scopes.all_academic_years === false && Array.isArray(scopes.academic_year_ids)) {
      const ins = db.prepare('INSERT OR IGNORE INTO sub_admin_scope_academic_years (user_id, academic_year_id) VALUES (?, ?)')
      for (const id of scopes.academic_year_ids) if (Number.isInteger(Number(id))) ins.run(uid, Number(id))
    }
    if (scopes.all_departments === false && Array.isArray(scopes.department_names)) {
      const ins = db.prepare('INSERT OR IGNORE INTO sub_admin_scope_departments (user_id, department_name) VALUES (?, ?)')
      for (const name of scopes.department_names) {
        const clean = String(name || '').trim().slice(0, 80)
        if (clean) ins.run(uid, clean)
      }
    }
  }
}

export function canManageStandard(userId, standardId) {
  if (isRootAdminUser(userId)) return true
  const s = db.prepare('SELECT all_standards FROM sub_admin_scopes WHERE user_id = ?').get(Number(userId))
  if (!s || s.all_standards === 1) return true
  return Boolean(db.prepare('SELECT 1 FROM sub_admin_scope_standards WHERE user_id = ? AND standard_id = ?').get(Number(userId), Number(standardId)))
}

export function canManageAcademicYear(userId, academicYearId) {
  if (isRootAdminUser(userId)) return true
  const s = db.prepare('SELECT all_academic_years FROM sub_admin_scopes WHERE user_id = ?').get(Number(userId))
  if (!s || (s.all_academic_years ?? 1) === 1) return true
  return Boolean(db.prepare('SELECT 1 FROM sub_admin_scope_academic_years WHERE user_id = ? AND academic_year_id = ?').get(Number(userId), Number(academicYearId)))
}

export function hasModuleAction(userId, moduleKey, action) {
  if (isRootAdminUser(userId)) return true
  if (!VALID_MODULE_KEYS.has(moduleKey) || !PERMISSION_ACTIONS.includes(action)) return false
  const col = `can_${action}`
  const row = db.prepare(`SELECT ${col} AS ok FROM sub_admin_module_permissions WHERE user_id = ? AND module_key = ?`)
    .get(Number(userId), moduleKey)
  return row?.ok === 1
}

export function getSystemSetting(key, fallback = '') {
  try {
    const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(String(key))
    return row ? row.value : fallback
  } catch {
    return fallback
  }
}

export function validatePasswordPolicy(password) {
  const pwd = String(password || '')
  const minLen = Math.max(8, Math.min(32, Number(getSystemSetting('password_min_length', '8')) || 8))
  if (pwd.length < minLen) {
    return `Password must be at least ${minLen} characters long.`
  }
  if (getSystemSetting('password_require_uppercase', 'true') === 'true' && !/[A-Z]/.test(pwd)) {
    return 'Password must include at least one uppercase letter.'
  }
  if (getSystemSetting('password_require_number', 'true') === 'true' && !/[0-9]/.test(pwd)) {
    return 'Password must include at least one number.'
  }
  if (getSystemSetting('password_require_symbol', 'false') === 'true' && !/[^A-Za-z0-9]/.test(pwd)) {
    return 'Password must include at least one special symbol.'
  }
  return null
}

export function parseDeviceLabel(userAgent) {
  const ua = String(userAgent || '')
  let os = 'Unknown OS'
  if (/Windows/i.test(ua)) os = 'Windows'
  else if (/Mac OS|Macintosh/i.test(ua)) os = 'macOS'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  let browser = 'Browser'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'
  else if (/node|undici|curl/i.test(ua)) browser = 'API Client'

  return `${browser} · ${os}`
}
