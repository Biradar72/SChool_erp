import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { db } from '../db.js'
import { isPgConfigured, pgGet } from '../pgDb.js'
import { logAudit, requireAuth, requireRole, hashPassword } from '../auth.js'
import {
  ADMIN_SECTIONS,
  SUB_ADMIN_PERMISSIONS,
  createInvitationToken,
  getModulePermissionsAndScopes,
  getScopeCatalog,
  getSubAdminAccess,
  isRootAdminUser,
  listRoleTemplates,
  sanitizeProfilePhoto,
  setModulePermissionsAndScopes,
  setRoleTemplateAccess,
  setSubAdminAccess,
} from '../rootAdmin.js'

const router = Router()
router.use(requireAuth)
router.use(requireRole('Admin'))

// Hard lock: EVERY Root Admin console endpoint requires the system-protected Root Admin
function requireRootAdmin(req, res, next) {
  if (req.user?.is_root_admin === true || (!isPgConfigured() && isRootAdminUser(req.user.id))) {
    return next()
  }
  logAudit(req.user.id, 'ROOT_ADMIN_ONLY_BLOCKED', 'root_admin', req.user.id, `${req.method} ${req.path}`)
  return res.status(403).json({ error: 'Only the system-protected Root Admin can perform this action.' })
}

router.use(requireRootAdmin)

// Metadata catalog of assignable permissions and dashboard sections
router.get('/catalog', (_req, res) => {
  return res.json({
    permissions: SUB_ADMIN_PERMISSIONS,
    sections: ADMIN_SECTIONS,
    role_templates: listRoleTemplates(),
  })
})

// Custom Department & Role Templates (editable, never hardcoded)
router.get('/role-templates', (_req, res) => {
  return res.json({ role_templates: listRoleTemplates() })
})

router.post('/role-templates', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 60)
  const department = String(req.body?.department || '').trim().slice(0, 80)
  const description = String(req.body?.description || '').trim().slice(0, 240)
  if (name.length < 2 || department.length < 2) {
    return res.status(400).json({ error: 'Role name and department are required.' })
  }
  if (db.prepare('SELECT id FROM sub_admin_role_templates WHERE LOWER(name) = LOWER(?)').get(name)) {
    return res.status(409).json({ error: 'A role template with this name already exists.' })
  }
  const r = db.prepare(`
    INSERT INTO sub_admin_role_templates (name, department, description, created_by)
    VALUES (?, ?, ?, ?)
  `).run(name, department, description, req.user.id)
  const tid = Number(r.lastInsertRowid)
  setRoleTemplateAccess(tid, req.body?.permissions || [], req.body?.allowed_sections || [])
  logAudit(req.user.id, 'ROLE_TEMPLATE_CREATED', 'sub_admin_role_templates', tid, `${name} (${department})`)
  return res.status(201).json({ role_templates: listRoleTemplates() })
})

router.patch('/role-templates/:id', (req, res) => {
  const tid = Number(req.params.id)
  if (!Number.isInteger(tid)) return res.status(400).json({ error: 'Invalid role template id.' })
  const existing = db.prepare('SELECT * FROM sub_admin_role_templates WHERE id = ?').get(tid)
  if (!existing) return res.status(404).json({ error: 'Role template not found.' })

  const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 60) : existing.name
  const department = req.body?.department !== undefined ? String(req.body.department).trim().slice(0, 80) : existing.department
  const description = req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 240) : existing.description
  if (name.length < 2 || department.length < 2) {
    return res.status(400).json({ error: 'Role name and department are required.' })
  }
  const clash = db.prepare('SELECT id FROM sub_admin_role_templates WHERE LOWER(name) = LOWER(?) AND id != ?').get(name, tid)
  if (clash) return res.status(409).json({ error: 'Another role template already uses this name.' })

  db.prepare('UPDATE sub_admin_role_templates SET name = ?, department = ?, description = ? WHERE id = ?')
    .run(name, department, description, tid)
  setRoleTemplateAccess(tid, req.body?.permissions, req.body?.allowed_sections)
  logAudit(req.user.id, 'ROLE_TEMPLATE_UPDATED', 'sub_admin_role_templates', tid, `${name} (${department})`)
  return res.json({ role_templates: listRoleTemplates() })
})

router.delete('/role-templates/:id', (req, res) => {
  const tid = Number(req.params.id)
  if (!Number.isInteger(tid)) return res.status(400).json({ error: 'Invalid role template id.' })
  const existing = db.prepare('SELECT name FROM sub_admin_role_templates WHERE id = ?').get(tid)
  db.prepare('UPDATE users SET role_template_id = NULL WHERE role_template_id = ?').run(tid)
  db.prepare('DELETE FROM sub_admin_role_template_permissions WHERE template_id = ?').run(tid)
  db.prepare('DELETE FROM sub_admin_role_template_sections WHERE template_id = ?').run(tid)
  db.prepare('DELETE FROM sub_admin_role_templates WHERE id = ?').run(tid)
  logAudit(req.user.id, 'ROLE_TEMPLATE_DELETED', 'sub_admin_role_templates', tid, existing?.name || '')
  return res.json({ role_templates: listRoleTemplates() })
})

// Duplicate a custom role template
router.post('/role-templates/:id/duplicate', (req, res) => {
  const tid = Number(req.params.id)
  if (!Number.isInteger(tid)) return res.status(400).json({ error: 'Invalid role template id.' })
  const src = db.prepare('SELECT * FROM sub_admin_role_templates WHERE id = ?').get(tid)
  if (!src) return res.status(404).json({ error: 'Role template not found.' })

  let copyName = `${src.name} (Copy)`
  let n = 2
  while (db.prepare('SELECT id FROM sub_admin_role_templates WHERE LOWER(name) = LOWER(?)').get(copyName)) {
    copyName = `${src.name} (Copy ${n})`
    n += 1
  }

  const r = db.prepare(`
    INSERT INTO sub_admin_role_templates (name, department, description, created_by)
    VALUES (?, ?, ?, ?)
  `).run(copyName, src.department, src.description, req.user.id)
  const newId = Number(r.lastInsertRowid)
  const perms = db.prepare('SELECT permission_key FROM sub_admin_role_template_permissions WHERE template_id = ?').all(tid).map((x) => x.permission_key)
  const secs = db.prepare('SELECT section_id FROM sub_admin_role_template_sections WHERE template_id = ?').all(tid).map((x) => x.section_id)
  setRoleTemplateAccess(newId, perms, secs)
  logAudit(req.user.id, 'ROLE_TEMPLATE_DUPLICATED', 'sub_admin_role_templates', newId, `Cloned from ${src.name} -> ${copyName}`)
  return res.status(201).json({ id: newId, name: copyName, role_templates: listRoleTemplates() })
})

// Assign a role template to multiple Sub Admins at once
router.post('/role-templates/:id/assign', (req, res) => {
  const tid = Number(req.params.id)
  if (!Number.isInteger(tid)) return res.status(400).json({ error: 'Invalid role template id.' })
  const tpl = db.prepare('SELECT * FROM sub_admin_role_templates WHERE id = ?').get(tid)
  if (!tpl) return res.status(404).json({ error: 'Role template not found.' })

  const userIds = Array.isArray(req.body?.user_ids)
    ? [...new Set(req.body.user_ids.map(Number).filter((x) => Number.isInteger(x) && !isRootAdminUser(x)))]
    : []
  if (userIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one Sub Admin account to assign.' })
  }

  const perms = db.prepare('SELECT permission_key FROM sub_admin_role_template_permissions WHERE template_id = ?').all(tid).map((x) => x.permission_key)
  const secs = db.prepare('SELECT section_id FROM sub_admin_role_template_sections WHERE template_id = ?').all(tid).map((x) => x.section_id)

  let assigned = 0
  for (const uid of userIds) {
    const u = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ? AND r.name = 'Admin' AND u.is_root_admin = 0").get(uid)
    if (!u) continue
    db.prepare('UPDATE users SET role_template_id = ?, department = ?, designation = ? WHERE id = ?')
      .run(tid, tpl.department, tpl.name, uid)
    setSubAdminAccess(uid, perms, secs)
    assigned += 1
  }

  logAudit(req.user.id, 'ROLE_TEMPLATE_ASSIGNED_BULK', 'sub_admin_role_templates', tid, `Assigned "${tpl.name}" to ${assigned} Sub Admin(s)`)
  return res.json({ ok: true, assigned, role_templates: listRoleTemplates() })
})

// Module x Action Permission Matrix + Data Scopes (Standards, Divisions, Subjects, Special Flags)
router.get('/scope-catalog', (_req, res) => {
  return res.json(getScopeCatalog())
})

router.get('/sub-admins/:id/permissions', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  const target = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.is_root_admin, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(targetId)
  if (!target || target.role_name !== 'Admin') {
    return res.status(404).json({ error: 'Sub Admin account not found.' })
  }
  return res.json({
    user: target,
    ...getModulePermissionsAndScopes(targetId),
  })
})

router.put('/sub-admins/:id/permissions', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  if (isRootAdminUser(targetId)) {
    return res.status(403).json({ error: 'System-protected Root Admin always retains full permissions.' })
  }
  const target = db.prepare(`
    SELECT u.id, u.email, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(targetId)
  if (!target || target.role_name !== 'Admin') {
    return res.status(404).json({ error: 'Sub Admin account not found.' })
  }

  setModulePermissionsAndScopes(targetId, req.body?.matrix, req.body?.scopes)
  const updated = getModulePermissionsAndScopes(targetId)
  logAudit(
    req.user.id,
    'SUB_ADMIN_PERMISSIONS_UPDATED',
    'users',
    targetId,
    `${target.email} export=${updated.scopes.can_export_reports} finance=${updated.scopes.can_access_financials} publish=${updated.scopes.can_approve_publish_content}`
  )
  return res.json({ ok: true, ...updated })
})

// List all users (including Root Admin + Sub Admins with profile fields, permissions & sections)
router.get('/users', (req, res) => {
  const includeArchived = req.query.include_archived === 'true'
  const whereClause = includeArchived ? '' : "WHERE COALESCE(u.account_status, 'Active') != 'Archived'"
  const users = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.phone,
           u.department, u.designation, u.employee_id, u.profile_photo_url,
           u.account_status, u.suspension_reason, u.suspended_at, u.archived_at,
           u.is_active, u.is_root_admin,
           r.name AS role_name, u.created_at
    FROM users u JOIN roles r ON r.id = u.role_id
    ${whereClause}
    ORDER BY u.is_root_admin DESC, r.name, u.full_name
  `).all().map((u) => {
    if (u.role_name === 'Admin') {
      const access = getSubAdminAccess(u.id)
      const pendingInvite = db.prepare(`
        SELECT expires_at FROM account_invitations
        WHERE user_id = ? AND used_at IS NULL
        ORDER BY id DESC LIMIT 1
      `).get(u.id)
      return {
        ...u,
        permissions: access.permissions,
        allowed_sections: access.allowed_sections,
        pending_invite_expires_at: pendingInvite?.expires_at || null,
      }
    }
    return { ...u, permissions: [], allowed_sections: [], pending_invite_expires_at: null }
  })
  return res.json({ users })
})

// View complete Sub Admin profile (details + permissions + sections + recent activity)
router.get('/sub-admins/:id', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  const u = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.phone,
           u.department, u.designation, u.employee_id, u.profile_photo_url,
           u.account_status, u.suspension_reason, u.suspended_at, u.archived_at,
           u.is_active, u.is_root_admin, u.created_at,
           r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(targetId)
  if (!u || u.role_name !== 'Admin') {
    return res.status(404).json({ error: 'Admin account not found.' })
  }
  const access = getSubAdminAccess(targetId)
  const pendingInvite = db.prepare(`
    SELECT expires_at, created_at FROM account_invitations
    WHERE user_id = ? AND used_at IS NULL
    ORDER BY id DESC LIMIT 1
  `).get(targetId)
  const recentActivity = db.prepare(`
    SELECT id, action, entity_type, entity_id, details, created_at
    FROM audit_logs
    WHERE user_id = ?
    ORDER BY id DESC LIMIT 10
  `).all(targetId)
  return res.json({
    profile: {
      ...u,
      permissions: access.permissions,
      allowed_sections: access.allowed_sections,
      pending_invite: pendingInvite || null,
      recent_activity: recentActivity,
    },
  })
})

// Create Sub Admin account via secure one-time invitation (Root Admin never sets or knows their password)
router.post('/sub-admins', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const username = String(req.body?.username || email).trim().toLowerCase().slice(0, 80)
  const fullName = String(req.body?.full_name || '').trim()
  const phone = String(req.body?.phone || '').trim().slice(0, 20)
  const department = String(req.body?.department || '').trim().slice(0, 80)
  const designation = String(req.body?.designation || '').trim().slice(0, 80)
  const employeeId = String(req.body?.employee_id || '').trim().slice(0, 40)
  const profilePhotoUrl = sanitizeProfilePhoto(req.body?.profile_photo_url)
  const requestedStatus = req.body?.account_status === 'Disabled' ? 'Disabled' : 'Invited'
  const permissions = Array.isArray(req.body?.permissions)
    ? req.body.permissions
    : ['manage_students', 'manage_academics', 'manage_comms']
  const allowedSections = Array.isArray(req.body?.allowed_sections)
    ? req.body.allowed_sections
    : ['dashboard', 'students', 'timetable', 'attendance', 'homework', 'marks', 'comms']

  if (!email.includes('@') || fullName.length < 2) {
    return res.status(400).json({ error: 'Valid full name and email address are required.' })
  }
  if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' })
  }
  if (username && db.prepare("SELECT id FROM users WHERE LOWER(COALESCE(username, '')) = ?").get(username)) {
    return res.status(409).json({ error: 'This username is already taken.' })
  }

  // Generate an unusable random password hash — Sub Admin sets their own password via invite link
  const unusableSecret = crypto.randomBytes(48).toString('base64url')
  const adminRoleId = db.prepare("SELECT id FROM roles WHERE name = 'Admin'").get().id
  const r = db.prepare(`
    INSERT INTO users (
      email, username, full_name, role_id, password_hash, phone,
      department, designation, employee_id, profile_photo_url,
      account_status, is_active, is_root_admin, token_version
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1)
  `).run(
    email, username, fullName, adminRoleId, hashPassword(unusableSecret), phone,
    department, designation, employeeId, profilePhotoUrl, requestedStatus
  )
  const newId = Number(r.lastInsertRowid)
  setSubAdminAccess(newId, permissions, allowedSections)
  const access = getSubAdminAccess(newId)

  const { rawToken, expiresAt } = createInvitationToken(newId, req.user.id, 48)
  const origin = `${req.protocol}://${req.get('host')}`
  const inviteLink = `${origin}/?invite=${rawToken}`

  logAudit(
    req.user.id,
    'SUB_ADMIN_INVITED',
    'users',
    newId,
    `${email} dept=${department || '-'} perms=${access.permissions.length} sections=${access.allowed_sections.length}`
  )
  return res.status(201).json({
    id: newId,
    email,
    username,
    full_name: fullName,
    phone,
    department,
    designation,
    employee_id: employeeId,
    profile_photo_url: profilePhotoUrl,
    account_status: requestedStatus,
    is_active: 0,
    role: 'Admin',
    is_root_admin: false,
    permissions: access.permissions,
    allowed_sections: access.allowed_sections,
    invitation: {
      link: inviteLink,
      expires_at: expiresAt,
      delivery_mode: process.env.SMTP_HOST ? 'email' : 'local_link',
    },
  })
})

// Edit Sub Admin details, permissions, and dashboard sections
router.patch('/sub-admins/:id', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  if (isRootAdminUser(targetId)) {
    logAudit(req.user.id, 'ROOT_ADMIN_PROTECT_BLOCKED', 'users', targetId, 'Blocked attempt to edit Root Admin via Sub Admin endpoint')
    return res.status(403).json({ error: 'System-protected Root Admin cannot be modified here.' })
  }

  const target = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.phone,
           u.department, u.designation, u.employee_id, u.profile_photo_url,
           u.account_status, u.is_active, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(targetId)
  if (!target || target.role_name !== 'Admin') {
    return res.status(404).json({ error: 'Sub Admin account not found.' })
  }

  const fullName = req.body?.full_name !== undefined ? String(req.body.full_name).trim() : target.full_name
  const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : target.email
  const username = req.body?.username !== undefined ? String(req.body.username).trim().toLowerCase().slice(0, 80) : (target.username || email)
  const phone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 20) : target.phone
  const department = req.body?.department !== undefined ? String(req.body.department).trim().slice(0, 80) : (target.department || '')
  const designation = req.body?.designation !== undefined ? String(req.body.designation).trim().slice(0, 80) : (target.designation || '')
  const employeeId = req.body?.employee_id !== undefined ? String(req.body.employee_id).trim().slice(0, 40) : (target.employee_id || '')
  const profilePhotoUrl = req.body?.profile_photo_url !== undefined
    ? sanitizeProfilePhoto(req.body.profile_photo_url)
    : (target.profile_photo_url || '')

  let accountStatus = target.account_status || (target.is_active ? 'Active' : 'Disabled')
  let isActive = target.is_active
  if (req.body?.account_status && ['Active', 'Invited', 'Disabled'].includes(req.body.account_status)) {
    accountStatus = req.body.account_status
    isActive = accountStatus === 'Active' ? 1 : 0
  }

  if (!email.includes('@') || fullName.length < 2) {
    return res.status(400).json({ error: 'Valid name and email are required.' })
  }
  const clash = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(email, targetId)
  if (clash) {
    return res.status(409).json({ error: 'Another account already uses this email.' })
  }

  db.prepare(`
    UPDATE users
    SET full_name = ?, email = ?, username = ?, phone = ?,
        department = ?, designation = ?, employee_id = ?,
        profile_photo_url = ?, account_status = ?, is_active = ?
    WHERE id = ?
  `).run(
    fullName, email, username, phone,
    department, designation, employeeId,
    profilePhotoUrl, accountStatus, isActive, targetId
  )

  if (req.body?.permissions !== undefined || req.body?.allowed_sections !== undefined) {
    setSubAdminAccess(targetId, req.body?.permissions, req.body?.allowed_sections)
  }

  const access = getSubAdminAccess(targetId)
  logAudit(req.user.id, 'SUB_ADMIN_UPDATED', 'users', targetId, `${email} status=${accountStatus} perms=${access.permissions.length} sections=${access.allowed_sections.length}`)
  return res.json({
    ok: true,
    id: targetId,
    full_name: fullName,
    email,
    username,
    phone,
    department,
    designation,
    employee_id: employeeId,
    profile_photo_url: profilePhotoUrl,
    account_status: accountStatus,
    is_active: isActive,
    permissions: access.permissions,
    allowed_sections: access.allowed_sections,
  })
})

// Reset Access: sends a secure one-time recovery/password-setup link (Root Admin never sees password) & revokes live sessions
router.post('/sub-admins/:id/reset-access', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  if (isRootAdminUser(targetId)) {
    return res.status(403).json({ error: 'Use environment config to manage Root Admin credentials.' })
  }

  const target = db.prepare('SELECT id, email, full_name, role_id FROM users WHERE id = ?').get(targetId)
  if (!target) return res.status(404).json({ error: 'Account not found.' })

  const { rawToken, expiresAt } = createInvitationToken(targetId, req.user.id, 48)
  db.prepare(`
    UPDATE users
    SET account_status = 'Invited', is_active = 0, suspension_reason = '', suspended_at = NULL, token_version = token_version + 1
    WHERE id = ?
  `).run(targetId)
  const origin = `${req.protocol}://${req.get('host')}`
  const inviteLink = `${origin}/?invite=${rawToken}`

  logAudit(req.user.id, 'SUB_ADMIN_ACCESS_RESET', 'users', targetId, `Recovery link issued & sessions revoked for ${target.email}`)
  return res.json({
    ok: true,
    email: target.email,
    invitation: {
      link: inviteLink,
      expires_at: expiresAt,
      delivery_mode: process.env.SMTP_HOST ? 'email' : 'local_link',
    },
    message: 'Secure recovery link generated and all live sessions revoked.',
  })
})

// Suspend account for security reasons (blocks login + forces logout from all devices)
router.post('/sub-admins/:id/suspend', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  if (isRootAdminUser(targetId)) {
    return res.status(403).json({ error: 'System-protected Root Admin cannot be suspended.' })
  }
  const target = db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetId)
  if (!target) return res.status(404).json({ error: 'Account not found.' })

  const reason = String(req.body?.reason || 'Suspended by Root Admin for security review.').trim().slice(0, 250)
  db.prepare(`
    UPDATE users
    SET account_status = 'Suspended', is_active = 0, suspension_reason = ?, suspended_at = datetime('now'), token_version = token_version + 1
    WHERE id = ?
  `).run(reason, targetId)
  db.prepare('DELETE FROM account_invitations WHERE user_id = ? AND used_at IS NULL').run(targetId)
  logAudit(req.user.id, 'SUB_ADMIN_SUSPENDED', 'users', targetId, `${target.email} reason=${reason}`)
  return res.json({ ok: true, account_status: 'Suspended', reason })
})

// Revoke Sessions: immediately log the account out from all devices without disabling it
router.post('/sub-admins/:id/revoke-sessions', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })
  if (isRootAdminUser(targetId)) {
    return res.status(403).json({ error: 'System-protected Root Admin sessions are locked.' })
  }
  const target = db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetId)
  if (!target) return res.status(404).json({ error: 'Account not found.' })

  db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(targetId)
  db.prepare("UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL").run(targetId)
  logAudit(req.user.id, 'SUB_ADMIN_SESSIONS_REVOKED', 'users', targetId, `All device sessions revoked for ${target.email}`)
  return res.json({ ok: true, message: `All active sessions revoked for ${target.email}.` })
})

// View active devices & sessions across all users
router.get('/sessions', (_req, res) => {
  const sessions = db.prepare(`
    SELECT s.id, s.user_id, s.device_label, s.ip_address, s.created_at, s.last_seen_at,
           u.full_name, u.email, r.name AS role_name, u.is_root_admin
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    JOIN roles r ON r.id = u.role_id
    WHERE s.revoked_at IS NULL
    ORDER BY s.last_seen_at DESC
    LIMIT 100
  `).all()
  return res.json({ sessions })
})

// Revoke one specific device session
router.delete('/sessions/:id', (req, res) => {
  const sid = Number(req.params.id)
  if (!Number.isInteger(sid)) return res.status(400).json({ error: 'Invalid session id.' })
  const sess = db.prepare('SELECT id, user_id, device_label FROM user_sessions WHERE id = ?').get(sid)
  if (!sess) return res.status(404).json({ error: 'Session not found.' })
  db.prepare("UPDATE user_sessions SET revoked_at = datetime('now') WHERE id = ?").run(sid)
  logAudit(req.user.id, 'SESSION_REVOKED', 'user_sessions', sid, `user=${sess.user_id} device=${sess.device_label}`)
  return res.json({ ok: true })
})

// Activate or deactivate account (immediately revokes live sessions on disable)
router.patch('/users/:id/status', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })

  if (isRootAdminUser(targetId)) {
    logAudit(req.user.id, 'ROOT_ADMIN_PROTECT_BLOCKED', 'users', targetId, 'Blocked attempt to deactivate Root Admin')
    return res.status(403).json({ error: 'System-protected Root Admin cannot be deactivated or modified.' })
  }

  const isActive = req.body?.is_active ? 1 : 0
  const nextStatus = isActive ? 'Active' : 'Disabled'
  db.prepare(`
    UPDATE users
    SET is_active = ?, account_status = ?,
        suspension_reason = CASE WHEN ? = 1 THEN '' ELSE suspension_reason END,
        suspended_at = CASE WHEN ? = 1 THEN NULL ELSE suspended_at END,
        token_version = token_version + 1
    WHERE id = ?
  `).run(isActive, nextStatus, isActive, isActive, targetId)
  logAudit(req.user.id, isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'users', targetId, `status=${nextStatus}`)
  return res.json({ ok: true, account_status: nextStatus })
})

// Delete: revoke Sub Admin access & ARCHIVE record (preserves audit trail)
router.delete('/users/:id', (req, res) => {
  const targetId = Number(req.params.id)
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'Invalid user id.' })

  if (isRootAdminUser(targetId)) {
    logAudit(req.user.id, 'ROOT_ADMIN_DELETE_BLOCKED', 'users', targetId, 'Blocked attempt to delete Root Admin')
    return res.status(403).json({ error: 'System-protected Root Admin cannot be deleted.' })
  }

  const target = db.prepare(`
    SELECT u.id, u.email, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(targetId)
  if (!target) return res.status(404).json({ error: 'Account not found.' })

  db.prepare('DELETE FROM sub_admin_permissions WHERE user_id = ?').run(targetId)
  db.prepare('DELETE FROM sub_admin_sections WHERE user_id = ?').run(targetId)
  db.prepare('DELETE FROM account_invitations WHERE user_id = ? AND used_at IS NULL').run(targetId)

  if (target.role_name === 'Admin') {
    db.prepare(`
      UPDATE users
      SET is_active = 0, account_status = 'Archived', archived_at = datetime('now'), token_version = token_version + 1
      WHERE id = ?
    `).run(targetId)
    logAudit(req.user.id, 'SUB_ADMIN_ARCHIVED', 'users', targetId, `Access revoked & archived (${target.email})`)
    return res.json({ ok: true, archived: true })
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId)
  logAudit(req.user.id, 'USER_DELETE', 'users', targetId, target.email)
  return res.json({ ok: true, archived: false })
})

// View Sub Admin activities (audit log filtered to Sub Admins by default, or specific user_id)
router.get('/activities', (req, res) => {
  const userId = req.query.user_id ? Number(req.query.user_id) : null
  const scope = req.query.scope === 'all' ? 'all' : 'sub_admins'
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300)

  let rows
  if (userId && Number.isInteger(userId)) {
    rows = db.prepare(`
      SELECT a.id, a.user_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
             u.full_name, u.email, r.name AS role_name, u.is_root_admin
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.user_id
      LEFT JOIN roles r ON r.id = u.role_id
      WHERE a.user_id = ?
      ORDER BY a.id DESC
      LIMIT ?
    `).all(userId, limit)
  } else if (scope === 'all') {
    rows = db.prepare(`
      SELECT a.id, a.user_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
             u.full_name, u.email, r.name AS role_name, u.is_root_admin
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.user_id
      LEFT JOIN roles r ON r.id = u.role_id
      ORDER BY a.id DESC
      LIMIT ?
    `).all(limit)
  } else {
    rows = db.prepare(`
      SELECT a.id, a.user_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
             u.full_name, u.email, r.name AS role_name, u.is_root_admin
      FROM audit_logs a
      JOIN users u ON u.id = a.user_id
      JOIN roles r ON r.id = u.role_id
      WHERE r.name = 'Admin' AND u.is_root_admin = 0
      ORDER BY a.id DESC
      LIMIT ?
    `).all(limit)
  }
  return res.json({ activities: rows })
})

// Enhanced Admin Activity Monitoring (last login, failed logins, category filters & security alerts)
router.get('/monitoring', (req, res) => {
  const category = String(req.query.category || 'all')
  const userId = req.query.user_id ? Number(req.query.user_id) : null
  const scope = req.query.scope === 'all' ? 'all' : 'sub_admins'
  const limit = Math.min(Math.max(Number(req.query.limit) || 120, 1), 300)

  const subAdminSummary = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.department, u.account_status, u.is_active,
           (SELECT MAX(created_at) FROM audit_logs a WHERE a.user_id = u.id AND a.action = 'LOGIN_OK') AS last_login,
           (SELECT COUNT(*) FROM audit_logs a WHERE a.user_id = u.id AND a.action = 'LOGIN_OK') AS login_count,
           (SELECT COUNT(*) FROM audit_logs a WHERE a.action = 'LOGIN_FAILED' AND a.details LIKE '%' || LOWER(u.email) || '%') AS failed_logins,
           (SELECT COUNT(*) FROM audit_logs a WHERE a.entity_type = 'users' AND a.entity_id = u.id AND a.action = 'SUB_ADMIN_PERMISSIONS_UPDATED') AS permission_changes
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name = 'Admin' AND u.is_root_admin = 0
    ORDER BY u.full_name
  `).all()

  const categoryClauses = {
    all: '1=1',
    logins: "a.action = 'LOGIN_OK'",
    failed_logins: "a.action = 'LOGIN_FAILED'",
    status_changes: "a.action IN ('USER_ACTIVATED','USER_DEACTIVATED','SUB_ADMIN_SUSPENDED','SUB_ADMIN_ARCHIVED','SUB_ADMIN_ACCESS_RESET','SUB_ADMIN_SESSIONS_REVOKED','SUB_ADMIN_INVITED','INVITATION_ACCEPTED')",
    permissions: "(a.action LIKE '%PERMISSION%' OR a.action LIKE 'ROLE_TEMPLATE_%')",
    exports: "(a.action LIKE '%EXPORT%' OR a.action LIKE '%CSV%')",
    deleted_archived: "(a.action LIKE '%DELETE%' OR a.action LIKE '%ARCHIVED%')",
    approvals: "(a.action LIKE '%APPROV%' OR a.action LIKE '%PUBLISH%')",
    security_alerts: "(a.action LIKE '%BLOCKED%' OR a.action IN ('LOGIN_FAILED','SUB_ADMIN_SUSPENDED','SUB_ADMIN_SESSIONS_REVOKED'))",
  }
  const catSql = categoryClauses[category] || '1=1'

  let where = `WHERE ${catSql}`
  const params = []
  if (userId && Number.isInteger(userId)) {
    where += ' AND a.user_id = ?'
    params.push(userId)
  } else if (scope === 'sub_admins' && category !== 'failed_logins' && category !== 'security_alerts') {
    where += " AND r.name = 'Admin' AND COALESCE(u.is_root_admin, 0) = 0"
  }
  params.push(limit)

  const activities = db.prepare(`
    SELECT a.id, a.user_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
           u.full_name, u.email, r.name AS role_name, u.is_root_admin
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    ${where}
    ORDER BY a.id DESC
    LIMIT ?
  `).all(...params)

  const securityAlertCount = db.prepare(`
    SELECT COUNT(*) AS c FROM audit_logs
    WHERE action LIKE '%BLOCKED%' OR action IN ('LOGIN_FAILED','SUB_ADMIN_SUSPENDED','SUB_ADMIN_SESSIONS_REVOKED')
  `).get().c

  return res.json({
    summary: subAdminSummary,
    security_alert_count: securityAlertCount,
    activities,
  })
})

// System-wide settings (complete Root Admin control)
router.get('/settings', (_req, res) => {
  const rows = db.prepare('SELECT key, value, updated_by, updated_at FROM system_settings ORDER BY key').all()
  const settings = {}
  for (const r of rows) settings[r.key] = r.value
  return res.json({ settings, rows })
})

// Executive Root Admin Dashboard (strictly Root Admin only)
router.get('/dashboard', async (_req, res) => {
  const today = new Date().toISOString().slice(0, 10)
  const count = (sql, ...args) => db.prepare(sql).get(...args)?.c || 0

  // 1 & 2. People and academic structure counts (Supabase PostgreSQL primary when configured)
  let totalStudents = count('SELECT COUNT(*) AS c FROM students')
  let activeStudents = count("SELECT COUNT(*) AS c FROM students WHERE status = 'Active'")
  let totalTeachers = count("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher'")
  let totalParents = count("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Parent'")
  let totalSubAdmins = count("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' AND u.is_root_admin = 0")
  let disabledAccounts = count('SELECT COUNT(*) AS c FROM users WHERE is_active = 0')
  let totalStandards = count('SELECT COUNT(*) AS c FROM standards')
  let totalDivisions = count('SELECT COUNT(*) AS c FROM divisions')
  let totalSubjects = count('SELECT COUNT(*) AS c FROM subjects')
  let pgFeeRow = null
  let dataSource = 'sqlite'

  if (isPgConfigured()) {
    try {
      const pgCounts = await pgGet(`
        SELECT
          (SELECT COUNT(*)::int FROM students) AS total_students,
          (SELECT COUNT(*)::int FROM students WHERE status = 'Active') AS active_students,
          (SELECT COUNT(*)::int FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher') AS total_teachers,
          (SELECT COUNT(*)::int FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Parent') AS total_parents,
          (SELECT COUNT(*)::int FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' AND u.is_root_admin = FALSE) AS total_sub_admins,
          (SELECT COUNT(*)::int FROM users WHERE is_active = FALSE) AS disabled_accounts,
          (SELECT COUNT(*)::int FROM standards) AS total_standards,
          (SELECT COUNT(*)::int FROM divisions) AS total_divisions,
          (SELECT COUNT(*)::int FROM subjects) AS total_subjects
      `)
      if (pgCounts) {
        totalStudents = pgCounts.total_students
        activeStudents = pgCounts.active_students
        totalTeachers = pgCounts.total_teachers
        totalParents = pgCounts.total_parents
        totalSubAdmins = pgCounts.total_sub_admins
        disabledAccounts = pgCounts.disabled_accounts
        totalStandards = pgCounts.total_standards
        totalDivisions = pgCounts.total_divisions
        totalSubjects = pgCounts.total_subjects
        dataSource = 'supabase'
      }
      pgFeeRow = await pgGet(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'Paid' THEN (amount - concession) ELSE 0 END), 0)::float8 AS collected,
          COALESCE(SUM(CASE WHEN status != 'Paid' THEN (amount - concession) ELSE 0 END), 0)::float8 AS pending,
          COUNT(CASE WHEN status != 'Paid' THEN 1 END)::int AS pending_invoices,
          COUNT(*)::int AS total_invoices
        FROM fee_invoices
      `).catch(() => null)
    } catch (err) {
      console.warn('[PG /root-admin/dashboard fallback]', err.message)
    }
  }

  // 3. Today's attendance percentage (with latest date fallback for clarity)
  let attDate = today
  let attRows = db.prepare(`
    SELECT ast.name, COUNT(*) AS cnt
    FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id
    WHERE a.date = ?
    GROUP BY ast.name
  `).all(today)
  let isFallbackDate = false
  if (attRows.length === 0) {
    const latest = db.prepare('SELECT MAX(date) AS d FROM attendance').get()?.d
    if (latest) {
      attDate = latest
      isFallbackDate = true
      attRows = db.prepare(`
        SELECT ast.name, COUNT(*) AS cnt
        FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id
        WHERE a.date = ?
        GROUP BY ast.name
      `).all(latest)
    }
  }
  const attTotal = attRows.reduce((s, r) => s + r.cnt, 0)
  const attPresent = attRows
    .filter((r) => ['Present', 'Late', 'Half-Day'].includes(r.name))
    .reduce((s, r) => s + r.cnt, 0)
  const attendancePct = attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : 0

  // 4. Fees collected and pending
  const feeRow = pgFeeRow || db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'Paid' THEN (amount - concession) ELSE 0 END), 0) AS collected,
      COALESCE(SUM(CASE WHEN status != 'Paid' THEN (amount - concession) ELSE 0 END), 0) AS pending,
      COUNT(CASE WHEN status != 'Paid' THEN 1 END) AS pending_invoices,
      COUNT(*) AS total_invoices
    FROM fee_invoices
  `).get()

  // 5. Upcoming examinations
  let upcomingExams = db.prepare(`
    SELECT e.id, e.name, e.start_date, et.name AS exam_type
    FROM exams e JOIN exam_types et ON et.id = e.exam_type_id
    WHERE e.start_date >= ?
    ORDER BY e.start_date ASC
    LIMIT 6
  `).all(today)
  const examsFallback = upcomingExams.length === 0
  if (examsFallback) {
    upcomingExams = db.prepare(`
      SELECT e.id, e.name, e.start_date, et.name AS exam_type
      FROM exams e JOIN exam_types et ON et.id = e.exam_type_id
      ORDER BY e.start_date DESC
      LIMIT 6
    `).all()
  }

  // 6. Student academic performance
  const perfRow = db.prepare(`
    SELECT
      COUNT(*) AS entries,
      COALESCE(ROUND(AVG(CASE WHEN max_marks > 0 THEN (marks_obtained * 100.0 / max_marks) END), 1), 0) AS avg_pct,
      COALESCE(ROUND(MAX(CASE WHEN max_marks > 0 THEN (marks_obtained * 100.0 / max_marks) END), 1), 0) AS highest_pct,
      COALESCE(ROUND(MIN(CASE WHEN max_marks > 0 THEN (marks_obtained * 100.0 / max_marks) END), 1), 0) AS lowest_pct
    FROM exam_marks
  `).get()
  const subjectPerformance = db.prepare(`
    SELECT sub.name AS subject,
           ROUND(AVG(CASE WHEN m.max_marks > 0 THEN (m.marks_obtained * 100.0 / m.max_marks) END), 1) AS avg_pct,
           COUNT(*) AS records
    FROM exam_marks m JOIN subjects sub ON sub.id = m.subject_id
    GROUP BY sub.id
    ORDER BY avg_pct DESC
    LIMIT 6
  `).all()

  // 7. Learning Academy activity
  const academy = {
    abacus_attempts: count('SELECT COUNT(*) AS c FROM abacus_attempts'),
    vedic_sessions: count('SELECT COUNT(*) AS c FROM vedic_progress'),
    brain_gym_scores: count('SELECT COUNT(*) AS c FROM brain_gym_scores'),
    daily_lessons_completed: count('SELECT COUNT(*) AS c FROM daily_lesson_completions'),
    quiz_attempts: count('SELECT COUNT(*) AS c FROM quiz_attempts'),
    writing_submissions: count('SELECT COUNT(*) AS c FROM writing_submissions'),
    total_maths_stars: db.prepare('SELECT COALESCE(SUM(maths_stars), 0) AS s FROM learning_progress').get()?.s || 0,
    total_gk_correct: db.prepare('SELECT COALESCE(SUM(gk_correct), 0) AS s FROM learning_progress').get()?.s || 0,
  }

  // 8. AI Teacher usage
  const aiTotalQueries = count('SELECT COUNT(*) AS c FROM ai_teacher_history')
  const aiByCharacter = db.prepare(`
    SELECT character_key, COUNT(*) AS queries
    FROM ai_teacher_history
    GROUP BY character_key
    ORDER BY queries DESC
  `).all()
  const aiRecent = db.prepare(`
    SELECT h.id, h.character_key, h.topic_query, h.created_at, s.full_name AS student_name
    FROM ai_teacher_history h LEFT JOIN students s ON s.id = h.student_id
    ORDER BY h.id DESC
    LIMIT 5
  `).all()

  // 9. Textbook & syllabus processing status
  const textbookStatus = {
    chapters_total: count('SELECT COUNT(*) AS c FROM chapters'),
    topics_total: count('SELECT COUNT(*) AS c FROM topics'),
    chapters_completed: count('SELECT COUNT(*) AS c FROM syllabus_progress WHERE is_completed = 1'),
    daily_lessons_total: count('SELECT COUNT(*) AS c FROM daily_lessons'),
    daily_lessons_approved: count('SELECT COUNT(*) AS c FROM daily_lessons WHERE is_approved = 1'),
    daily_lessons_pending: count('SELECT COUNT(*) AS c FROM daily_lessons WHERE is_approved = 0'),
    uploaded_files: count('SELECT COUNT(*) AS c FROM secure_files'),
  }

  // 10. Pending approvals breakdown
  const pendingApprovals = {
    content_hub: count("SELECT COUNT(*) AS c FROM content_items WHERE status IN ('Draft', 'Awaiting Approval')"),
    daily_news: count("SELECT COUNT(*) AS c FROM daily_news WHERE status IN ('Draft', 'Pending Review', 'Awaiting Approval')"),
    gk_items: count('SELECT COUNT(*) AS c FROM learning_items WHERE is_approved = 0'),
    attendance_corrections: count("SELECT COUNT(*) AS c FROM attendance_corrections WHERE status = 'Pending'"),
    staff_leaves: count("SELECT COUNT(*) AS c FROM staff_leaves WHERE status = 'Pending'"),
    content_reports: count("SELECT COUNT(*) AS c FROM content_reports WHERE status = 'Open'"),
    admissions: count("SELECT COUNT(*) AS c FROM admissions WHERE status IN ('Pending', 'New', 'Applied')"),
  }
  const totalPendingApprovals = Object.values(pendingApprovals).reduce((a, b) => a + b, 0)

  // 11. Recent administrative activities
  const recentActivities = db.prepare(`
    SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
           u.full_name, u.email, r.name AS role_name
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    ORDER BY a.id DESC
    LIMIT 12
  `).all()

  // 12. System health & alerts
  const settingsRows = db.prepare('SELECT key, value FROM system_settings').all()
  const sysSettings = {}
  for (const r of settingsRows) sysSettings[r.key] = r.value

  let dbSizeKb = 0
  try {
    const dbFile = path.resolve(process.cwd(), 'data', 'school_erp.sqlite')
    if (fs.existsSync(dbFile)) dbSizeKb = Math.round(fs.statSync(dbFile).size / 1024)
  } catch {}

  const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10
  const uptimeSeconds = Math.floor(process.uptime())

  const alerts = []
  if (sysSettings.maintenance_mode === 'true') {
    alerts.push({ level: 'warning', message: 'Maintenance mode is currently enabled.' })
  }
  if (totalPendingApprovals > 0) {
    alerts.push({ level: 'info', message: `${totalPendingApprovals} item(s) waiting for administrative approval.` })
  }
  if (feeRow.pending > 0) {
    alerts.push({ level: 'warning', message: `${feeRow.pending_invoices} fee invoice(s) pending (Rs ${feeRow.pending.toLocaleString('en-IN')}).` })
  }
  if (pendingApprovals.content_reports > 0) {
    alerts.push({ level: 'danger', message: `${pendingApprovals.content_reports} open student content mistake report(s).` })
  }
  if (disabledAccounts > 0) {
    alerts.push({ level: 'info', message: `${disabledAccounts} user account(s) are currently disabled.` })
  }
  if (isFallbackDate) {
    alerts.push({ level: 'info', message: `No attendance marked for today (${today}); showing latest record (${attDate}).` })
  }
  if (alerts.length === 0) {
    alerts.push({ level: 'ok', message: 'All systems healthy. No active alerts.' })
  }

  return res.json({
    data_source: dataSource,
    counts: {
      total_students: totalStudents,
      active_students: activeStudents,
      total_teachers: totalTeachers,
      total_parents: totalParents,
      total_sub_admins: totalSubAdmins,
      total_standards: totalStandards,
      total_divisions: totalDivisions,
      total_subjects: totalSubjects,
    },
    attendance: {
      date: attDate,
      is_fallback: isFallbackDate,
      percentage: attendancePct,
      present_count: attPresent,
      total_marked: attTotal,
      breakdown: attRows,
    },
    fees: {
      collected: feeRow.collected,
      pending: feeRow.pending,
      pending_invoices: feeRow.pending_invoices,
      total_invoices: feeRow.total_invoices,
    },
    upcoming_exams: {
      is_recent_fallback: examsFallback,
      items: upcomingExams,
    },
    academic_performance: {
      ...perfRow,
      by_subject: subjectPerformance,
    },
    learning_academy: academy,
    ai_teacher: {
      total_queries: aiTotalQueries,
      by_character: aiByCharacter,
      recent: aiRecent,
    },
    textbook_status: textbookStatus,
    pending_approvals: {
      total: totalPendingApprovals,
      breakdown: pendingApprovals,
    },
    recent_activities: recentActivities,
    system_health: {
      status: sysSettings.maintenance_mode === 'true' ? 'Maintenance' : 'Healthy',
      db_connected: true,
      db_size_kb: dbSizeKb,
      memory_mb: memMb,
      uptime_seconds: uptimeSeconds,
      node_version: process.version,
      disabled_accounts: disabledAccounts,
      section_locks_enforced: sysSettings.enforce_sub_admin_section_locks !== 'false',
      alerts,
    },
  })
})

router.put('/settings', (req, res) => {
  const allowedKeys = new Set([
    'school_name',
    'allow_sub_admin_exports',
    'maintenance_mode',
    'session_timeout_hours',
    'enforce_sub_admin_section_locks',
    'require_admin_2fa',
    'password_min_length',
    'password_require_uppercase',
    'password_require_number',
    'password_require_symbol',
  ])
  const input = req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : req.body || {}
  const upsert = db.prepare(`
    INSERT INTO system_settings (key, value, updated_by, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `)
  const changed = []
  for (const [k, v] of Object.entries(input)) {
    if (!allowedKeys.has(k)) continue
    const strVal = String(v).slice(0, 200)
    upsert.run(k, strVal, req.user.id)
    changed.push(`${k}=${strVal}`)
  }
  if (changed.length > 0) {
    logAudit(req.user.id, 'SYSTEM_SETTINGS_UPDATED', 'system_settings', null, changed.join(', '))
  }
  const rows = db.prepare('SELECT key, value, updated_by, updated_at FROM system_settings ORDER BY key').all()
  const settings = {}
  for (const r of rows) settings[r.key] = r.value
  return res.json({ ok: true, settings, rows })
})

export default router
