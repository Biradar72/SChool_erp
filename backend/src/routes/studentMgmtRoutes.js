import crypto from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { isPgConfigured, pgAll, pgGet, pgQuery } from '../pgDb.js'
import {
  canAccessStudent,
  getTeacherDivisionIds,
  hashPassword,
  logAudit,
  requireAuth,
  requireModulePermission,
  requireRole,
} from '../auth.js'
import { hashInviteToken } from '../rootAdmin.js'

export function initStudentMgmt() {
  const stuCols = db.prepare('PRAGMA table_info(students)').all().map((c) => c.name)
  const addStuCol = (name, def) => {
    if (stuCols.length > 0 && !stuCols.includes(name)) {
      db.exec(`ALTER TABLE students ADD COLUMN ${name} ${def};`)
    }
  }
  addStuCol('photo_file_id', 'INTEGER')
  addStuCol('blood_group', "TEXT DEFAULT ''")
  addStuCol('nationality', "TEXT DEFAULT 'Indian'")
  addStuCol('religion', "TEXT DEFAULT ''")
  addStuCol('caste_category', "TEXT DEFAULT ''")
  addStuCol('apaar_id', "TEXT DEFAULT ''")
  addStuCol('udise_pen', "TEXT DEFAULT ''")
  addStuCol('aadhaar_last4', "TEXT DEFAULT ''")
  addStuCol('medical_notes', "TEXT DEFAULT ''")
  addStuCol('guardian_relation', "TEXT DEFAULT 'Parent'")
  addStuCol('sibling_group_key', "TEXT DEFAULT ''")
  addStuCol('admission_no', "TEXT DEFAULT ''")
  addStuCol('created_at', "TEXT DEFAULT ''")

  db.exec(`
    CREATE TABLE IF NOT EXISTS student_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      file_id INTEGER,
      doc_type TEXT NOT NULL,
      doc_name TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0,
      verified_by INTEGER,
      verified_at TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      uploaded_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (file_id) REFERENCES secure_files(id) ON DELETE SET NULL,
      FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS student_promotions_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      action_type TEXT NOT NULL CHECK (action_type IN ('Promotion', 'Class Assign', 'Division Transfer', 'Roll Number Update')),
      from_academic_year_id INTEGER,
      to_academic_year_id INTEGER,
      from_division_id INTEGER,
      to_division_id INTEGER,
      from_roll_no INTEGER,
      to_roll_no INTEGER,
      remarks TEXT DEFAULT '',
      performed_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `)
}

function generateRegNo() {
  const year = new Date().getFullYear()
  const maxRow = db.prepare('SELECT MAX(id) AS m FROM students').get()
  const next = (maxRow?.m || 0) + 1
  return `SSA-${year}-${String(next).padStart(3, '0')}`
}

const router = Router()
router.use(requireAuth)

// Metadata for dropdowns
router.get('/meta', async (_req, res) => {
  if (isPgConfigured()) {
    try {
      const [academic_years, standards, divisions, mediums, streams, languages, parents] = await Promise.all([
        pgAll('SELECT id, name, is_active FROM academic_years ORDER BY start_date DESC'),
        pgAll('SELECT id, std_number, label FROM standards ORDER BY std_number'),
        pgAll(`
          SELECT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
          FROM divisions d JOIN standards st ON st.id = d.standard_id
          ORDER BY st.std_number, d.name
        `),
        pgAll('SELECT id, name FROM mediums ORDER BY id'),
        pgAll('SELECT id, name FROM streams ORDER BY id'),
        pgAll('SELECT id, name FROM languages ORDER BY id'),
        pgAll(`
          SELECT u.id, u.full_name, u.email, u.phone
          FROM users u JOIN roles r ON r.id = u.role_id
          WHERE r.name = 'Parent' AND u.is_active = TRUE
          ORDER BY u.full_name
        `),
      ])
      return res.json({ data_source: 'supabase', academic_years, standards, divisions, mediums, streams, languages, parents })
    } catch (err) {
      console.warn('[PG /student-mgmt/meta fallback]', err.message)
    }
  }
  const academic_years = db.prepare('SELECT id, name, is_active FROM academic_years ORDER BY start_date DESC').all()
  const standards = db.prepare('SELECT id, std_number, label FROM standards ORDER BY std_number').all()
  const divisions = db.prepare(`
    SELECT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
    FROM divisions d JOIN standards st ON st.id = d.standard_id
    ORDER BY st.std_number, d.name
  `).all()
  const mediums = db.prepare('SELECT id, name FROM mediums ORDER BY id').all()
  const streams = db.prepare('SELECT id, name FROM streams ORDER BY id').all()
  const languages = db.prepare('SELECT id, name FROM languages ORDER BY id').all()
  const parents = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name = 'Parent' AND u.is_active = 1
    ORDER BY u.full_name
  `).all()
  return res.json({ academic_years, standards, divisions, mediums, streams, languages, parents })
})

// Full 360° Student Profile (strictly scoped: Admin/Teacher OR student's own Parent ONLY!)
router.get('/students/:id/profile', (req, res) => {
  const sid = Number(req.params.id)
  if (!Number.isInteger(sid)) return res.status(400).json({ error: 'Invalid student id.' })
  if (!canAccessStudent(req.user, sid)) {
    return res.status(403).json({ error: 'Forbidden: you can only view your own linked child.' })
  }

  const student = db.prepare(`
    SELECT s.*,
           m.name AS medium_name,
           l.name AS language_name,
           str.name AS stream_name,
           se.id AS enrollment_id, se.roll_no, se.academic_year_id, se.division_id,
           ay.name AS academic_year_name,
           st.std_number, st.label AS standard_label,
           d.name AS division_name,
           st.label || '-' || d.name AS class_label
    FROM students s
    LEFT JOIN mediums m ON m.id = s.medium_id
    LEFT JOIN languages l ON l.id = s.preferred_language_id
    LEFT JOIN streams str ON str.id = s.stream_id
    LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
    LEFT JOIN academic_years ay ON ay.id = se.academic_year_id
    LEFT JOIN divisions d ON d.id = se.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    WHERE s.id = ?
  `).get(sid)
  if (!student) return res.status(404).json({ error: 'Student not found.' })

  const parents = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, ps.relationship
    FROM parent_students ps JOIN users u ON u.id = ps.parent_user_id
    WHERE ps.student_id = ?
  `).all(sid)

  const siblings = parents.length > 0
    ? db.prepare(`
        SELECT DISTINCT s.id, s.full_name, s.reg_no, st.label || '-' || d.name AS class_label
        FROM parent_students ps
        JOIN students s ON s.id = ps.student_id
        LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        LEFT JOIN divisions d ON d.id = se.division_id
        LEFT JOIN standards st ON st.id = d.standard_id
        WHERE ps.parent_user_id IN (${parents.map(() => '?').join(',')}) AND s.id != ?
      `).all(...parents.map((p) => p.id), sid)
    : []

  const academic_history = db.prepare(`
    SELECT se.id, ay.name AS academic_year, st.label || '-' || d.name AS class_label,
           se.roll_no, se.status
    FROM student_enrollments se
    JOIN academic_years ay ON ay.id = se.academic_year_id
    JOIN divisions d ON d.id = se.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE se.student_id = ?
    ORDER BY ay.start_date DESC, se.id DESC
  `).all(sid)

  const attendance_summary = db.prepare(`
    SELECT
      COUNT(*) AS total_records,
      SUM(CASE WHEN ast.name = 'Present' THEN 1 ELSE 0 END) AS present_days,
      SUM(CASE WHEN ast.name = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
      SUM(CASE WHEN ast.name = 'Late' THEN 1 ELSE 0 END) AS late_days,
      SUM(CASE WHEN ast.name = 'Half-day' THEN 1 ELSE 0 END) AS half_days,
      SUM(CASE WHEN ast.name = 'Approved Leave' THEN 1 ELSE 0 END) AS leave_days
    FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id
    WHERE a.student_id = ?
  `).get(sid)
  const effPresent = (attendance_summary.present_days || 0) + (attendance_summary.late_days || 0) + (attendance_summary.half_days || 0)
  const counted = effPresent + (attendance_summary.absent_days || 0)
  attendance_summary.attendance_pct = counted > 0 ? Math.round((effPresent / counted) * 100) : 0

  const exam_results = db.prepare(`
    SELECT e.name AS exam_name, sub.name AS subject_name, em.marks_obtained, em.max_marks, em.min_pass_marks
    FROM exam_marks em
    JOIN exams e ON e.id = em.exam_id
    JOIN subjects sub ON sub.id = em.subject_id
    WHERE em.student_id = ?
    ORDER BY em.id DESC
  `).all(sid)

  const fee_records = req.user.role === 'Teacher'
    ? []
    : db.prepare(`
        SELECT fi.id, fi.title, fc.name AS category, fi.amount, fi.concession, fi.due_date, fi.status, fi.receipt_no, fi.paid_at
        FROM fee_invoices fi
        LEFT JOIN fee_categories fc ON fc.id = fi.fee_category_id
        WHERE fi.student_id = ?
        ORDER BY fi.id DESC
      `).all(sid)

  const homework_submissions = db.prepare(`
    SELECT hs.id, h.title, h.due_date, hs.status, hs.teacher_feedback, hs.submitted_at
    FROM homework_submissions hs JOIN homework h ON h.id = hs.homework_id
    WHERE hs.student_id = ?
    ORDER BY hs.id DESC LIMIT 20
  `).all(sid)

  const documents = db.prepare(`
    SELECT sd.*, u.full_name AS verified_by_name
    FROM student_documents sd
    LEFT JOIN users u ON u.id = sd.verified_by
    WHERE sd.student_id = ?
    ORDER BY sd.id DESC
  `).all(sid)

  const certificates = db.prepare(`
    SELECT id, cert_type, cert_no, issued_at
    FROM certificates WHERE student_id = ? ORDER BY id DESC
  `).all(sid)

  const learning_progress = {
    abacus: db.prepare('SELECT COUNT(*) AS attempts, COALESCE(SUM(correct_answers), 0) AS correct, COALESCE(SUM(questions_attempted), 0) AS total FROM abacus_attempts WHERE student_id = ?').get(sid),
    vedic: db.prepare('SELECT COUNT(*) AS methods, COALESCE(SUM(correct), 0) AS correct, COALESCE(SUM(attempted), 0) AS total FROM vedic_progress WHERE student_id = ?').get(sid),
    brain_gym: db.prepare('SELECT COUNT(*) AS sessions, COALESCE(AVG(score), 0) AS avg_score FROM brain_gym_scores WHERE student_id = ?').get(sid),
    quizzes: db.prepare('SELECT COUNT(*) AS attempts, COALESCE(SUM(score), 0) AS score, COALESCE(SUM(max_score), 0) AS max_score FROM quiz_attempts WHERE student_id = ?').get(sid),
    writing: db.prepare('SELECT COUNT(*) AS submissions, COALESCE(SUM(word_count), 0) AS words FROM writing_submissions WHERE student_id = ?').get(sid),
    ai_teacher: db.prepare('SELECT COUNT(*) AS sessions FROM ai_teacher_history WHERE student_id = ?').get(sid),
  }

  const remarks = db.prepare(`
    SELECT tr.id, tr.remark_date, tr.remark, u.full_name AS teacher_name
    FROM teacher_remarks tr LEFT JOIN users u ON u.id = tr.teacher_user_id
    WHERE tr.student_id = ? ORDER BY tr.id DESC LIMIT 20
  `).all(sid)

  const promotions_log = db.prepare(`
    SELECT pl.*, fd.name AS from_div, td.name AS to_div, u.full_name AS by_name
    FROM student_promotions_log pl
    LEFT JOIN divisions fd ON fd.id = pl.from_division_id
    LEFT JOIN divisions td ON td.id = pl.to_division_id
    LEFT JOIN users u ON u.id = pl.performed_by
    WHERE pl.student_id = ?
    ORDER BY pl.id DESC LIMIT 30
  `).all(sid)

  return res.json({
    student,
    parents,
    siblings,
    academic_history,
    attendance_summary,
    exam_results,
    fee_records,
    homework_submissions,
    documents,
    certificates,
    learning_progress,
    remarks,
    promotions_log,
  })
})

router.use(requireRole('Admin', 'Teacher'))

// 1. Students Dashboard KPIs (real DB stats)
router.get('/dashboard', async (_req, res) => {
  if (isPgConfigured()) {
    try {
      const [kpiRow, by_standard, by_medium] = await Promise.all([
        pgGet(`
          SELECT
            (SELECT COUNT(*)::int FROM students) AS total_students,
            (SELECT COUNT(*)::int FROM students WHERE status = 'Active') AS active_students,
            (SELECT COUNT(*)::int FROM students WHERE status != 'Active') AS inactive_students,
            (SELECT COUNT(*)::int FROM students WHERE status = 'Transferred') AS transferred_students,
            (SELECT COUNT(*)::int FROM students WHERE status = 'Graduated') AS graduated_students,
            (SELECT COUNT(*)::int FROM students WHERE admission_date >= CURRENT_DATE - INTERVAL '30 days') AS newly_admitted,
            (SELECT COUNT(*)::int FROM students s WHERE s.status = 'Active' AND NOT EXISTS (SELECT 1 FROM student_documents sd WHERE sd.student_id = s.id)) AS incomplete_docs
        `),
        pgAll(`
          SELECT st.label AS name, COUNT(se.student_id)::int AS count
          FROM standards st
          LEFT JOIN divisions d ON d.standard_id = st.id
          LEFT JOIN student_enrollments se ON se.division_id = d.id AND se.status = 'Active'
          GROUP BY st.id, st.label, st.std_number
          ORDER BY st.std_number
        `),
        pgAll(`
          SELECT m.name, COUNT(s.id)::int AS count
          FROM mediums m
          LEFT JOIN students s ON s.medium_id = m.id AND s.status = 'Active'
          GROUP BY m.id, m.name
          ORDER BY m.id
        `),
      ])
      const pending_applications = db.prepare("SELECT COUNT(*) AS c FROM admissions WHERE status = 'Pending'").get()?.c || 0
      return res.json({
        data_source: 'supabase',
        kpis: { ...kpiRow, pending_applications },
        by_standard,
        by_medium,
      })
    } catch (err) {
      console.warn('[PG /student-mgmt/dashboard fallback]', err.message)
    }
  }
  const total_students = db.prepare('SELECT COUNT(*) AS c FROM students').get().c
  const active_students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Active'").get().c
  const inactive_students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status != 'Active'").get().c
  const pending_applications = db.prepare("SELECT COUNT(*) AS c FROM admissions WHERE status = 'Pending'").get().c
  const transferred_students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Transferred'").get().c
  const graduated_students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Graduated'").get().c
  const newly_admitted = db.prepare("SELECT COUNT(*) AS c FROM students WHERE admission_date >= date('now', '-30 days')").get().c

  const by_standard = db.prepare(`
    SELECT st.label AS name, COUNT(se.student_id) AS count
    FROM standards st
    LEFT JOIN divisions d ON d.standard_id = st.id
    LEFT JOIN student_enrollments se ON se.division_id = d.id AND se.status = 'Active'
    GROUP BY st.id ORDER BY st.std_number
  `).all()

  const by_medium = db.prepare(`
    SELECT m.name, COUNT(s.id) AS count
    FROM mediums m
    LEFT JOIN students s ON s.medium_id = m.id AND s.status = 'Active'
    GROUP BY m.id ORDER BY m.id
  `).all()

  const incomplete_docs = db.prepare(`
    SELECT COUNT(*) AS c FROM students s
    WHERE s.status = 'Active'
      AND (SELECT COUNT(*) FROM student_documents sd WHERE sd.student_id = s.id) = 0
  `).get().c

  return res.json({
    kpis: {
      total_students,
      active_students,
      inactive_students,
      newly_admitted,
      pending_applications,
      transferred_students,
      graduated_students,
      incomplete_docs,
    },
    by_standard,
    by_medium,
  })
})

// 2. All Students (with filters + strict Teacher division scoping)
router.get('/students', async (req, res) => {
  const status = String(req.query.status || '').trim()
  const standardId = req.query.standard_id ? Number(req.query.standard_id) : null
  const divisionId = req.query.division_id ? Number(req.query.division_id) : null
  const mediumId = req.query.medium_id ? Number(req.query.medium_id) : null
  const search = String(req.query.search || '').trim().toLowerCase()

  if (isPgConfigured() && req.user.role === 'Admin') {
    try {
      const pgParams = []
      let pgWhere = 'WHERE 1=1'
      if (status) { pgParams.push(status); pgWhere += ` AND s.status = $${pgParams.length}` }
      if (standardId) { pgParams.push(standardId); pgWhere += ` AND st.id = $${pgParams.length}` }
      if (divisionId) { pgParams.push(divisionId); pgWhere += ` AND d.id = $${pgParams.length}` }
      if (mediumId) { pgParams.push(mediumId); pgWhere += ` AND s.medium_id = $${pgParams.length}` }

      let rows = await pgAll(`
        SELECT s.id, s.reg_no, s.full_name, s.dob, s.gender, s.status, s.admission_date,
               s.emergency_contact, s.apaar_id, s.blood_group,
               m.name AS medium_name, l.name AS language_name, str.name AS stream_name,
               se.id AS enrollment_id, se.division_id, se.roll_no, se.academic_year_id,
               st.id AS standard_id, st.std_number, st.label AS standard_label,
               d.name AS division_name, st.label || '-' || d.name AS class_label,
               pu.full_name AS parent_name, pu.email AS parent_email, pu.phone AS parent_phone,
               (SELECT COUNT(*)::int FROM student_documents sd WHERE sd.student_id = s.id) AS doc_count
        FROM students s
        LEFT JOIN mediums m ON m.id = s.medium_id
        LEFT JOIN languages l ON l.id = s.preferred_language_id
        LEFT JOIN streams str ON str.id = s.stream_id
        LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        LEFT JOIN divisions d ON d.id = se.division_id
        LEFT JOIN standards st ON st.id = d.standard_id
        LEFT JOIN parent_students ps ON ps.student_id = s.id
        LEFT JOIN users pu ON pu.id = ps.parent_user_id
        ${pgWhere}
        ORDER BY st.std_number NULLS LAST, d.name NULLS LAST, se.roll_no NULLS LAST, s.full_name
      `, pgParams)
      // De-duplicate in case a student has multiple parents linked
      const seen = new Set()
      rows = rows.filter((r) => {
        if (seen.has(r.id)) return false
        seen.add(r.id)
        return true
      })
      if (search) {
        rows = rows.filter((r) =>
          String(r.full_name || '').toLowerCase().includes(search) ||
          String(r.reg_no || '').toLowerCase().includes(search) ||
          String(r.parent_name || '').toLowerCase().includes(search)
        )
      }
      return res.json({ data_source: 'supabase', students: rows })
    } catch (err) {
      console.warn('[PG /student-mgmt/students fallback]', err.message)
    }
  }

  const params = []
  let where = 'WHERE 1=1'
  if (req.user.role === 'Teacher') {
    const allowedDivs = getTeacherDivisionIds(req.user.id)
    if (allowedDivs.length === 0) return res.json({ students: [] })
    where += ` AND se.division_id IN (${allowedDivs.map(() => '?').join(',')})`
    params.push(...allowedDivs)
  }
  if (status) { where += ' AND s.status = ?'; params.push(status) }
  if (standardId) { where += ' AND st.id = ?'; params.push(standardId) }
  if (divisionId) { where += ' AND d.id = ?'; params.push(divisionId) }
  if (mediumId) { where += ' AND s.medium_id = ?'; params.push(mediumId) }

  let rows = db.prepare(`
    SELECT s.id, s.reg_no, s.full_name, s.dob, s.gender, s.status, s.admission_date,
           s.emergency_contact, s.apaar_id, s.blood_group,
           m.name AS medium_name, l.name AS language_name, str.name AS stream_name,
           se.id AS enrollment_id, se.division_id, se.roll_no, se.academic_year_id,
           st.id AS standard_id, st.std_number, st.label AS standard_label,
           d.name AS division_name, st.label || '-' || d.name AS class_label,
           pu.full_name AS parent_name, pu.email AS parent_email, pu.phone AS parent_phone,
           (SELECT COUNT(*) FROM student_documents sd WHERE sd.student_id = s.id) AS doc_count
    FROM students s
    LEFT JOIN mediums m ON m.id = s.medium_id
    LEFT JOIN languages l ON l.id = s.preferred_language_id
    LEFT JOIN streams str ON str.id = s.stream_id
    LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
    LEFT JOIN divisions d ON d.id = se.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN parent_students ps ON ps.student_id = s.id
    LEFT JOIN users pu ON pu.id = ps.parent_user_id
    ${where}
    GROUP BY s.id
    ORDER BY st.std_number, d.name, se.roll_no, s.full_name
  `).all(...params)

  if (search) {
    rows = rows.filter((r) =>
      r.full_name.toLowerCase().includes(search) ||
      r.reg_no.toLowerCase().includes(search) ||
      String(r.parent_name || '').toLowerCase().includes(search)
    )
  }

  return res.json({ students: rows })
})

// 3. Add New Student (multi-section + multi-child parent linking + secure invite)
router.post('/students', requireModulePermission('Students', 'add'), async (req, res) => {
  const b = req.body || {}
  const fullName = String(b.full_name || '').trim()
  const divisionId = Number(b.division_id)
  if (!fullName || !Number.isInteger(divisionId)) {
    return res.status(400).json({ error: 'Student full name and class/division are required.' })
  }

  const regNo = String(b.reg_no || '').trim() || `BTS-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`
  const mediumId = Number(b.medium_id) || 1
  const langId = Number(b.preferred_language_id) || 1
  const streamId = b.stream_id ? Number(b.stream_id) : null
  const rollNo = b.roll_no ? Number(b.roll_no) : null
  const admissionDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.admission_date || ''))
    ? String(b.admission_date)
    : new Date().toISOString().slice(0, 10)

  if (isPgConfigured()) {
    try {
      const ayRow = b.academic_year_id
        ? { id: Number(b.academic_year_id) }
        : await pgGet('SELECT id FROM academic_years WHERE is_active = TRUE ORDER BY id DESC LIMIT 1')
      const activeYearId = ayRow?.id || 1
      const insStu = await pgQuery(`
        INSERT INTO students (
          reg_no, full_name, dob, gender, address, emergency_contact, previous_school,
          admission_date, preferred_language_id, medium_id, stream_id, status,
          blood_group, apaar_id, udise_pen, aadhaar_last4
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Active',$12,$13,$14,$15)
        RETURNING id, reg_no
      `, [
        regNo, fullName, b.dob || null, String(b.gender || ''), String(b.address || ''),
        String(b.emergency_contact || ''), String(b.previous_school || ''), admissionDate,
        langId, mediumId, streamId, String(b.blood_group || ''),
        String(b.apaar_id || ''), String(b.udise_pen || ''), String(b.aadhaar_last4 || '').slice(-4),
      ])
      const createdStudentId = Number(insStu.rows[0].id)
      await pgQuery(`
        INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no, status)
        VALUES ($1, $2, $3, $4, 'Active')
      `, [createdStudentId, activeYearId, divisionId, rollNo])

      let linkedParentId = b.existing_parent_id ? Number(b.existing_parent_id) : null
      let parentInviteLink = null
      if (!linkedParentId && b.parent_email && b.parent_name) {
        const existingUser = await pgGet('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [String(b.parent_email).trim()])
        if (existingUser) {
          linkedParentId = Number(existingUser.id)
        } else {
          const parentRole = await pgGet("SELECT id FROM roles WHERE name = 'Parent'")
          const randomPw = hashPassword(crypto.randomBytes(24).toString('base64url'))
          const pr = await pgQuery(
            `INSERT INTO users (email, full_name, role_id, password_hash, phone, is_active, account_status)
             VALUES ($1, $2, $3, $4, $5, FALSE, 'Inactive') RETURNING id`,
            [String(b.parent_email).trim(), String(b.parent_name).trim(), parentRole.id, randomPw, String(b.parent_phone || '')]
          )
          linkedParentId = Number(pr.rows[0].id)
          const rawToken = crypto.randomBytes(24).toString('base64url')
          const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
          await pgQuery(
            'INSERT INTO account_invitations (user_id, token_hash, invited_by, expires_at) VALUES ($1, $2, $3, $4)',
            [linkedParentId, hashInviteToken(rawToken), null, expiresAt]
          )
          parentInviteLink = `/?invite=${encodeURIComponent(rawToken)}`
        }
      }
      if (linkedParentId) {
        await pgQuery(
          `INSERT INTO parent_students (parent_user_id, student_id, relationship)
           VALUES ($1, $2, $3) ON CONFLICT (parent_user_id, student_id) DO NOTHING`,
          [linkedParentId, createdStudentId, String(b.guardian_relation || 'Parent')]
        )
      }
      logAudit(req.user.id, 'STUDENT_CREATE_PG', 'students', createdStudentId, `${regNo} ${fullName}`)
      return res.status(201).json({
        ok: true,
        data_source: 'supabase',
        id: createdStudentId,
        reg_no: regNo,
        linked_parent_id: linkedParentId,
        parent_invite_link: parentInviteLink,
      })
    } catch (e) {
      return res.status(409).json({ error: `Could not create student in Supabase: ${e.message}` })
    }
  }

  const activeYearId = Number(b.academic_year_id) ||
    db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1

  let createdStudentId
  try {
    const r = db.prepare(`
      INSERT INTO students (
        reg_no, full_name, dob, gender, address, emergency_contact, previous_school,
        admission_date, preferred_language_id, medium_id, stream_id, status,
        photo_file_id, blood_group, nationality, religion, caste_category, apaar_id,
        udise_pen, aadhaar_last4, medical_notes, guardian_relation, admission_no, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      regNo, fullName, String(b.dob || ''), String(b.gender || ''), String(b.address || ''),
      String(b.emergency_contact || ''), String(b.previous_school || ''), admissionDate,
      langId, mediumId, streamId,
      b.photo_file_id ? Number(b.photo_file_id) : null,
      String(b.blood_group || ''), String(b.nationality || 'Indian'),
      String(b.religion || ''), String(b.caste_category || ''),
      String(b.apaar_id || ''), String(b.udise_pen || ''),
      String(b.aadhaar_last4 || '').slice(-4),
      String(b.medical_notes || ''), String(b.guardian_relation || 'Parent'),
      String(b.admission_no || regNo)
    )
    createdStudentId = Number(r.lastInsertRowid)
  } catch (e) {
    return res.status(409).json({ error: `Could not create student (duplicate Reg No?): ${e.message}` })
  }

  db.prepare(`
    INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no, status)
    VALUES (?, ?, ?, ?, 'Active')
  `).run(createdStudentId, activeYearId, divisionId, rollNo)

  // Parent account linking (existing parent OR create new parent with secure one-time invite)
  let linkedParentId = b.existing_parent_id ? Number(b.existing_parent_id) : null
  let parentInviteLink = null
  if (!linkedParentId && b.parent_email && b.parent_name) {
    const existingUser = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(String(b.parent_email).trim())
    if (existingUser) {
      linkedParentId = existingUser.id
    } else {
      const parentRoleId = db.prepare("SELECT id FROM roles WHERE name = 'Parent'").get().id
      const randomPw = hashPassword(crypto.randomBytes(24).toString('base64url'))
      const pr = db.prepare('INSERT INTO users (email, full_name, role_id, password_hash, phone, is_active) VALUES (?, ?, ?, ?, ?, 0)')
        .run(String(b.parent_email).trim(), String(b.parent_name).trim(), parentRoleId, randomPw, String(b.parent_phone || ''))
      linkedParentId = Number(pr.lastInsertRowid)
      const rawToken = crypto.randomBytes(24).toString('base64url')
      const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19)
      db.prepare('INSERT INTO account_invitations (user_id, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?)')
        .run(linkedParentId, hashInviteToken(rawToken), req.user.id, expiresAt)
      parentInviteLink = `/?invite=${encodeURIComponent(rawToken)}`
    }
  }
  if (linkedParentId) {
    db.prepare('INSERT OR IGNORE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)')
      .run(linkedParentId, createdStudentId, String(b.guardian_relation || 'Parent'))
  }

  logAudit(req.user.id, 'STUDENT_CREATE', 'students', createdStudentId, `${regNo} ${fullName}`)
  return res.status(201).json({ ok: true, id: createdStudentId, reg_no: regNo, linked_parent_id: linkedParentId, parent_invite_link: parentInviteLink })
})

// 5. Parent / Guardian Details directory (Teachers see ONLY parents of their assigned divisions)
router.get('/parents', async (req, res) => {
  if (isPgConfigured() && req.user.role === 'Admin') {
    try {
      const parentRows = await pgAll(`
        SELECT u.id, u.full_name, u.email, u.phone, u.is_active
        FROM users u JOIN roles r ON r.id = u.role_id
        WHERE r.name = 'Parent'
        ORDER BY u.full_name
      `)
      const links = await pgAll(`
        SELECT ps.parent_user_id, s.id, s.full_name, s.reg_no, ps.relationship, se.division_id,
               st.label || '-' || d.name AS class_label
        FROM parent_students ps
        JOIN students s ON s.id = ps.student_id
        LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        LEFT JOIN divisions d ON d.id = se.division_id
        LEFT JOIN standards st ON st.id = d.standard_id
        ORDER BY s.full_name
      `)
      const byParent = new Map()
      for (const l of links) {
        if (!byParent.has(l.parent_user_id)) byParent.set(l.parent_user_id, [])
        byParent.get(l.parent_user_id).push(l)
      }
      return res.json({
        data_source: 'supabase',
        parents: parentRows.map((p) => ({ ...p, children: byParent.get(p.id) || [] })),
      })
    } catch (err) {
      console.warn('[PG /student-mgmt/parents fallback]', err.message)
    }
  }
  const teacherDivs = req.user.role === 'Teacher' ? getTeacherDivisionIds(req.user.id) : null
  if (teacherDivs && teacherDivs.length === 0) return res.json({ parents: [] })

  const parents = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, u.is_active
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name = 'Parent'
    ORDER BY u.full_name
  `).all().map((p) => {
    const children = db.prepare(`
      SELECT s.id, s.full_name, s.reg_no, ps.relationship, se.division_id, st.label || '-' || d.name AS class_label
      FROM parent_students ps
      JOIN students s ON s.id = ps.student_id
      LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
      LEFT JOIN divisions d ON d.id = se.division_id
      LEFT JOIN standards st ON st.id = d.standard_id
      WHERE ps.parent_user_id = ?
      ${teacherDivs ? `AND se.division_id IN (${teacherDivs.map(() => '?').join(',')})` : ''}
    `).all(p.id, ...(teacherDivs || []))
    return { ...p, children }
  }).filter((p) => !teacherDivs || p.children.length > 0)
  return res.json({ parents })
})

router.post('/parents/link', requireModulePermission('Students', 'edit'), (req, res) => {
  const parentUserId = Number(req.body?.parent_user_id)
  const studentId = Number(req.body?.student_id)
  const relationship = String(req.body?.relationship || 'Parent').trim()
  if (!Number.isInteger(parentUserId) || !Number.isInteger(studentId)) {
    return res.status(400).json({ error: 'Valid parent and student required.' })
  }
  db.prepare('INSERT OR REPLACE INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, ?)')
    .run(parentUserId, studentId, relationship)
  logAudit(req.user.id, 'PARENT_LINK', 'parent_students', studentId, `parent=${parentUserId} rel=${relationship}`)
  return res.json({ ok: true })
})

// 6. Assign Class, Division & Roll Number (preserves log)
router.post('/assign-class', requireModulePermission('Students', 'edit'), (req, res) => {
  const studentId = Number(req.body?.student_id)
  const divisionId = Number(req.body?.division_id)
  const rollNo = req.body?.roll_no ? Number(req.body.roll_no) : null
  const remarks = String(req.body?.remarks || '').trim().slice(0, 200)
  if (!Number.isInteger(studentId) || !Number.isInteger(divisionId)) {
    return res.status(400).json({ error: 'Valid student_id and division_id required.' })
  }

  const cur = db.prepare("SELECT * FROM student_enrollments WHERE student_id = ? AND status = 'Active' LIMIT 1").get(studentId)
  const activeYearId = cur?.academic_year_id ||
    db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1

  if (cur) {
    db.prepare('UPDATE student_enrollments SET division_id = ?, roll_no = COALESCE(?, roll_no) WHERE id = ?')
      .run(divisionId, rollNo, cur.id)
  } else {
    db.prepare("INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no, status) VALUES (?, ?, ?, ?, 'Active')")
      .run(studentId, activeYearId, divisionId, rollNo)
  }

  db.prepare(`
    INSERT INTO student_promotions_log (student_id, action_type, from_academic_year_id, to_academic_year_id, from_division_id, to_division_id, from_roll_no, to_roll_no, remarks, performed_by)
    VALUES (?, 'Division Transfer', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(studentId, cur?.academic_year_id || null, activeYearId, cur?.division_id || null, divisionId, cur?.roll_no || null, rollNo || cur?.roll_no || null, remarks, req.user.id)

  logAudit(req.user.id, 'STUDENT_CLASS_ASSIGN', 'student_enrollments', studentId, `div=${divisionId} roll=${rollNo ?? '-'}`)
  return res.json({ ok: true })
})

// 7. Bulk / Individual Student Promotion (preserves previous academic-year record!)
router.post('/promote', requireModulePermission('Students', 'approve'), (req, res) => {
  const studentIds = Array.isArray(req.body?.student_ids) ? req.body.student_ids.map(Number).filter(Number.isInteger) : []
  const toYearId = Number(req.body?.to_academic_year_id)
  const toDivisionId = Number(req.body?.to_division_id)
  const remarks = String(req.body?.remarks || 'Annual promotion').trim().slice(0, 200)
  if (studentIds.length === 0 || !Number.isInteger(toYearId) || !Number.isInteger(toDivisionId)) {
    return res.status(400).json({ error: 'Select students, target academic year, and target division.' })
  }

  let promoted = 0
  for (const sid of studentIds) {
    const cur = db.prepare("SELECT * FROM student_enrollments WHERE student_id = ? AND status = 'Active' LIMIT 1").get(sid)
    if (cur) {
      db.prepare("UPDATE student_enrollments SET status = 'Completed' WHERE id = ?").run(cur.id)
    }
    db.prepare("INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no, status) VALUES (?, ?, ?, NULL, 'Active')")
      .run(sid, toYearId, toDivisionId)
    db.prepare(`
      INSERT INTO student_promotions_log (student_id, action_type, from_academic_year_id, to_academic_year_id, from_division_id, to_division_id, remarks, performed_by)
      VALUES (?, 'Promotion', ?, ?, ?, ?, ?, ?)
    `).run(sid, cur?.academic_year_id || null, toYearId, cur?.division_id || null, toDivisionId, remarks, req.user.id)
    promoted += 1
  }
  logAudit(req.user.id, 'STUDENT_BULK_PROMOTE', 'student_enrollments', null, `count=${promoted} toYear=${toYearId} toDiv=${toDivisionId}`)
  return res.json({ ok: true, promoted })
})

router.get('/promotions-log', (_req, res) => {
  const rows = db.prepare(`
    SELECT pl.*, s.full_name AS student_name, s.reg_no,
           fay.name AS from_year, tay.name AS to_year,
           fst.label || '-' || fd.name AS from_class,
           tst.label || '-' || td.name AS to_class,
           u.full_name AS performed_by_name
    FROM student_promotions_log pl
    JOIN students s ON s.id = pl.student_id
    LEFT JOIN academic_years fay ON fay.id = pl.from_academic_year_id
    LEFT JOIN academic_years tay ON tay.id = pl.to_academic_year_id
    LEFT JOIN divisions fd ON fd.id = pl.from_division_id
    LEFT JOIN standards fst ON fst.id = fd.standard_id
    LEFT JOIN divisions td ON td.id = pl.to_division_id
    LEFT JOIN standards tst ON tst.id = td.standard_id
    LEFT JOIN users u ON u.id = pl.performed_by
    ORDER BY pl.id DESC LIMIT 100
  `).all()
  return res.json({ history: rows })
})

// 8. Student Documents (linked to secure_files; Teachers scoped to assigned classes)
router.get('/documents', (req, res) => {
  const sid = req.query.student_id ? Number(req.query.student_id) : null
  const teacherDivs = req.user.role === 'Teacher' ? getTeacherDivisionIds(req.user.id) : null
  if (teacherDivs && teacherDivs.length === 0) return res.json({ documents: [] })
  const conds = []
  const params = []
  if (sid) { conds.push('sd.student_id = ?'); params.push(sid) }
  if (teacherDivs) {
    conds.push(`EXISTS (SELECT 1 FROM student_enrollments se WHERE se.student_id = sd.student_id AND se.status = 'Active' AND se.division_id IN (${teacherDivs.map(() => '?').join(',')}))`)
    params.push(...teacherDivs)
  }
  const rows = db.prepare(`
    SELECT sd.*, s.full_name AS student_name, s.reg_no,
           u.full_name AS verified_by_name
    FROM student_documents sd
    JOIN students s ON s.id = sd.student_id
    LEFT JOIN users u ON u.id = sd.verified_by
    ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''}
    ORDER BY sd.id DESC
  `).all(...params)
  return res.json({ documents: rows })
})

router.post('/documents', requireModulePermission('Students', 'add'), (req, res) => {
  const sid = Number(req.body?.student_id)
  const docType = String(req.body?.doc_type || '').trim()
  const docName = String(req.body?.doc_name || '').trim()
  const fileId = req.body?.file_id ? Number(req.body.file_id) : null
  const notes = String(req.body?.notes || '').trim().slice(0, 200)
  if (!Number.isInteger(sid) || !docType) {
    return res.status(400).json({ error: 'Student and document type are required.' })
  }
  const r = db.prepare(`
    INSERT INTO student_documents (student_id, file_id, doc_type, doc_name, notes, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(sid, fileId, docType, docName, notes, req.user.id)
  logAudit(req.user.id, 'STUDENT_DOC_UPLOAD', 'student_documents', r.lastInsertRowid, `${docType} student=${sid}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

router.patch('/documents/:id/verify', requireModulePermission('Students', 'approve'), (req, res) => {
  const id = Number(req.params.id)
  const verified = req.body?.verified ? 1 : 0
  db.prepare("UPDATE student_documents SET verified = ?, verified_by = ?, verified_at = datetime('now') WHERE id = ?")
    .run(verified, req.user.id, id)
  logAudit(req.user.id, 'STUDENT_DOC_VERIFY', 'student_documents', id, `verified=${verified}`)
  return res.json({ ok: true, verified })
})

// 10. Student Attendance & Academic Progress Summary (Teachers scoped to assigned classes)
router.get('/progress-overview', async (req, res) => {
  if (isPgConfigured() && req.user.role === 'Admin') {
    try {
      const rows = await pgAll(`
        SELECT s.id, s.full_name, s.reg_no, st.label || '-' || d.name AS class_label,
               0::int AS present_days,
               0::int AS absent_days,
               0::int AS exam_count,
               0::float8 AS avg_exam_pct,
               0::int AS abacus_sessions,
               0::int AS vedic_methods,
               0::int AS brain_gym_sessions,
               0::int AS quiz_attempts,
               0::int AS writing_count,
               0::int AS ai_sessions,
               0::int AS attendance_pct
        FROM students s
        LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
        LEFT JOIN divisions d ON d.id = se.division_id
        LEFT JOIN standards st ON st.id = d.standard_id
        WHERE s.status = 'Active'
        ORDER BY st.std_number NULLS LAST, d.name NULLS LAST, s.full_name
      `)
      return res.json({ data_source: 'supabase', students: rows })
    } catch (err) {
      console.warn('[PG /student-mgmt/progress-overview fallback]', err.message)
    }
  }
  const teacherDivs = req.user.role === 'Teacher' ? getTeacherDivisionIds(req.user.id) : null
  if (teacherDivs && teacherDivs.length === 0) return res.json({ students: [] })
  const whereDiv = teacherDivs ? `AND se.division_id IN (${teacherDivs.map(() => '?').join(',')})` : ''
  const rows = db.prepare(`
    SELECT s.id, s.full_name, s.reg_no, st.label || '-' || d.name AS class_label,
           COUNT(DISTINCT CASE WHEN ast.name IN ('Present', 'Late', 'Half-day') THEN a.id END) AS present_days,
           COUNT(DISTINCT CASE WHEN ast.name = 'Absent' THEN a.id END) AS absent_days,
           (SELECT COUNT(*) FROM exam_marks em WHERE em.student_id = s.id) AS exam_count,
           (SELECT ROUND(AVG(CAST(em.marks_obtained AS REAL) / NULLIF(em.max_marks, 0) * 100), 1) FROM exam_marks em WHERE em.student_id = s.id) AS avg_exam_pct,
           (SELECT COUNT(*) FROM abacus_attempts aa WHERE aa.student_id = s.id) AS abacus_sessions,
           (SELECT COUNT(*) FROM vedic_progress vp WHERE vp.student_id = s.id) AS vedic_methods,
           (SELECT COUNT(*) FROM brain_gym_scores bg WHERE bg.student_id = s.id) AS brain_gym_sessions,
           (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.student_id = s.id) AS quiz_attempts,
           (SELECT COUNT(*) FROM writing_submissions ws WHERE ws.student_id = s.id) AS writing_count,
           (SELECT COUNT(*) FROM ai_teacher_history ai WHERE ai.student_id = s.id) AS ai_sessions
    FROM students s
    LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
    LEFT JOIN divisions d ON d.id = se.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN attendance a ON a.student_id = s.id
    LEFT JOIN attendance_statuses ast ON ast.id = a.status_id
    WHERE s.status = 'Active' ${whereDiv}
    GROUP BY s.id
    ORDER BY st.std_number, d.name, s.full_name
  `).all(...(teacherDivs || [])).map((r) => {
    const total = (r.present_days || 0) + (r.absent_days || 0)
    return { ...r, attendance_pct: total > 0 ? Math.round((r.present_days / total) * 100) : 0 }
  })
  return res.json({ students: rows })
})

export default router
