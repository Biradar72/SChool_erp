import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import { db } from '../db.js'
import { canAccessStudent, getParentStudentIds, logAudit, requireAuth, requireRole } from '../auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const uploadDir = path.resolve(__dirname, '../../uploads')
fs.mkdirSync(uploadDir, { recursive: true })

const ALLOWED_MIME = new Map([
  ['application/pdf', '.pdf'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['application/msword', '.doc'],
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['text/plain', '.txt'],
])
const MAX_BYTES = 5 * 1024 * 1024 // 5 MB

const router = Router()
router.use(requireAuth)

// Accepts JSON base64 upload (no external multer dependency needed, strict allowlist + size limit)
router.post('/upload', requireRole('Admin', 'Teacher', 'Parent'), (req, res) => {
  const originalName = path.basename(String(req.body?.filename || 'file')).replace(/[^\w.\- ]/g, '_').slice(0, 120)
  const mimeType = String(req.body?.mime_type || '')
  const entityType = String(req.body?.entity_type || 'general').slice(0, 40)
  const entityId = req.body?.entity_id ? Number(req.body.entity_id) : null
  const base64 = String(req.body?.content_base64 || '')

  const ext = ALLOWED_MIME.get(mimeType)
  if (!ext) {
    return res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, Word (DOC/DOCX), PNG, JPEG, TXT.' })
  }
  if (!base64) return res.status(400).json({ error: 'File content is required.' })

  const buf = Buffer.from(base64, 'base64')
  if (buf.length === 0 || buf.length > MAX_BYTES) {
    return res.status(400).json({ error: 'File must be between 1 byte and 5 MB.' })
  }

  // Magic-byte signature check prevents spoofed MIME types
  const isPdf = buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF'
  const isDocx = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
  const isDoc = buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0
  const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  const isValidMagic =
    (mimeType === 'application/pdf' && isPdf) ||
    (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' && isDocx) ||
    (mimeType === 'application/msword' && isDoc) ||
    (mimeType === 'image/png' && isPng) ||
    (mimeType === 'image/jpeg' && isJpg) ||
    (mimeType === 'text/plain' && !buf.includes(0x00))
  if (!isValidMagic) {
    logAudit(req.user.id, 'FILE_UPLOAD_REJECTED', entityType, null, `magic mismatch mime=${mimeType} name=${originalName}`)
    return res.status(400).json({ error: 'File content does not match declared file type.' })
  }

  // Random UUID filename prevents overwrite & path traversal
  const storedName = `${crypto.randomUUID()}${ext}`
  const targetPath = path.join(uploadDir, storedName)
  fs.writeFileSync(targetPath, buf)

  const r = db
    .prepare(`
      INSERT INTO secure_files (stored_name, original_name, mime_type, size_bytes, entity_type, entity_id, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(storedName, originalName, mimeType, buf.length, entityType, entityId, req.user.id)

  logAudit(req.user.id, 'FILE_UPLOAD', entityType, r.lastInsertRowid, originalName)
  return res.status(201).json({ file_id: r.lastInsertRowid, original_name: originalName, size_bytes: buf.length })
})

router.get('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid file id.' })
  const meta = db.prepare('SELECT * FROM secure_files WHERE id = ?').get(id)
  if (!meta) return res.status(404).json({ error: 'File not found.' })

  // Strict authorization check (fixes IDOR on private student/parent/staff files)
  let authorized = Boolean(req.user.is_root_admin || req.user.role === 'Admin' || meta.uploaded_by === req.user.id)
  if (!authorized) {
    const stuDoc = db.prepare('SELECT student_id FROM student_documents WHERE file_id = ? LIMIT 1').get(id)
    if (stuDoc && canAccessStudent(req.user, stuDoc.student_id)) authorized = true
  }
  if (!authorized) {
    const stuPhoto = db.prepare('SELECT id AS student_id FROM students WHERE photo_file_id = ? LIMIT 1').get(id)
    if (stuPhoto && canAccessStudent(req.user, stuPhoto.student_id)) authorized = true
  }
  if (!authorized) {
    const leaveDoc = db.prepare('SELECT student_id FROM student_leaves WHERE attachment_file_id = ? LIMIT 1').get(id)
    if (leaveDoc && canAccessStudent(req.user, leaveDoc.student_id)) authorized = true
  }
  if (!authorized && req.user.role === 'Parent') {
    const hw = db.prepare('SELECT division_id FROM homework WHERE file_id = ? LIMIT 1').get(id)
    if (hw) {
      const childIds = getParentStudentIds(req.user.id)
      if (childIds.length > 0) {
        const ph = childIds.map(() => '?').join(',')
        const match = db.prepare(`SELECT 1 FROM student_enrollments WHERE student_id IN (${ph}) AND division_id = ? AND status = 'Active' LIMIT 1`).get(...childIds, hw.division_id)
        if (match) authorized = true
      }
    }
  }
  if (!authorized) {
    logAudit(req.user.id, 'FILE_DOWNLOAD_DENIED', 'secure_files', id, `role=${req.user.role}`)
    return res.status(403).json({ error: 'Forbidden: you do not have access to this file.' })
  }

  // Path containment check
  const resolved = path.resolve(uploadDir, path.basename(meta.stored_name))
  if (!resolved.startsWith(uploadDir + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Stored file missing.' })
  }

  res.setHeader('Content-Type', meta.mime_type)
  res.setHeader('Content-Disposition', `attachment; filename="${meta.original_name}"`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  return res.sendFile(resolved)
})

export default router
