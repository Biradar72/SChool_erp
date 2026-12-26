import { Router } from 'express'
import { db } from '../db.js'
import { logAudit, requireAuth, requireModulePermission, requireRole } from '../auth.js'

export function initTeacherAssignments() {
  const taCols = db.prepare('PRAGMA table_info(teacher_assignments)').all().map((c) => c.name)
  if (taCols.length > 0 && !taCols.includes('is_active')) {
    db.exec('ALTER TABLE teacher_assignments ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;')
  }
  if (taCols.length > 0 && !taCols.includes('assigned_by')) {
    db.exec('ALTER TABLE teacher_assignments ADD COLUMN assigned_by INTEGER;')
  }
  if (taCols.length > 0 && !taCols.includes('created_at')) {
    db.exec("ALTER TABLE teacher_assignments ADD COLUMN created_at TEXT DEFAULT '';")
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS class_teacher_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_year_id INTEGER NOT NULL,
      division_id INTEGER NOT NULL,
      teacher_user_id INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      assigned_by INTEGER,
      remarks TEXT DEFAULT '',
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT DEFAULT '',
      FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_assignment_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_type TEXT NOT NULL CHECK (assignment_type IN ('Subject Teacher', 'Class Teacher')),
      action TEXT NOT NULL CHECK (action IN ('Assigned', 'Replaced', 'Removed')),
      academic_year_id INTEGER,
      division_id INTEGER,
      subject_id INTEGER,
      teacher_user_id INTEGER,
      previous_teacher_id INTEGER,
      remarks TEXT DEFAULT '',
      performed_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (previous_teacher_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `)
}

function getActiveYearId() {
  return db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1
}

function recordHistory({ type, action, yearId, divisionId, subjectId = null, teacherId = null, prevTeacherId = null, remarks = '', byUserId }) {
  db.prepare(`
    INSERT INTO teacher_assignment_history (
      assignment_type, action, academic_year_id, division_id, subject_id,
      teacher_user_id, previous_teacher_id, remarks, performed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(type, action, yearId || null, divisionId || null, subjectId || null, teacherId || null, prevTeacherId || null, String(remarks || '').slice(0, 200), byUserId || null)
}

const router = Router()
router.use(requireAuth)

// Teacher-facing: own combined responsibilities dashboard (Subject Teacher + Class Teacher in one login)
router.get('/my-dashboard', requireRole('Teacher', 'Admin'), (req, res) => {
  const yearId = req.query.academic_year_id ? Number(req.query.academic_year_id) : getActiveYearId()
  const tid = req.user.id

  const subject_assignments = db.prepare(`
    SELECT ta.id, ta.division_id, ta.subject_id, ta.academic_year_id,
           st.std_number, st.label AS standard_label, d.name AS division_name,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name, sub.code AS subject_code,
           (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = ta.division_id AND se.status = 'Active') AS student_count
    FROM teacher_assignments ta
    JOIN divisions d ON d.id = ta.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = ta.subject_id
    WHERE ta.teacher_user_id = ? AND ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
    ORDER BY st.std_number, d.name, sub.name
  `).all(tid, yearId)

  const class_teacher_of = db.prepare(`
    SELECT cta.id, cta.division_id, cta.academic_year_id, cta.remarks, cta.assigned_at,
           st.std_number, st.label AS standard_label, d.name AS division_name,
           st.label || '-' || d.name AS class_label,
           (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = cta.division_id AND se.status = 'Active') AS student_count,
           (SELECT COUNT(*) FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id WHERE a.division_id = cta.division_id AND a.date = date('now') AND ast.name IN ('Present', 'Late', 'Half-day')) AS present_today,
           (SELECT COUNT(*) FROM attendance a WHERE a.division_id = cta.division_id AND a.date = date('now')) AS marked_today,
           (SELECT COUNT(*) FROM student_leaves sl JOIN student_enrollments se ON se.student_id = sl.student_id AND se.status = 'Active' WHERE se.division_id = cta.division_id AND sl.status = 'Pending') AS pending_leaves
    FROM class_teacher_assignments cta
    JOIN divisions d ON d.id = cta.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE cta.teacher_user_id = ? AND cta.academic_year_id = ? AND cta.is_active = 1
    ORDER BY st.std_number, d.name
  `).all(tid, yearId)

  const class_students = class_teacher_of.length > 0
    ? db.prepare(`
        SELECT s.id, s.full_name, s.reg_no, se.roll_no,
               st.label || '-' || d.name AS class_label,
               (SELECT ROUND(AVG(CAST(em.marks_obtained AS REAL) / NULLIF(em.max_marks, 0) * 100), 1) FROM exam_marks em WHERE em.student_id = s.id) AS avg_exam_pct
        FROM student_enrollments se
        JOIN students s ON s.id = se.student_id
        JOIN divisions d ON d.id = se.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE se.division_id IN (${class_teacher_of.map(() => '?').join(',')}) AND se.status = 'Active' AND s.status = 'Active'
        ORDER BY st.std_number, d.name, se.roll_no, s.full_name
      `).all(...class_teacher_of.map((c) => c.division_id))
    : []

  return res.json({
    academic_year_id: yearId,
    is_subject_teacher: subject_assignments.length > 0,
    is_class_teacher: class_teacher_of.length > 0,
    subject_assignments,
    class_teacher_of,
    class_students,
  })
})

// Admin routes for Staff Management → Teacher Assignments
router.use(requireRole('Admin'))

// Metadata for assignment dropdowns
router.get('/meta', (_req, res) => {
  const academic_years = db.prepare('SELECT id, name, is_active FROM academic_years ORDER BY start_date DESC').all()
  const teachers = db.prepare(`
    SELECT u.id, u.full_name, u.email, COALESCE(sp.employee_id, '') AS employee_id, COALESCE(sp.designation, 'Teacher') AS designation
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE r.name = 'Teacher' AND u.is_active = 1
    ORDER BY u.full_name
  `).all()
  const divisions = db.prepare(`
    SELECT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
    FROM divisions d JOIN standards st ON st.id = d.standard_id
    ORDER BY st.std_number, d.name
  `).all()
  const subjects = db.prepare('SELECT id, code, name FROM subjects ORDER BY name').all()
  return res.json({ academic_years, teachers, divisions, subjects })
})

// All Teacher Assignments (both Subject Teacher & Class Teacher)
router.get('/all', (req, res) => {
  const yearId = req.query.academic_year_id ? Number(req.query.academic_year_id) : getActiveYearId()

  const subject_assignments = db.prepare(`
    SELECT ta.id, ta.teacher_user_id, ta.academic_year_id, ta.division_id, ta.subject_id,
           COALESCE(ta.is_active, 1) AS is_active,
           u.full_name AS teacher_name, u.email AS teacher_email,
           ay.name AS academic_year,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name, sub.code AS subject_code
    FROM teacher_assignments ta
    JOIN users u ON u.id = ta.teacher_user_id
    JOIN academic_years ay ON ay.id = ta.academic_year_id
    JOIN divisions d ON d.id = ta.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = ta.subject_id
    WHERE ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
    ORDER BY u.full_name, st.std_number, d.name, sub.name
  `).all(yearId)

  const class_assignments = db.prepare(`
    SELECT cta.id, cta.teacher_user_id, cta.academic_year_id, cta.division_id,
           cta.is_active, cta.remarks, cta.assigned_at,
           u.full_name AS teacher_name, u.email AS teacher_email,
           ay.name AS academic_year,
           st.label || '-' || d.name AS class_label
    FROM class_teacher_assignments cta
    JOIN users u ON u.id = cta.teacher_user_id
    JOIN academic_years ay ON ay.id = cta.academic_year_id
    JOIN divisions d ON d.id = cta.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE cta.academic_year_id = ? AND cta.is_active = 1
    ORDER BY st.std_number, d.name
  `).all(yearId)

  return res.json({ academic_year_id: yearId, subject_assignments, class_assignments })
})

// Assign Subject Teacher (supports multiple divisions & multiple subjects per teacher)
router.post('/subject', requireModulePermission('Teachers', 'add'), (req, res) => {
  const teacherId = Number(req.body?.teacher_user_id)
  const yearId = Number(req.body?.academic_year_id) || getActiveYearId()
  const divisionId = Number(req.body?.division_id)
  const subjectId = Number(req.body?.subject_id)
  const remarks = String(req.body?.remarks || '').trim()
  if (![teacherId, yearId, divisionId, subjectId].every(Number.isInteger)) {
    return res.status(400).json({ error: 'Teacher, academic year, class/division, and subject are required.' })
  }

  const existing = db.prepare(`
    SELECT id FROM teacher_assignments
    WHERE teacher_user_id = ? AND academic_year_id = ? AND division_id = ? AND subject_id = ? AND COALESCE(is_active, 1) = 1
  `).get(teacherId, yearId, divisionId, subjectId)
  if (existing) return res.status(409).json({ error: 'This teacher is already assigned to that class & subject.' })

  const r = db.prepare(`
    INSERT INTO teacher_assignments (teacher_user_id, academic_year_id, division_id, subject_id, is_active, assigned_by, created_at)
    VALUES (?, ?, ?, ?, 1, ?, datetime('now'))
  `).run(teacherId, yearId, divisionId, subjectId, req.user.id)

  recordHistory({ type: 'Subject Teacher', action: 'Assigned', yearId, divisionId, subjectId, teacherId, remarks, byUserId: req.user.id })
  logAudit(req.user.id, 'SUBJECT_TEACHER_ASSIGN', 'teacher_assignments', r.lastInsertRowid, `teacher=${teacherId} div=${divisionId} sub=${subjectId}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

// Remove Subject Teacher Assignment (soft-deactivate to preserve history!)
router.delete('/subject/:id', requireModulePermission('Teachers', 'delete'), (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM teacher_assignments WHERE id = ?').get(id)
  if (!row) return res.status(404).json({ error: 'Assignment not found.' })
  db.prepare('UPDATE teacher_assignments SET is_active = 0 WHERE id = ?').run(id)
  recordHistory({
    type: 'Subject Teacher', action: 'Removed', yearId: row.academic_year_id,
    divisionId: row.division_id, subjectId: row.subject_id, teacherId: row.teacher_user_id, byUserId: req.user.id,
  })
  logAudit(req.user.id, 'SUBJECT_TEACHER_REMOVE', 'teacher_assignments', id, `teacher=${row.teacher_user_id}`)
  return res.json({ ok: true })
})

// Assign Class Teacher (strict rule: ONE primary class teacher per division per academic year; replaces previous & preserves history!)
router.post('/class', requireModulePermission('Teachers', 'add'), (req, res) => {
  const teacherId = Number(req.body?.teacher_user_id)
  const yearId = Number(req.body?.academic_year_id) || getActiveYearId()
  const divisionId = Number(req.body?.division_id)
  const remarks = String(req.body?.remarks || '').trim()
  if (![teacherId, yearId, divisionId].every(Number.isInteger)) {
    return res.status(400).json({ error: 'Teacher, academic year, and class/division are required.' })
  }

  const prev = db.prepare(`
    SELECT * FROM class_teacher_assignments
    WHERE academic_year_id = ? AND division_id = ? AND is_active = 1
    LIMIT 1
  `).get(yearId, divisionId)

  if (prev && prev.teacher_user_id === teacherId) {
    return res.status(409).json({ error: 'This teacher is already the primary Class Teacher for this division.' })
  }

  if (prev) {
    db.prepare("UPDATE class_teacher_assignments SET is_active = 0, ended_at = datetime('now') WHERE id = ?").run(prev.id)
  }

  const r = db.prepare(`
    INSERT INTO class_teacher_assignments (academic_year_id, division_id, teacher_user_id, is_active, assigned_by, remarks)
    VALUES (?, ?, ?, 1, ?, ?)
  `).run(yearId, divisionId, teacherId, req.user.id, remarks)

  recordHistory({
    type: 'Class Teacher',
    action: prev ? 'Replaced' : 'Assigned',
    yearId,
    divisionId,
    teacherId,
    prevTeacherId: prev?.teacher_user_id || null,
    remarks,
    byUserId: req.user.id,
  })
  logAudit(req.user.id, 'CLASS_TEACHER_ASSIGN', 'class_teacher_assignments', r.lastInsertRowid, `teacher=${teacherId} div=${divisionId} replaced=${prev?.teacher_user_id || 'none'}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid), replaced_previous: Boolean(prev) })
})

router.delete('/class/:id', requireModulePermission('Teachers', 'delete'), (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM class_teacher_assignments WHERE id = ?').get(id)
  if (!row) return res.status(404).json({ error: 'Class teacher assignment not found.' })
  db.prepare("UPDATE class_teacher_assignments SET is_active = 0, ended_at = datetime('now') WHERE id = ?").run(id)
  recordHistory({
    type: 'Class Teacher', action: 'Removed', yearId: row.academic_year_id,
    divisionId: row.division_id, teacherId: row.teacher_user_id, byUserId: req.user.id,
  })
  logAudit(req.user.id, 'CLASS_TEACHER_REMOVE', 'class_teacher_assignments', id, `teacher=${row.teacher_user_id}`)
  return res.json({ ok: true })
})

// Teacher-wise allocation & workload summary
router.get('/workload', (req, res) => {
  const yearId = req.query.academic_year_id ? Number(req.query.academic_year_id) : getActiveYearId()
  const teachers = db.prepare(`
    SELECT u.id, u.full_name, u.email
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.name = 'Teacher' AND u.is_active = 1
    ORDER BY u.full_name
  `).all().map((t) => {
    const class_teacher_of = db.prepare(`
      SELECT st.label || '-' || d.name AS class_label
      FROM class_teacher_assignments cta
      JOIN divisions d ON d.id = cta.division_id
      JOIN standards st ON st.id = d.standard_id
      WHERE cta.teacher_user_id = ? AND cta.academic_year_id = ? AND cta.is_active = 1
    `).all(t.id, yearId).map((r) => r.class_label)

    const subject_classes = db.prepare(`
      SELECT st.label || '-' || d.name AS class_label, sub.name AS subject_name
      FROM teacher_assignments ta
      JOIN divisions d ON d.id = ta.division_id
      JOIN standards st ON st.id = d.standard_id
      JOIN subjects sub ON sub.id = ta.subject_id
      WHERE ta.teacher_user_id = ? AND ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
      ORDER BY st.std_number, d.name, sub.name
    `).all(t.id, yearId)

    const weekly_periods = db.prepare(`
      SELECT COUNT(*) AS c FROM timetables
      WHERE teacher_user_id = ? AND academic_year_id = ?
    `).get(t.id, yearId).c

    const distinct_classes = new Set(subject_classes.map((s) => s.class_label)).size
    return {
      ...t,
      class_teacher_of,
      subject_classes,
      subject_assignment_count: subject_classes.length,
      distinct_classes,
      weekly_periods,
      role_badge: class_teacher_of.length > 0 && subject_classes.length > 0
        ? 'Class + Subject Teacher'
        : class_teacher_of.length > 0 ? 'Class Teacher' : 'Subject Teacher',
    }
  })

  return res.json({ academic_year_id: yearId, teachers })
})

// Class-wise Teacher Allocation (shows primary Class Teacher + all Subject Teachers per division)
router.get('/by-class', (req, res) => {
  const yearId = req.query.academic_year_id ? Number(req.query.academic_year_id) : getActiveYearId()
  const divisions = db.prepare(`
    SELECT d.id, st.label || '-' || d.name AS class_label
    FROM divisions d JOIN standards st ON st.id = d.standard_id
    ORDER BY st.std_number, d.name
  `).all().map((div) => {
    const class_teacher = db.prepare(`
      SELECT u.id, u.full_name, u.email
      FROM class_teacher_assignments cta JOIN users u ON u.id = cta.teacher_user_id
      WHERE cta.division_id = ? AND cta.academic_year_id = ? AND cta.is_active = 1
      LIMIT 1
    `).get(div.id, yearId) || null

    const subject_teachers = db.prepare(`
      SELECT u.full_name AS teacher_name, sub.name AS subject_name
      FROM teacher_assignments ta
      JOIN users u ON u.id = ta.teacher_user_id
      JOIN subjects sub ON sub.id = ta.subject_id
      WHERE ta.division_id = ? AND ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
      ORDER BY sub.name
    `).all(div.id, yearId)

    return { ...div, class_teacher, subject_teachers }
  })
  return res.json({ academic_year_id: yearId, divisions })
})

// Immutable Assignment History (all years preserved)
router.get('/history', (_req, res) => {
  const rows = db.prepare(`
    SELECT h.*, ay.name AS academic_year,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name,
           tu.full_name AS teacher_name,
           pu.full_name AS previous_teacher_name,
           bu.full_name AS performed_by_name
    FROM teacher_assignment_history h
    LEFT JOIN academic_years ay ON ay.id = h.academic_year_id
    LEFT JOIN divisions d ON d.id = h.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN subjects sub ON sub.id = h.subject_id
    LEFT JOIN users tu ON tu.id = h.teacher_user_id
    LEFT JOIN users pu ON pu.id = h.previous_teacher_id
    LEFT JOIN users bu ON bu.id = h.performed_by
    ORDER BY h.id DESC LIMIT 150
  `).all()
  return res.json({ history: rows })
})

export default router
