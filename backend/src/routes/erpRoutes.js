import crypto from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { isPgConfigured, pgAll, pgGet } from '../pgDb.js'
import {
  canAccessStudent,
  getParentStudentIds,
  getTeacherDivisionIds,
  logAudit,
  requireAuth,
  requireRole,
} from '../auth.js'

const router = Router()
router.use(requireAuth)

function deriveGrade(pct) {
  const row = db
    .prepare('SELECT grade_label FROM grade_scales WHERE ? >= min_pct AND ? <= max_pct ORDER BY min_pct DESC LIMIT 1')
    .get(pct, pct)
  return row?.grade_label || 'N/A'
}

// Lookup metadata for configurable dropdowns (Supabase PostgreSQL primary when configured)
router.get('/meta', async (_req, res) => {
  if (isPgConfigured()) {
    try {
      const [
        standards,
        divisions,
        mediums,
        streams,
        languages,
        subjects,
        rooms,
        academic_years,
        attendance_statuses,
      ] = await Promise.all([
        pgAll('SELECT id, std_number, label FROM standards ORDER BY std_number'),
        pgAll('SELECT d.id, d.standard_id, d.name, st.std_number, st.label AS standard_label FROM divisions d JOIN standards st ON st.id = d.standard_id ORDER BY st.std_number, d.name'),
        pgAll('SELECT id, name FROM mediums ORDER BY name'),
        pgAll('SELECT id, name FROM streams ORDER BY name'),
        pgAll('SELECT id, code, name FROM languages ORDER BY name'),
        pgAll('SELECT id, code, name FROM subjects ORDER BY name'),
        pgAll('SELECT id, name, capacity FROM rooms ORDER BY name'),
        pgAll('SELECT id, name, start_date, end_date, is_active FROM academic_years ORDER BY is_active DESC, name DESC'),
        pgAll('SELECT id, name FROM attendance_statuses ORDER BY id'),
      ])
      return res.json({
        source: 'supabase',
        stages: db.prepare('SELECT * FROM education_stages ORDER BY min_std').all(),
        standards,
        divisions,
        mediums,
        streams,
        languages,
        subjects,
        rooms,
        academic_years,
        attendance_statuses,
        exam_types: db.prepare('SELECT * FROM exam_types ORDER BY id').all(),
        exams: db.prepare('SELECT e.*, et.name AS exam_type_name FROM exams e JOIN exam_types et ON et.id = e.exam_type_id ORDER BY e.start_date DESC').all(),
        fee_categories: db.prepare('SELECT * FROM fee_categories ORDER BY name').all(),
        grade_scales: db.prepare('SELECT * FROM grade_scales ORDER BY min_pct DESC').all(),
        settings: db.prepare('SELECT * FROM school_settings').all(),
      })
    } catch (err) {
      console.warn('[PG /erp/meta fallback]', err.message)
    }
  }
  return res.json({
    source: 'sqlite',
    stages: db.prepare('SELECT * FROM education_stages ORDER BY min_std').all(),
    standards: db.prepare('SELECT st.*, es.name AS stage_name FROM standards st JOIN education_stages es ON es.id = st.stage_id ORDER BY st.std_number').all(),
    divisions: db.prepare('SELECT d.*, st.std_number, st.label AS standard_label FROM divisions d JOIN standards st ON st.id = d.standard_id ORDER BY st.std_number, d.name').all(),
    mediums: db.prepare('SELECT * FROM mediums ORDER BY name').all(),
    streams: db.prepare('SELECT * FROM streams ORDER BY name').all(),
    languages: db.prepare('SELECT * FROM languages ORDER BY name').all(),
    subjects: db.prepare('SELECT * FROM subjects ORDER BY name').all(),
    rooms: db.prepare('SELECT * FROM rooms ORDER BY name').all(),
    academic_years: db.prepare('SELECT * FROM academic_years ORDER BY is_active DESC, name DESC').all(),
    attendance_statuses: db.prepare('SELECT * FROM attendance_statuses ORDER BY id').all(),
    exam_types: db.prepare('SELECT * FROM exam_types ORDER BY id').all(),
    exams: db.prepare('SELECT e.*, et.name AS exam_type_name FROM exams e JOIN exam_types et ON et.id = e.exam_type_id ORDER BY e.start_date DESC').all(),
    fee_categories: db.prepare('SELECT * FROM fee_categories ORDER BY name').all(),
    grade_scales: db.prepare('SELECT * FROM grade_scales ORDER BY min_pct DESC').all(),
    settings: db.prepare('SELECT * FROM school_settings').all(),
  })
})

router.get('/dashboard', async (req, res) => {
  const { role, id } = req.user
  if (role === 'Admin') {
    if (isPgConfigured()) {
      try {
        const [stuRow, tchRow, feeRow] = await Promise.all([
          pgGet("SELECT COUNT(*)::int AS c FROM students WHERE status = 'Active'"),
          pgGet("SELECT COUNT(*)::int AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher'"),
          pgGet("SELECT COALESCE(SUM(amount - concession), 0)::numeric AS t FROM fee_invoices WHERE status != 'Paid'").catch(() => ({ t: 0 })),
        ])
        const pendingApproval = db.prepare('SELECT COUNT(*) AS c FROM learning_items WHERE is_approved = 0').get().c
        return res.json({
          source: 'supabase',
          stats: [
            { label: 'Active Students', value: stuRow?.c ?? 0 },
            { label: 'Teachers', value: tchRow?.c ?? 0 },
            { label: 'Pending Fees', value: `₹${Number(feeRow?.t || 0).toLocaleString('en-IN')}` },
            { label: 'Pending Content Approvals', value: pendingApproval },
          ],
        })
      } catch (err) {
        console.warn('[PG /erp/dashboard fallback]', err.message)
      }
    }
    const students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Active'").get().c
    const teachers = db.prepare("SELECT COUNT(*) AS c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher'").get().c
    const pendingFees = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE status != 'Paid'").get().t
    const pendingApproval = db.prepare('SELECT COUNT(*) AS c FROM learning_items WHERE is_approved = 0').get().c
    return res.json({
      source: 'sqlite',
      stats: [
        { label: 'Active Students', value: students },
        { label: 'Teachers', value: teachers },
        { label: 'Pending Fees', value: `₹${Number(pendingFees).toLocaleString('en-IN')}` },
        { label: 'Pending Content Approvals', value: pendingApproval },
      ],
    })
  }

  if (role === 'Teacher') {
    const divIds = getTeacherDivisionIds(id)
    const students = divIds.length
      ? db.prepare(`SELECT COUNT(DISTINCT student_id) AS c FROM student_enrollments WHERE status = 'Active' AND division_id IN (${divIds.map(() => '?').join(',')})`).get(...divIds).c
      : 0
    const hwCount = db.prepare('SELECT COUNT(*) AS c FROM homework WHERE teacher_user_id = ?').get(id).c
    const writingCount = db.prepare('SELECT COUNT(*) AS c FROM writing_submissions').get().c
    return res.json({
      stats: [
        { label: 'Assigned Classes', value: divIds.length },
        { label: 'Assigned Students', value: students },
        { label: 'Homework Posted', value: hwCount },
        { label: 'Writing Submissions', value: writingCount },
      ],
    })
  }

  // Parent scoped to requested child
  const childId = Number(req.query.student_id) || getParentStudentIds(id)[0]
  if (!childId || !canAccessStudent(req.user, childId)) return res.json({ stats: [] })

  const attTotal = db.prepare('SELECT COUNT(*) AS c FROM attendance WHERE student_id = ?').get(childId).c
  const attPresent = db.prepare(`
    SELECT COUNT(*) AS c FROM attendance a JOIN attendance_statuses s ON s.id = a.status_id
    WHERE a.student_id = ? AND s.name IN ('Present', 'Late', 'Half-day')
  `).get(childId).c
  const pct = attTotal ? Math.round((attPresent / attTotal) * 100) : 0
  const avgRow = db.prepare('SELECT AVG((marks_obtained / max_marks) * 100) AS avg FROM exam_marks WHERE student_id = ?').get(childId)
  const pendingFees = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE student_id = ? AND status != 'Paid'").get(childId).t
  const stars = db.prepare('SELECT maths_stars FROM learning_progress WHERE student_id = ?').get(childId)?.maths_stars || 0
  return res.json({
    stats: [
      { label: 'Attendance', value: `${pct}%` },
      { label: 'Exam Average', value: avgRow?.avg ? `${Math.round(avgRow.avg)}%` : 'N/A' },
      { label: 'Pending Fees', value: `₹${Number(pendingFees).toLocaleString('en-IN')}` },
      { label: 'Academy Stars', value: `⭐ ${stars}` },
    ],
  })
})

// Students (strictly scoped)
router.get('/students', async (req, res) => {
  if (req.user.role === 'Admin') {
    if (isPgConfigured()) {
      try {
        const rows = await pgAll(`
          SELECT s.*, l.name AS preferred_language, m.name AS medium, st.std_number, st.label AS standard_label,
                 d.id AS division_id, d.name AS division_name, se.roll_no
          FROM students s
          LEFT JOIN languages l ON l.id = s.preferred_language_id
          LEFT JOIN mediums m ON m.id = s.medium_id
          LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
          LEFT JOIN divisions d ON d.id = se.division_id
          LEFT JOIN standards st ON st.id = d.standard_id
          ORDER BY st.std_number NULLS LAST, d.name NULLS LAST, s.full_name
        `)
        return res.json({ source: 'supabase', students: rows })
      } catch (err) {
        console.warn('[PG /erp/students fallback]', err.message)
      }
    }
    const rows = db
      .prepare(`
        SELECT s.*, l.name AS preferred_language, m.name AS medium, st.std_number, st.label AS standard_label,
               d.id AS division_id, d.name AS division_name, se.roll_no
        FROM students s
        JOIN languages l ON l.id = s.preferred_language_id
        JOIN mediums m ON m.id = s.medium_id
        LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        LEFT JOIN divisions d ON d.id = se.division_id
        LEFT JOIN standards st ON st.id = d.standard_id
        ORDER BY st.std_number, d.name, s.full_name
      `)
      .all()
    return res.json({ source: 'sqlite', students: rows })
  }
  if (req.user.role === 'Teacher') {
    const divIds = getTeacherDivisionIds(req.user.id)
    if (!divIds.length) return res.json({ students: [] })
    const rows = db
      .prepare(`
        SELECT DISTINCT s.*, l.name AS preferred_language, m.name AS medium, st.std_number, st.label AS standard_label,
               d.id AS division_id, d.name AS division_name, se.roll_no
        FROM students s
        JOIN languages l ON l.id = s.preferred_language_id
        JOIN mediums m ON m.id = s.medium_id
        JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        JOIN divisions d ON d.id = se.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE se.division_id IN (${divIds.map(() => '?').join(',')})
        ORDER BY st.std_number, d.name, s.full_name
      `)
      .all(...divIds)
    return res.json({ students: rows })
  }
  const childIds = getParentStudentIds(req.user.id)
  if (!childIds.length) return res.json({ students: [] })
  const rows = db
    .prepare(`
      SELECT s.*, l.name AS preferred_language, m.name AS medium, st.std_number, st.label AS standard_label,
             d.id AS division_id, d.name AS division_name, se.roll_no
      FROM students s
      JOIN languages l ON l.id = s.preferred_language_id
      JOIN mediums m ON m.id = s.medium_id
      LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
      LEFT JOIN divisions d ON d.id = se.division_id
      LEFT JOIN standards st ON st.id = d.standard_id
      WHERE s.id IN (${childIds.map(() => '?').join(',')})
    `)
    .all(...childIds)
  return res.json({ students: rows })
})

// Bulk Student Import via CSV (Admin only)
router.post('/students/import-csv', requireRole('Admin'), (req, res) => {
  const csv = String(req.body?.csv || '').trim()
  if (!csv) return res.status(400).json({ error: 'CSV content is required.' })
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return res.status(400).json({ error: 'Provide header row + at least 1 student row.' })

  const ayId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').get()?.id
  const langEn = db.prepare("SELECT id FROM languages WHERE code = 'en'").get().id
  const medEng = db.prepare("SELECT id FROM mediums WHERE name = 'English'").get().id
  const strGen = db.prepare("SELECT id FROM streams WHERE name = 'General'").get().id

  let imported = 0
  const errors = []
  for (let i = 1; i < lines.length; i++) {
    const [regNo, fullName, dob, stdStr, divName] = lines[i].split(',').map((c) => c.trim())
    if (!regNo || !fullName || !dob || !stdStr) {
      errors.push(`Row ${i + 1}: missing required fields`)
      continue
    }
    const div = db
      .prepare('SELECT d.id FROM divisions d JOIN standards s ON s.id = d.standard_id WHERE s.std_number = ? AND d.name = ?')
      .get(Number(stdStr), divName || 'A')
    if (!div) {
      errors.push(`Row ${i + 1}: division ${stdStr}-${divName || 'A'} not found`)
      continue
    }
    try {
      const r = db
        .prepare(`
          INSERT INTO students (reg_no, full_name, dob, admission_date, preferred_language_id, medium_id, stream_id)
          VALUES (?, ?, ?, date('now'), ?, ?, ?)
        `)
        .run(regNo, fullName, dob, langEn, medEng, strGen)
      db.prepare('INSERT INTO student_enrollments (student_id, academic_year_id, division_id) VALUES (?, ?, ?)').run(r.lastInsertRowid, ayId, div.id)
      imported++
    } catch {
      errors.push(`Row ${i + 1}: duplicate registration number ${regNo}`)
    }
  }
  logAudit(req.user.id, 'BULK_STUDENT_IMPORT', 'students', null, `imported=${imported}`)
  return res.json({ imported, errors })
})

// Certificates (Bonafide, Leaving Certificate, ID Card)
router.post('/certificates', requireRole('Admin'), (req, res) => {
  const studentId = Number(req.body?.student_id)
  const certType = String(req.body?.cert_type || '')
  if (!Number.isInteger(studentId) || !['Bonafide', 'Leaving Certificate', 'ID Card'].includes(certType)) {
    return res.status(400).json({ error: 'Valid student_id and cert_type are required.' })
  }
  const certNo = `CERT-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
  const r = db
    .prepare('INSERT INTO certificates (student_id, cert_type, cert_no, issued_by) VALUES (?, ?, ?, ?)')
    .run(studentId, certType, certNo, req.user.id)
  logAudit(req.user.id, 'CERTIFICATE_ISSUE', 'certificates', r.lastInsertRowid, `${certType} for student ${studentId}`)
  return res.status(201).json({ id: r.lastInsertRowid, cert_no: certNo, cert_type: certType })
})

router.get('/certificates', (req, res) => {
  const sid = Number(req.query.student_id)
  if (req.user.role === 'Parent') {
    const childIds = getParentStudentIds(req.user.id)
    if (!childIds.length) return res.json({ certificates: [] })
    const rows = db
      .prepare(`SELECT c.*, s.full_name AS student_name, s.reg_no FROM certificates c JOIN students s ON s.id = c.student_id WHERE c.student_id IN (${childIds.map(() => '?').join(',')}) ORDER BY c.issued_at DESC`)
      .all(...childIds)
    return res.json({ certificates: rows })
  }
  const rows = sid && Number.isInteger(sid)
    ? db.prepare('SELECT c.*, s.full_name AS student_name, s.reg_no FROM certificates c JOIN students s ON s.id = c.student_id WHERE c.student_id = ? ORDER BY c.issued_at DESC').all(sid)
    : db.prepare('SELECT c.*, s.full_name AS student_name, s.reg_no FROM certificates c JOIN students s ON s.id = c.student_id ORDER BY c.issued_at DESC').all()
  return res.json({ certificates: rows })
})

// Timetable
router.get('/timetable', (req, res) => {
  let divisionId = Number(req.query.division_id)
  if (req.user.role === 'Parent') {
    const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
    if (!sid || !canAccessStudent(req.user, sid)) return res.json({ timetable: [] })
    divisionId = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active'").get(sid)?.division_id
  }
  const rows = divisionId
    ? db.prepare(`
        SELECT t.*, sub.name AS subject_name, u.full_name AS teacher_name, r.name AS room_name, st.label AS standard_label, d.name AS division_name
        FROM timetables t
        JOIN subjects sub ON sub.id = t.subject_id
        JOIN users u ON u.id = t.teacher_user_id
        JOIN rooms r ON r.id = t.room_id
        JOIN divisions d ON d.id = t.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE t.division_id = ?
        ORDER BY t.id
      `).all(divisionId)
    : db.prepare(`
        SELECT t.*, sub.name AS subject_name, u.full_name AS teacher_name, r.name AS room_name, st.label AS standard_label, d.name AS division_name
        FROM timetables t
        JOIN subjects sub ON sub.id = t.subject_id
        JOIN users u ON u.id = t.teacher_user_id
        JOIN rooms r ON r.id = t.room_id
        JOIN divisions d ON d.id = t.division_id
        JOIN standards st ON st.id = d.standard_id
        ORDER BY st.std_number, d.name, t.id
      `).all()
  return res.json({ timetable: rows })
})

// Attendance (Teacher strictly scoped to assigned classes)
router.get('/attendance', (req, res) => {
  if (req.user.role === 'Parent') {
    const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
    if (!sid || !canAccessStudent(req.user, sid)) return res.json({ attendance: [] })
    const rows = db.prepare(`
      SELECT a.id, a.date, st.name AS status, s.full_name AS student_name
      FROM attendance a
      JOIN attendance_statuses st ON st.id = a.status_id
      JOIN students s ON s.id = a.student_id
      WHERE a.student_id = ?
      ORDER BY a.date DESC
    `).all(sid)
    return res.json({ attendance: rows })
  }
  if (req.user.role === 'Teacher') {
    const divIds = getTeacherDivisionIds(req.user.id)
    if (!divIds.length) return res.json({ attendance: [] })
    const rows = db.prepare(`
      SELECT a.id, a.date, st.name AS status, s.full_name AS student_name, s.id AS student_id
      FROM attendance a
      JOIN attendance_statuses st ON st.id = a.status_id
      JOIN students s ON s.id = a.student_id
      WHERE a.division_id IN (${divIds.map(() => '?').join(',')})
      ORDER BY a.date DESC, s.full_name LIMIT 100
    `).all(...divIds)
    return res.json({ attendance: rows })
  }
  const rows = db.prepare(`
    SELECT a.id, a.date, st.name AS status, s.full_name AS student_name, s.id AS student_id
    FROM attendance a JOIN attendance_statuses st ON st.id = a.status_id JOIN students s ON s.id = a.student_id
    ORDER BY a.date DESC, s.full_name LIMIT 100
  `).all()
  return res.json({ attendance: rows })
})

router.post('/attendance', requireRole('Admin', 'Teacher'), (req, res) => {
  const studentId = Number(req.body?.student_id)
  const date = String(req.body?.date || '').trim()
  const statusName = String(req.body?.status || '')
  if (!Number.isInteger(studentId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Valid student_id and date are required.' })
  }
  if (!canAccessStudent(req.user, studentId)) {
    return res.status(403).json({ error: 'Forbidden: student is not in your assigned classes.' })
  }
  const statusRow = db.prepare('SELECT id FROM attendance_statuses WHERE name = ?').get(statusName)
  if (!statusRow) return res.status(400).json({ error: 'Invalid attendance status.' })
  const enr = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active'").get(studentId)
  if (!enr) return res.status(400).json({ error: 'Active enrollment not found.' })

  db.prepare(`
    INSERT INTO attendance (student_id, division_id, date, status_id, marked_by)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(student_id, date) DO UPDATE SET status_id = excluded.status_id, marked_by = excluded.marked_by
  `).run(studentId, enr.division_id, date, statusRow.id, req.user.id)

  // Automatically notify linked parents when student is marked Absent
  if (statusName === 'Absent') {
    const stuName = db.prepare('SELECT full_name FROM students WHERE id = ?').get(studentId)?.full_name || 'Student'
    const parents = db.prepare('SELECT parent_user_id FROM parent_students WHERE student_id = ?').all(studentId)
    const send = db.prepare('INSERT INTO messages (sender_id, recipient_id, student_id, body) VALUES (?, ?, ?, ?)')
    for (const p of parents) {
      send.run(req.user.id, p.parent_user_id, studentId, `Attendance Alert: ${stuName} was marked Absent on ${date}. Please contact the class teacher if needed.`)
    }
  }

  logAudit(req.user.id, 'ATTENDANCE_MARK', 'attendance', studentId, `${date}: ${statusName}`)
  return res.status(201).json({ ok: true })
})

// Homework
router.get('/homework', (req, res) => {
  if (req.user.role === 'Parent') {
    const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
    if (!sid || !canAccessStudent(req.user, sid)) return res.json({ homework: [] })
    const divId = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active'").get(sid)?.division_id
    if (!divId) return res.json({ homework: [] })
    const rows = db.prepare(`
      SELECT h.*, sub.name AS subject_name, u.full_name AS teacher_name, sf.original_name AS file_name
      FROM homework h
      JOIN subjects sub ON sub.id = h.subject_id
      JOIN users u ON u.id = h.teacher_user_id
      LEFT JOIN secure_files sf ON sf.id = h.file_id
      WHERE h.division_id = ? ORDER BY h.due_date DESC
    `).all(divId)
    return res.json({ homework: rows })
  }
  const rows = db.prepare(`
    SELECT h.*, sub.name AS subject_name, u.full_name AS teacher_name, st.label AS standard_label, d.name AS division_name, sf.original_name AS file_name
    FROM homework h
    JOIN subjects sub ON sub.id = h.subject_id
    JOIN users u ON u.id = h.teacher_user_id
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    LEFT JOIN secure_files sf ON sf.id = h.file_id
    ORDER BY h.due_date DESC
  `).all()
  return res.json({ homework: rows })
})

router.post('/homework', requireRole('Admin', 'Teacher'), (req, res) => {
  const { division_id, subject_id, title, instructions, due_date, file_id } = req.body || {}
  if (!division_id || !subject_id || !title || !instructions || !due_date) {
    return res.status(400).json({ error: 'All homework fields are required.' })
  }
  const r = db.prepare(`
    INSERT INTO homework (division_id, subject_id, teacher_user_id, title, instructions, due_date, file_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(Number(division_id), Number(subject_id), req.user.id, String(title).trim(), String(instructions).trim(), String(due_date).trim(), file_id ? Number(file_id) : null)
  logAudit(req.user.id, 'HOMEWORK_CREATE', 'homework', r.lastInsertRowid, title)
  return res.status(201).json({ id: r.lastInsertRowid })
})

// Exams & Marks (BCNF: grade & pct derived dynamically from grade_scales!)
router.get('/marks', (req, res) => {
  let rows
  if (req.user.role === 'Parent') {
    const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
    if (!sid || !canAccessStudent(req.user, sid)) return res.json({ marks: [] })
    rows = db.prepare(`
      SELECT m.*, e.name AS exam_name, et.name AS exam_type_name, sub.name AS subject_name, s.full_name AS student_name
      FROM exam_marks m
      JOIN exams e ON e.id = m.exam_id
      JOIN exam_types et ON et.id = e.exam_type_id
      JOIN subjects sub ON sub.id = m.subject_id
      JOIN students s ON s.id = m.student_id
      WHERE m.student_id = ?
      ORDER BY e.start_date DESC, sub.name
    `).all(sid)
  } else {
    rows = db.prepare(`
      SELECT m.*, e.name AS exam_name, et.name AS exam_type_name, sub.name AS subject_name, s.full_name AS student_name
      FROM exam_marks m
      JOIN exams e ON e.id = m.exam_id
      JOIN exam_types et ON et.id = e.exam_type_id
      JOIN subjects sub ON sub.id = m.subject_id
      JOIN students s ON s.id = m.student_id
      ORDER BY e.start_date DESC, s.full_name, sub.name
    `).all()
  }
  const enriched = rows.map((r) => {
    const pct = Math.round((r.marks_obtained / r.max_marks) * 1000) / 10
    return { ...r, percentage: pct, grade: deriveGrade(pct), passed: r.marks_obtained >= r.min_pass_marks }
  })
  return res.json({ marks: enriched })
})

router.post('/marks', requireRole('Admin', 'Teacher'), (req, res) => {
  const { exam_id, student_id, subject_id, marks_obtained, max_marks, min_pass_marks } = req.body || {}
  const sid = Number(student_id)
  if (!canAccessStudent(req.user, sid)) return res.status(403).json({ error: 'Forbidden: student not assigned.' })
  const mo = Number(marks_obtained)
  const mm = Number(max_marks)
  const mp = Number(min_pass_marks ?? 18)
  if (!Number.isFinite(mo) || !Number.isFinite(mm) || mm <= 0 || mo < 0 || mo > mm) {
    return res.status(400).json({ error: 'Invalid marks.' })
  }
  db.prepare(`
    INSERT INTO exam_marks (exam_id, student_id, subject_id, marks_obtained, max_marks, min_pass_marks, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(exam_id, student_id, subject_id) DO UPDATE SET marks_obtained = excluded.marks_obtained, max_marks = excluded.max_marks, recorded_by = excluded.recorded_by
  `).run(Number(exam_id), sid, Number(subject_id), mo, mm, mp, req.user.id)
  logAudit(req.user.id, 'MARKS_RECORD', 'exam_marks', sid, `exam=${exam_id} marks=${mo}/${mm}`)
  return res.status(201).json({ ok: true })
})

// Fees & Receipts (NO raw card details or payment credentials)
router.get('/fees', (req, res) => {
  if (req.user.role === 'Admin') {
    const rows = db.prepare(`
      SELECT f.*, fc.name AS category_name, s.full_name AS student_name, s.reg_no
      FROM fee_invoices f JOIN fee_categories fc ON fc.id = f.fee_category_id JOIN students s ON s.id = f.student_id
      ORDER BY f.due_date DESC
    `).all()
    return res.json({ fees: rows })
  }
  if (req.user.role === 'Parent') {
    const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
    if (!sid || !canAccessStudent(req.user, sid)) return res.json({ fees: [] })
    const rows = db.prepare(`
      SELECT f.*, fc.name AS category_name, s.full_name AS student_name, s.reg_no
      FROM fee_invoices f JOIN fee_categories fc ON fc.id = f.fee_category_id JOIN students s ON s.id = f.student_id
      WHERE f.student_id = ? ORDER BY f.due_date DESC
    `).all(sid)
    return res.json({ fees: rows })
  }
  return res.status(403).json({ error: 'Forbidden' })
})

router.post('/fees/:id/pay', requireRole('Admin', 'Parent'), (req, res) => {
  const id = Number(req.params.id)
  const inv = db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(id)
  if (!inv) return res.status(404).json({ error: 'Invoice not found.' })
  if (!canAccessStudent(req.user, inv.student_id)) return res.status(403).json({ error: 'Forbidden' })
  const receiptNo = inv.receipt_no || `REC-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`
  db.prepare("UPDATE fee_invoices SET status = 'Paid', receipt_no = ?, paid_at = date('now') WHERE id = ?").run(receiptNo, id)
  logAudit(req.user.id, 'FEE_PAID', 'fee_invoices', id, `receipt=${receiptNo}`)
  return res.json({ ok: true, receipt_no: receiptNo })
})

// Staff & Notices & Messages & Digital School Diary
router.get('/staff', requireRole('Admin'), (_req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.email, u.full_name, u.phone, r.name AS role_name, sp.designation, sp.qualification, sp.joining_date, sp.monthly_salary
    FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE r.name IN ('Admin', 'Teacher') ORDER BY u.full_name
  `).all()
  return res.json({ staff: rows })
})

router.get('/notices', (_req, res) => {
  const rows = db.prepare('SELECT n.*, u.full_name AS author_name FROM notices n JOIN users u ON u.id = n.created_by WHERE n.is_published = 1 ORDER BY n.created_at DESC').all()
  return res.json({ notices: rows })
})

router.post('/notices', requireRole('Admin', 'Teacher'), (req, res) => {
  const title = String(req.body?.title || '').trim()
  const body = String(req.body?.body || '').trim()
  if (!title || !body) return res.status(400).json({ error: 'Title and body required.' })
  const scope = req.user.role === 'Admin' ? String(req.body?.scope || 'School') : 'Class'
  const r = db.prepare('INSERT INTO notices (title, body, scope, created_by) VALUES (?, ?, ?, ?)').run(title, body, scope, req.user.id)
  logAudit(req.user.id, 'NOTICE_PUBLISH', 'notices', r.lastInsertRowid, title)
  return res.status(201).json({ id: r.lastInsertRowid })
})

router.get('/messages', (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, s.full_name AS sender_name, rc.full_name AS recipient_name, st.full_name AS student_name
    FROM messages m
    JOIN users s ON s.id = m.sender_id
    JOIN users rc ON rc.id = m.recipient_id
    LEFT JOIN students st ON st.id = m.student_id
    WHERE m.sender_id = ? OR m.recipient_id = ?
    ORDER BY m.created_at DESC LIMIT 50
  `).all(req.user.id, req.user.id)
  return res.json({ messages: rows })
})

router.get('/messages/contacts', (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.full_name, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.id != ? ORDER BY r.name, u.full_name
  `).all(req.user.id)
  return res.json({ contacts: rows })
})

router.post('/messages', (req, res) => {
  const recipientId = Number(req.body?.recipient_id)
  const studentId = req.body?.student_id ? Number(req.body.student_id) : null
  const body = String(req.body?.body || '').trim().slice(0, 1000)
  if (!Number.isInteger(recipientId) || !body) return res.status(400).json({ error: 'Recipient and message required.' })
  const r = db.prepare('INSERT INTO messages (sender_id, recipient_id, student_id, body) VALUES (?, ?, ?, ?)').run(req.user.id, recipientId, studentId, body)
  return res.status(201).json({ id: r.lastInsertRowid })
})

// Digital School Diary (Unified daily view for selected child)
router.get('/diary', (req, res) => {
  const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0]
  if (!sid || !canAccessStudent(req.user, sid)) return res.status(403).json({ error: 'Select a valid linked student.' })
  const divId = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active'").get(sid)?.division_id
  return res.json({
    attendance: db.prepare('SELECT a.date, s.name AS status FROM attendance a JOIN attendance_statuses s ON s.id = a.status_id WHERE a.student_id = ? ORDER BY a.date DESC LIMIT 5').all(sid),
    homework: divId ? db.prepare('SELECT h.title, h.due_date, sub.name AS subject_name FROM homework h JOIN subjects sub ON sub.id = h.subject_id WHERE h.division_id = ? ORDER BY h.due_date DESC LIMIT 5').all(divId) : [],
    notices: db.prepare('SELECT title, body, created_at FROM notices WHERE is_published = 1 ORDER BY created_at DESC LIMIT 3').all(),
    events: db.prepare('SELECT title, event_type, event_date FROM school_events ORDER BY event_date ASC LIMIT 5').all(),
    remarks: db.prepare('SELECT tr.remark_date, tr.remark, u.full_name AS teacher_name FROM teacher_remarks tr JOIN users u ON u.id = tr.teacher_user_id WHERE tr.student_id = ? ORDER BY tr.remark_date DESC LIMIT 5').all(sid),
  })
})

router.get('/admissions', requireRole('Admin'), (_req, res) => {
  const rows = db.prepare(`
    SELECT a.*, st.label AS standard_label, m.name AS medium_name
    FROM admissions a JOIN standards st ON st.id = a.target_standard_id JOIN mediums m ON m.id = a.medium_id
    ORDER BY a.created_at DESC
  `).all()
  return res.json({ admissions: rows })
})

router.post('/admissions', (req, res) => {
  const { applicant_name, guardian_name, guardian_email, target_standard, medium_id, notes } = req.body || {}
  const std = db.prepare('SELECT id FROM standards WHERE std_number = ?').get(Number(target_standard || 1))
  if (!applicant_name || !guardian_name || !String(guardian_email || '').includes('@') || !std) {
    return res.status(400).json({ error: 'All admission fields are required.' })
  }
  const med = Number(medium_id) || db.prepare('SELECT id FROM mediums LIMIT 1').get().id
  const r = db.prepare('INSERT INTO admissions (applicant_name, guardian_name, guardian_email, target_standard_id, medium_id, notes) VALUES (?, ?, ?, ?, ?, ?)').run(String(applicant_name).trim(), String(guardian_name).trim(), String(guardian_email).trim().toLowerCase(), std.id, med, String(notes || '').slice(0, 500))
  return res.status(201).json({ id: r.lastInsertRowid })
})

router.patch('/admissions/:id', requireRole('Admin'), (req, res) => {
  const status = String(req.body?.status || '')
  if (!['Submitted', 'Under Review', 'Approved', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Invalid status.' })
  db.prepare('UPDATE admissions SET status = ? WHERE id = ?').run(status, Number(req.params.id))
  logAudit(req.user.id, 'ADMISSION_STATUS', 'admissions', Number(req.params.id), status)
  return res.json({ ok: true })
})

// Audit Logs (Admin only)
router.get('/audit-logs', requireRole('Admin'), (_req, res) => {
  const rows = db.prepare(`
    SELECT a.*, u.full_name AS actor_name, u.email AS actor_email
    FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.created_at DESC LIMIT 100
  `).all()
  return res.json({ logs: rows })
})

export default router
