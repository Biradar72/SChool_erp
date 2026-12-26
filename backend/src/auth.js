import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import { db } from './db.js'
import { isPgConfigured, pgGet, pgQuery } from './pgDb.js'

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET environment variable must be set in production.')
}
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex')
export const COOKIE_NAME = 'smart_school_session'
const TOKEN_TTL_SECONDS = 60 * 60 * 8

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, keyHex] = parts
  const derived = crypto.scryptSync(password, salt, 64)
  const expected = Buffer.from(keyHex, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

function getSessionTtlSeconds() {
  try {
    const row = db.prepare("SELECT value FROM system_settings WHERE key = 'session_timeout_hours'").get()
    const hrs = Number(row?.value)
    if (Number.isFinite(hrs) && hrs >= 1 && hrs <= 72) return Math.round(hrs * 3600)
  } catch {}
  return TOKEN_TTL_SECONDS
}

export function signSessionToken(user) {
  const jti = crypto.randomBytes(16).toString('hex')
  const ttl = getSessionTtlSeconds()
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role_name,
      name: user.full_name,
      tv: user.token_version || 1,
      jti,
    },
    JWT_SECRET,
    { expiresIn: ttl }
  )
  return { token, jti, ttl }
}

export function recordUserSession(userId, jti, req, deviceLabel = 'Web Browser') {
  const ua = String(req?.headers?.['user-agent'] || '').slice(0, 240)
  const ip = String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64)
  if (isPgConfigured()) {
    pgQuery(
      `INSERT INTO user_sessions (user_id, jti, device_label, user_agent, ip_address)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (jti) DO NOTHING`,
      [Number(userId), jti, String(deviceLabel).slice(0, 80), ua, ip]
    ).catch(() => {})
    return
  }
  try {
    db.prepare(`
      INSERT INTO user_sessions (user_id, jti, device_label, user_agent, ip_address)
      VALUES (?, ?, ?, ?, ?)
    `).run(Number(userId), jti, String(deviceLabel).slice(0, 80), ua, ip)
  } catch {}
}

export function setSessionCookie(res, token, ttlSeconds = null) {
  const ttl = ttlSeconds || getSessionTtlSeconds()
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: ttl * 1000,
    path: '/',
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  })
}

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME]
  if (!token) return res.status(401).json({ error: 'Authentication required' })
  try {
    const payload = jwt.verify(token, JWT_SECRET)

    if (isPgConfigured()) {
      const row = await pgGet(
        'SELECT is_active, token_version, is_root_admin FROM users WHERE id = $1',
        [Number(payload.sub)]
      )
      const isActive = row && (row.is_active === true || row.is_active === 1)
      if (!row || !isActive || (payload.tv && Number(row.token_version) !== Number(payload.tv))) {
        clearSessionCookie(res)
        return res.status(401).json({ error: 'Session revoked or account disabled' })
      }
      if (payload.jti) {
        const sess = await pgGet(
          'SELECT id, revoked_at FROM user_sessions WHERE jti = $1',
          [payload.jti]
        )
        if (sess && sess.revoked_at) {
          clearSessionCookie(res)
          return res.status(401).json({ error: 'This device session was revoked' })
        }
        if (sess) {
          pgQuery('UPDATE user_sessions SET last_seen_at = NOW() WHERE id = $1', [sess.id]).catch(() => {})
        }
      }
      req.user = {
        id: Number(payload.sub),
        email: payload.email,
        role: payload.role,
        name: payload.name,
        is_root_admin: row.is_root_admin === true || row.is_root_admin === 1,
        jti: payload.jti || null,
      }
      return next()
    }

    const row = db.prepare('SELECT is_active, token_version, is_root_admin FROM users WHERE id = ?').get(payload.sub)
    if (!row || row.is_active !== 1 || (payload.tv && row.token_version !== payload.tv)) {
      clearSessionCookie(res)
      return res.status(401).json({ error: 'Session revoked or account disabled' })
    }
    if (payload.jti) {
      const sess = db.prepare('SELECT id, revoked_at FROM user_sessions WHERE jti = ?').get(payload.jti)
      if (sess && sess.revoked_at) {
        clearSessionCookie(res)
        return res.status(401).json({ error: 'This device session was revoked' })
      }
      if (sess) {
        db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?").run(sess.id)
      }
    }
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      name: payload.name,
      is_root_admin: row.is_root_admin === 1,
      jti: payload.jti || null,
    }
    next()
  } catch {
    clearSessionCookie(res)
    return res.status(401).json({ error: 'Invalid or expired session' })
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' })
    }
    next()
  }
}

// Enforce Root Admin OR Sub Admin module×action permission from DB matrix
export function hasModulePermission(user, moduleName, action = 'view') {
  if (!user) return false
  if (user.is_root_admin) return true
  if (user.role !== 'Admin') return false
  const colMap = {
    view: 'can_view',
    add: 'can_add',
    edit: 'can_edit',
    delete: 'can_delete',
    approve: 'can_approve',
  }
  const col = colMap[action]
  if (!col) return false
  try {
    const row = db
      .prepare(`SELECT ${col} AS allowed FROM sub_admin_module_permissions WHERE user_id = ? AND lower(module_name) = lower(?) LIMIT 1`)
      .get(user.id, moduleName)
    return Boolean(row && row.allowed === 1)
  } catch {
    return false
  }
}

export function requireModulePermission(moduleName, action = 'view') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    if (hasModulePermission(req.user, moduleName, action)) return next()
    logAudit(req.user.id, 'RBAC_DENIED', moduleName, null, `action=${action} role=${req.user.role}`)
    return res.status(403).json({ error: `Forbidden: missing ${moduleName} (${action}) permission.` })
  }
}

// Strict ownership helpers: zero cross-family or cross-class data leaks
export function getParentStudentIds(parentUserId) {
  return db
    .prepare('SELECT student_id FROM parent_students WHERE parent_user_id = ?')
    .all(parentUserId)
    .map((r) => r.student_id)
}

export function getTeacherDivisionIds(teacherUserId) {
  return db
    .prepare('SELECT DISTINCT division_id FROM teacher_assignments WHERE teacher_user_id = ?')
    .all(teacherUserId)
    .map((r) => r.division_id)
}

export function canAccessStudent(user, studentId) {
  if (user.role === 'Admin') return true
  if (user.role === 'Parent') {
    const row = db
      .prepare('SELECT 1 FROM parent_students WHERE parent_user_id = ? AND student_id = ?')
      .get(user.id, studentId)
    return Boolean(row)
  }
  if (user.role === 'Teacher') {
    const row = db
      .prepare(`
        SELECT 1
        FROM student_enrollments se
        JOIN teacher_assignments ta ON ta.division_id = se.division_id
        WHERE se.student_id = ? AND se.status = 'Active' AND ta.teacher_user_id = ?
        LIMIT 1
      `)
      .get(studentId, user.id)
    return Boolean(row)
  }
  return false
}

export function logAudit(userId, action, entityType, entityId = null, details = '') {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId || null, action, entityType, entityId, String(details).slice(0, 500))
  } catch {
    // Audit logging must not crash user requests
  }
}
