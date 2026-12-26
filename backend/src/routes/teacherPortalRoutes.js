import { Router } from 'express'
import { db } from '../db.js'
import {
  getTeacherDivisionIds,
  hashPassword,
  logAudit,
  requireAuth,
  requireRole,
  verifyPassword,
} from '../auth.js'
import { validatePasswordPolicy } from '../rootAdmin.js'

export function initTeacherPortal() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS teacher_study_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_user_id INTEGER NOT NULL,
      division_id INTEGER,
      subject_id INTEGER,
      material_type TEXT NOT NULL DEFAULT 'Notes' CHECK (material_type IN ('Notes', 'Worksheet', 'Textbook', 'Presentation', 'Video Link', 'Revision')),
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      file_id INTEGER,
      external_url TEXT DEFAULT '',
      shared_with_class INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (file_id) REFERENCES secure_files(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS homework_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      homework_id INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      marks REAL NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS homework_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      homework_id INTEGER NOT NULL,
      division_id INTEGER,
      student_id INTEGER,
      due_date TEXT NOT NULL,
      publish_at TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Assigned' CHECK (status IN ('Assigned', 'Scheduled', 'Cancelled')),
      notified_count INTEGER NOT NULL DEFAULT 0,
      assigned_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `)

  const hwCols = db.prepare('PRAGMA table_info(homework)').all().map((c) => c.name)
  const addHwCol = (name, def) => {
    if (hwCols.length > 0 && !hwCols.includes(name)) {
      db.exec(`ALTER TABLE homework ADD COLUMN ${name} ${def};`)
    }
  }
  addHwCol('academic_year_id', 'INTEGER')
  addHwCol('chapter_id', 'INTEGER')
  addHwCol('topic_id', 'INTEGER')
  addHwCol('homework_type', "TEXT DEFAULT 'Written work'")
  addHwCol('assigned_date', "TEXT DEFAULT ''")
  addHwCol('max_marks', 'REAL DEFAULT 0')
  addHwCol('difficulty', "TEXT DEFAULT 'Medium'")
  addHwCol('allow_file_submission', 'INTEGER NOT NULL DEFAULT 1')
  addHwCol('status', "TEXT NOT NULL DEFAULT 'Published'")
}

const router = Router()
router.use(requireAuth, requireRole('Teacher', 'Admin'))

// Complete Today's Overview (filtered by date, class, subject, responsibility)
router.get('/todays-overview', (req, res) => {
  const tid = req.user.id
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
    ? String(req.query.date)
    : new Date().toISOString().slice(0, 10)
  const filterDivId = req.query.division_id ? Number(req.query.division_id) : null
  const filterSubId = req.query.subject_id ? Number(req.query.subject_id) : null
  const responsibility = String(req.query.responsibility || 'all') // all | class | subject
  const activeYearId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const dayName = dayNames[new Date(`${date}T00:00:00Z`).getUTCDay()]
  const nowTime = new Date().toTimeString().slice(0, 5)
  const todayStr = new Date().toISOString().slice(0, 10)

  const class_teacher_of = db.prepare(`
    SELECT cta.division_id, st.label || '-' || d.name AS class_label
    FROM class_teacher_assignments cta
    JOIN divisions d ON d.id = cta.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE cta.teacher_user_id = ? AND cta.academic_year_id = ? AND cta.is_active = 1
    ORDER BY st.std_number, d.name
  `).all(tid, activeYearId)

  const subject_assignments = db.prepare(`
    SELECT ta.division_id, ta.subject_id,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name
    FROM teacher_assignments ta
    JOIN divisions d ON d.id = ta.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = ta.subject_id
    WHERE ta.teacher_user_id = ? AND ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
    ORDER BY st.std_number, d.name, sub.name
  `).all(tid, activeYearId)

  const ctDivIds = class_teacher_of.map((c) => c.division_id)
  const stDivIds = subject_assignments.map((s) => s.division_id)

  let divIds = [...new Set([...ctDivIds, ...stDivIds])]
  if (responsibility === 'class') divIds = ctDivIds
  if (responsibility === 'subject') divIds = stDivIds
  if (filterDivId) divIds = divIds.filter((id) => id === filterDivId)

  // Timetable periods (including substitutions assigned to this teacher on selected date)
  const ttConds = ['t.teacher_user_id = ?', 't.day_of_week = ?']
  const ttParams = [tid, dayName]
  if (filterDivId) { ttConds.push('t.division_id = ?'); ttParams.push(filterDivId) }
  if (filterSubId) { ttConds.push('t.subject_id = ?'); ttParams.push(filterSubId) }

  const timetable = db.prepare(`
    SELECT t.id, t.division_id, t.subject_id, t.start_time, t.end_time,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name,
           COALESCE(r.name, '—') AS room_name
    FROM timetables t
    JOIN divisions d ON d.id = t.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = t.subject_id
    LEFT JOIN rooms r ON r.id = t.room_id
    WHERE ${ttConds.join(' AND ')}
    ORDER BY t.start_time
  `).all(...ttParams).map((p, idx) => ({
    ...p,
    period_no: idx + 1,
    status: date < todayStr ? 'Completed' : (date === todayStr && p.end_time <= nowTime ? 'Completed' : 'Upcoming'),
  }))

  const completedClasses = timetable.filter((p) => p.status === 'Completed').length
  const remainingClasses = timetable.length - completedClasses

  // Attendance summary & absent/late student updates
  const attPh = divIds.map(() => '?').join(',')
  const attendance_by_class = divIds.length > 0
    ? db.prepare(`
        SELECT d.id, st.label || '-' || d.name AS class_label,
               (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = d.id AND se.status = 'Active') AS total,
               (SELECT COUNT(*) FROM attendance a WHERE a.division_id = d.id AND a.date = ?) AS marked,
               (SELECT COUNT(*) FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id WHERE a.division_id = d.id AND a.date = ? AND ast.name IN ('Present', 'Late', 'Half-day')) AS present,
               (SELECT COUNT(*) FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id WHERE a.division_id = d.id AND a.date = ? AND ast.name = 'Absent') AS absent
        FROM divisions d JOIN standards st ON st.id = d.standard_id
        WHERE d.id IN (${attPh})
        ORDER BY st.std_number, d.name
      `).all(date, date, date, ...divIds)
    : []

  const totalStu = attendance_by_class.reduce((a, b) => a + b.total, 0)
  const presentStu = attendance_by_class.reduce((a, b) => a + b.present, 0)
  const markedStu = attendance_by_class.reduce((a, b) => a + b.marked, 0)

  const student_updates = divIds.length > 0
    ? db.prepare(`
        SELECT a.id, s.full_name AS student_name, st.label || '-' || d.name AS class_label,
               ast.name AS status, COALESCE(a.remarks, '') AS remarks
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        JOIN divisions d ON d.id = a.division_id
        JOIN standards st ON st.id = d.standard_id
        JOIN attendance_statuses ast ON ast.id = a.status_id
        WHERE a.division_id IN (${attPh}) AND a.date = ? AND ast.name IN ('Absent', 'Late', 'Half-day')
        ORDER BY ast.name, s.full_name
      `).all(...divIds, date)
    : []

  // Homework Overview
  const hwConds = ['h.teacher_user_id = ?']
  const hwParams = [tid]
  if (filterDivId) { hwConds.push('h.division_id = ?'); hwParams.push(filterDivId) }
  if (filterSubId) { hwConds.push('h.subject_id = ?'); hwParams.push(filterSubId) }
  const homework_list = db.prepare(`
    SELECT h.id, h.title, h.due_date,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name,
           (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id) AS submitted_count,
           (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status != 'Evaluated') AS pending_review
    FROM homework h
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = h.subject_id
    WHERE ${hwConds.join(' AND ')}
    ORDER BY h.id DESC LIMIT 6
  `).all(...hwParams)
  const hwToReview = homework_list.reduce((a, b) => a + b.pending_review, 0)

  // Parent messages & notices
  const parent_messages = db.prepare(`
    SELECT m.id, m.body, m.created_at, u.full_name AS sender_name
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.recipient_id = ? OR m.sender_id = ?
    ORDER BY m.id DESC LIMIT 5
  `).all(tid, tid)

  const announcements = db.prepare('SELECT id, title, body, created_at FROM notices ORDER BY id DESC LIMIT 5').all()
  const upcoming_events = db.prepare(`
    SELECT id, title, event_date, event_type
    FROM school_events
    WHERE COALESCE(status, 'Published') = 'Published' AND event_date >= ?
    ORDER BY event_date ASC LIMIT 5
  `).all(date)
  const upcoming_exams = db.prepare(`
    SELECT e.id, e.name, e.start_date, COALESCE(et.name, 'Exam') AS exam_type
    FROM exams e LEFT JOIN exam_types et ON et.id = e.exam_type_id
    ORDER BY e.start_date ASC LIMIT 5
  `).all()

  // Smart Learning Updates for assigned students
  const smart_learning = divIds.length > 0
    ? {
        abacus: db.prepare(`SELECT COUNT(*) AS c FROM abacus_attempts aa JOIN student_enrollments se ON se.student_id = aa.student_id AND se.status = 'Active' WHERE se.division_id IN (${attPh})`).get(...divIds).c,
        vedic: db.prepare(`SELECT COUNT(*) AS c FROM vedic_progress vp JOIN student_enrollments se ON se.student_id = vp.student_id AND se.status = 'Active' WHERE se.division_id IN (${attPh})`).get(...divIds).c,
        brain_gym: db.prepare(`SELECT COUNT(*) AS c FROM brain_gym_scores bg JOIN student_enrollments se ON se.student_id = bg.student_id AND se.status = 'Active' WHERE se.division_id IN (${attPh})`).get(...divIds).c,
        quizzes: db.prepare(`SELECT COUNT(*) AS c FROM quiz_attempts qa JOIN student_enrollments se ON se.student_id = qa.student_id AND se.status = 'Active' WHERE se.division_id IN (${attPh})`).get(...divIds).c,
        ai_teacher: db.prepare(`SELECT COUNT(*) AS c FROM ai_teacher_history ai JOIN student_enrollments se ON se.student_id = ai.student_id AND se.status = 'Active' WHERE se.division_id IN (${attPh})`).get(...divIds).c,
      }
    : { abacus: 0, vedic: 0, brain_gym: 0, quizzes: 0, ai_teacher: 0 }

  // Notifications
  const notifications = db.prepare(`
    SELECT id, notif_type, title, body, is_read, created_at
    FROM platform_notifications
    WHERE recipient_user_id = ?
    ORDER BY id DESC LIMIT 6
  `).all(tid)

  // Auto-computed Today's Tasks checklist
  const tasks = []
  for (const a of attendance_by_class) {
    if (a.total > 0 && a.marked < a.total) {
      tasks.push({ id: `att-${a.id}`, status: 'Pending', label: `Complete attendance for ${a.class_label} (${a.marked}/${a.total} marked)` })
    } else if (a.total > 0) {
      tasks.push({ id: `att-${a.id}`, status: 'Completed', label: `Attendance submitted for ${a.class_label}` })
    }
  }
  if (hwToReview > 0) {
    tasks.push({ id: 'hw-rev', status: 'Pending', label: `Review ${hwToReview} pending homework submission(s)` })
  }
  if (remainingClasses > 0) {
    tasks.push({ id: 'tt-rem', status: 'Upcoming', label: `${remainingClasses} class period(s) remaining on ${dayName}` })
  }
  if (completedClasses > 0) {
    tasks.push({ id: 'tt-done', status: 'Completed', label: `${completedClasses} class period(s) completed` })
  }

  return res.json({
    date,
    day_name: dayName,
    filters: {
      classes: [...new Map([...class_teacher_of, ...subject_assignments].map((c) => [c.division_id, { id: c.division_id, label: c.class_label }])).values()],
      subjects: [...new Map(subject_assignments.map((s) => [s.subject_id, { id: s.subject_id, label: s.subject_name }])).values()],
    },
    kpis: {
      todays_classes: timetable.length,
      completed_classes: completedClasses,
      remaining_classes: remainingClasses,
      attendance_present: presentStu,
      attendance_total: totalStu,
      attendance_unrecorded: Math.max(0, totalStu - markedStu),
      homework_to_review: hwToReview,
      parent_messages: parent_messages.length,
      unread_notifications: notifications.filter((n) => !n.is_read).length,
    },
    class_teacher_of,
    subject_assignments,
    timetable,
    attendance_by_class,
    student_updates,
    homework_list,
    upcoming_exams,
    parent_messages,
    smart_learning,
    tasks,
    upcoming_events,
    announcements,
    notifications,
  })
})

// Unified 12-Widget Teacher Dashboard (live DB data, strictly scoped to teacher's responsibilities)
router.get('/dashboard', (req, res) => {
  const tid = req.user.id
  const today = new Date().toISOString().slice(0, 10)
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const todayName = dayNames[new Date().getDay()]
  const activeYearId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1

  const subject_assignments = db.prepare(`
    SELECT ta.id, ta.division_id, ta.subject_id,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name,
           (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = ta.division_id AND se.status = 'Active') AS student_count
    FROM teacher_assignments ta
    JOIN divisions d ON d.id = ta.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = ta.subject_id
    WHERE ta.teacher_user_id = ? AND ta.academic_year_id = ? AND COALESCE(ta.is_active, 1) = 1
    ORDER BY st.std_number, d.name, sub.name
  `).all(tid, activeYearId)

  const class_teacher_of = db.prepare(`
    SELECT cta.id, cta.division_id,
           st.label || '-' || d.name AS class_label,
           (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = cta.division_id AND se.status = 'Active') AS student_count,
           (SELECT COUNT(*) FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id WHERE a.division_id = cta.division_id AND a.date = ? AND ast.name IN ('Present', 'Late', 'Half-day')) AS present_today,
           (SELECT COUNT(*) FROM attendance a WHERE a.division_id = cta.division_id AND a.date = ?) AS marked_today
    FROM class_teacher_assignments cta
    JOIN divisions d ON d.id = cta.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE cta.teacher_user_id = ? AND cta.academic_year_id = ? AND cta.is_active = 1
    ORDER BY st.std_number, d.name
  `).all(today, today, tid, activeYearId)

  const assignedDivIds = [...new Set([
    ...subject_assignments.map((s) => s.division_id),
    ...class_teacher_of.map((c) => c.division_id),
  ])]
  const distinctSubjects = [...new Set(subject_assignments.map((s) => s.subject_name))]

  const assigned_students_count = assignedDivIds.length > 0
    ? db.prepare(`
        SELECT COUNT(DISTINCT se.student_id) AS c
        FROM student_enrollments se
        JOIN students s ON s.id = se.student_id
        WHERE se.division_id IN (${assignedDivIds.map(() => '?').join(',')}) AND se.status = 'Active' AND s.status = 'Active'
      `).get(...assignedDivIds).c
    : 0

  const todays_timetable = db.prepare(`
    SELECT t.id, t.start_time, t.end_time,
           st.label || '-' || d.name AS class_label,
           sub.name AS subject_name,
           COALESCE(r.name, '—') AS room_name
    FROM timetables t
    JOIN divisions d ON d.id = t.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = t.subject_id
    LEFT JOIN rooms r ON r.id = t.room_id
    WHERE t.teacher_user_id = ? AND t.day_of_week = ?
    ORDER BY t.start_time
  `).all(tid, todayName)

  const attendance_status = assignedDivIds.length > 0
    ? db.prepare(`
        SELECT d.id, st.label || '-' || d.name AS class_label,
               (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = d.id AND se.status = 'Active') AS total,
               (SELECT COUNT(*) FROM attendance a WHERE a.division_id = d.id AND a.date = ?) AS marked,
               (SELECT COUNT(*) FROM attendance a JOIN attendance_statuses ast ON ast.id = a.status_id WHERE a.division_id = d.id AND a.date = ? AND ast.name IN ('Present', 'Late', 'Half-day')) AS present
        FROM divisions d JOIN standards st ON st.id = d.standard_id
        WHERE d.id IN (${assignedDivIds.map(() => '?').join(',')})
        ORDER BY st.std_number, d.name
      `).all(today, today, ...assignedDivIds)
    : []

  const pending_hw_reviews = db.prepare(`
    SELECT hs.id, h.title, s.full_name AS student_name, hs.submitted_at
    FROM homework_submissions hs
    JOIN homework h ON h.id = hs.homework_id
    JOIN students s ON s.id = hs.student_id
    WHERE h.teacher_user_id = ? AND hs.status != 'Evaluated'
    ORDER BY hs.id DESC LIMIT 6
  `).all(tid)

  const upcoming_exams = db.prepare(`
    SELECT e.id, e.name, e.start_date, COALESCE(et.name, 'Exam') AS exam_type
    FROM exams e LEFT JOIN exam_types et ON et.id = e.exam_type_id
    ORDER BY e.start_date ASC LIMIT 5
  `).all()

  const student_performance = assignedDivIds.length > 0
    ? db.prepare(`
        SELECT st.label || '-' || d.name AS class_label,
               ROUND(AVG(CAST(em.marks_obtained AS REAL) / NULLIF(em.max_marks, 0) * 100), 1) AS avg_pct,
               COUNT(em.id) AS marks_count
        FROM exam_marks em
        JOIN student_enrollments se ON se.student_id = em.student_id AND se.status = 'Active'
        JOIN divisions d ON d.id = se.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE se.division_id IN (${assignedDivIds.map(() => '?').join(',')})
        GROUP BY se.division_id
      `).all(...assignedDivIds)
    : []

  const parent_messages = db.prepare(`
    SELECT m.id, m.body, m.created_at, u.full_name AS sender_name
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.recipient_id = ? OR m.sender_id = ?
    ORDER BY m.id DESC LIMIT 5
  `).all(tid, tid)

  const school_announcements = db.prepare(`
    SELECT id, title, body, created_at FROM notices
    ORDER BY id DESC LIMIT 5
  `).all()

  const my_staff_attendance = db.prepare(`
    SELECT date, status, check_in_time, check_out_time
    FROM staff_attendance
    WHERE staff_user_id = ?
    ORDER BY date DESC LIMIT 1
  `).get(tid) || null

  const upcoming_events = db.prepare(`
    SELECT id, title, event_date, event_type
    FROM school_events
    WHERE COALESCE(status, 'Published') = 'Published' AND event_date >= ?
    ORDER BY event_date ASC LIMIT 5
  `).all(today)

  const notifications = db.prepare(`
    SELECT id, notif_type, title, body, is_read, created_at
    FROM platform_notifications
    WHERE recipient_user_id = ?
    ORDER BY id DESC LIMIT 6
  `).all(tid)

  const unmarkedCount = attendance_status.filter((a) => a.total > 0 && a.marked < a.total).length
  const pendingLeavesCount = assignedDivIds.length > 0
    ? db.prepare(`
        SELECT COUNT(*) AS c FROM student_leaves sl
        JOIN student_enrollments se ON se.student_id = sl.student_id AND se.status = 'Active'
        WHERE se.division_id IN (${assignedDivIds.map(() => '?').join(',')}) AND sl.status = 'Pending'
      `).get(...assignedDivIds).c
    : 0
  const pending_tasks = pending_hw_reviews.length + unmarkedCount + pendingLeavesCount

  return res.json({
    today,
    today_name: todayName,
    is_class_teacher: class_teacher_of.length > 0,
    is_subject_teacher: subject_assignments.length > 0,
    kpis: {
      assigned_classes: assignedDivIds.length,
      assigned_students: assigned_students_count,
      assigned_subjects: distinctSubjects.length,
      pending_tasks,
    },
    class_teacher_of,
    subject_assignments,
    distinct_subjects: distinctSubjects,
    todays_timetable,
    attendance_status,
    pending_hw_reviews,
    upcoming_exams,
    student_performance,
    parent_messages,
    school_announcements,
    my_staff_attendance,
    upcoming_events,
    notifications,
  })
})

// Dashboard Overview: Pending Tasks + Notifications + Summary Counts
router.get('/overview', (req, res) => {
  const tid = req.user.id
  const divIds = req.user.role === 'Teacher' ? getTeacherDivisionIds(tid) : []
  const today = new Date().toISOString().slice(0, 10)

  const unread_notifications = db.prepare(`
    SELECT COUNT(*) AS c FROM platform_notifications
    WHERE recipient_user_id = ? AND is_read = 0
  `).get(tid).c

  const pending_hw_evals = db.prepare(`
    SELECT COUNT(*) AS c
    FROM homework_submissions hs JOIN homework h ON h.id = hs.homework_id
    WHERE h.teacher_user_id = ? AND hs.status != 'Evaluated'
  `).get(tid).c

  const pending_leaves = divIds.length > 0
    ? db.prepare(`
        SELECT COUNT(*) AS c
        FROM student_leaves sl JOIN student_enrollments se ON se.student_id = sl.student_id AND se.status = 'Active'
        WHERE se.division_id IN (${divIds.map(() => '?').join(',')}) AND sl.status = 'Pending'
      `).get(...divIds).c
    : 0

  const attendance_marked_today = divIds.length > 0
    ? db.prepare(`
        SELECT COUNT(DISTINCT division_id) AS c FROM attendance
        WHERE division_id IN (${divIds.map(() => '?').join(',')}) AND date = ?
      `).get(...divIds, today).c
    : 0

  const my_pending_staff_leaves = db.prepare(`
    SELECT COUNT(*) AS c FROM staff_leaves WHERE staff_user_id = ? AND status = 'Pending'
  `).get(tid).c

  const recent_notifications = db.prepare(`
    SELECT id, notif_type, title, body, is_read, created_at
    FROM platform_notifications
    WHERE recipient_user_id = ?
    ORDER BY id DESC LIMIT 15
  `).all(tid)

  return res.json({
    today,
    counts: {
      assigned_divisions: divIds.length,
      unread_notifications,
      pending_hw_evals,
      pending_leaves,
      attendance_marked_today,
      unmarked_divisions_today: Math.max(0, divIds.length - attendance_marked_today),
      my_pending_staff_leaves,
    },
    recent_notifications,
  })
})

// Teacher's personal Staff Attendance & Check-In / Check-Out
router.get('/my-attendance', (req, res) => {
  const tid = req.user.id
  const rows = db.prepare(`
    SELECT id, date, status, check_in_time, check_out_time, break_minutes, working_minutes,
           is_late_arrival, is_early_departure, source, remarks
    FROM staff_attendance
    WHERE staff_user_id = ?
    ORDER BY date DESC LIMIT 60
  `).all(tid)
  const today = new Date().toISOString().slice(0, 10)
  const today_record = rows.find((r) => r.date === today) || null
  return res.json({ today, today_record, records: rows })
})

router.post('/my-checkin', (req, res) => {
  const tid = req.user.id
  const action = req.body?.action === 'checkout' ? 'checkout' : 'checkin'
  const today = new Date().toISOString().slice(0, 10)
  const nowTime = new Date().toTimeString().slice(0, 5)
  const existing = db.prepare('SELECT * FROM staff_attendance WHERE staff_user_id = ? AND date = ?').get(tid, today)

  if (action === 'checkin') {
    if (existing) {
      db.prepare('UPDATE staff_attendance SET check_in_time = COALESCE(NULLIF(check_in_time, \'\'), ?), source = ? WHERE id = ?')
        .run(nowTime, 'Portal', existing.id)
    } else {
      const isLate = nowTime > '09:15' ? 1 : 0
      db.prepare(`
        INSERT INTO staff_attendance (staff_user_id, date, status, check_in_time, is_late_arrival, source, marked_by, remarks)
        VALUES (?, ?, ?, ?, ?, 'Portal', ?, 'Self check-in')
      `).run(tid, today, isLate ? 'Late' : 'Present', nowTime, isLate, tid)
    }
    logAudit(tid, 'TEACHER_SELF_CHECKIN', 'staff_attendance', null, `${today} ${nowTime}`)
    return res.json({ ok: true, action, time: nowTime })
  }

  if (!existing) {
    return res.status(400).json({ error: 'Please check in first before checking out.' })
  }
  const [ih, im] = String(existing.check_in_time || nowTime).split(':').map(Number)
  const [oh, om] = nowTime.split(':').map(Number)
  const workMins = Math.max(0, (oh * 60 + om) - (ih * 60 + im) - Number(existing.break_minutes || 0))
  db.prepare('UPDATE staff_attendance SET check_out_time = ?, working_minutes = ? WHERE id = ?')
    .run(nowTime, workMins, existing.id)
  logAudit(tid, 'TEACHER_SELF_CHECKOUT', 'staff_attendance', existing.id, `${today} ${nowTime} mins=${workMins}`)
  return res.json({ ok: true, action, time: nowTime, working_minutes: workMins })
})

// Teacher's personal Staff Leaves
router.get('/my-leaves', (req, res) => {
  const rows = db.prepare(`
    SELECT id, leave_date, reason, status
    FROM staff_leaves
    WHERE staff_user_id = ?
    ORDER BY id DESC
  `).all(req.user.id)
  return res.json({ leaves: rows })
})

router.post('/my-leaves', (req, res) => {
  const leaveDate = String(req.body?.leave_date || '').trim()
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(leaveDate) || !reason) {
    return res.status(400).json({ error: 'Valid date and reason are required.' })
  }
  const r = db.prepare('INSERT INTO staff_leaves (staff_user_id, leave_date, reason, status) VALUES (?, ?, ?, ?)')
    .run(req.user.id, leaveDate, reason, 'Pending')
  logAudit(req.user.id, 'TEACHER_LEAVE_APPLY', 'staff_leaves', r.lastInsertRowid, `${leaveDate}: ${reason}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

// Chapters & Syllabus Progress
router.get('/syllabus', (req, res) => {
  const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null
  const chapters = db.prepare(`
    SELECT c.id, c.title, c.subject_id, sub.name AS subject_name,
           c.standard_id, st.label AS standard_label,
           CASE WHEN COALESCE(sp.is_completed, 0) = 1 THEN 'Completed' ELSE 'Not Started' END AS status,
           COALESCE(sp.completed_at, '') AS updated_at
    FROM chapters c
    LEFT JOIN subjects sub ON sub.id = c.subject_id
    LEFT JOIN standards st ON st.id = c.standard_id
    LEFT JOIN syllabus_progress sp ON sp.chapter_id = c.id
    ${subjectId ? 'WHERE c.subject_id = ?' : ''}
    ORDER BY st.std_number, sub.name, c.id
    LIMIT 100
  `).all(...(subjectId ? [subjectId] : []))
  return res.json({ chapters })
})

router.post('/syllabus/toggle', (req, res) => {
  const chapterId = Number(req.body?.chapter_id)
  const isCompleted = req.body?.status === 'Completed' ? 1 : 0
  if (!Number.isInteger(chapterId)) return res.status(400).json({ error: 'Invalid chapter_id.' })
  const activeYearId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1
  const existing = db.prepare('SELECT id FROM syllabus_progress WHERE chapter_id = ? LIMIT 1').get(chapterId)
  if (existing) {
    db.prepare("UPDATE syllabus_progress SET is_completed = ?, completed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, updated_by = ? WHERE id = ?")
      .run(isCompleted, isCompleted, req.user.id, existing.id)
  } else {
    db.prepare("INSERT INTO syllabus_progress (chapter_id, academic_year_id, is_completed, completed_at, updated_by) VALUES (?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, ?)")
      .run(chapterId, activeYearId, isCompleted, isCompleted, req.user.id)
  }
  const status = isCompleted ? 'Completed' : 'Not Started'
  logAudit(req.user.id, 'SYLLABUS_STATUS_UPDATE', 'syllabus_progress', chapterId, status)
  return res.json({ ok: true, chapter_id: chapterId, status })
})

// Study Materials (Upload, List, Share with assigned classes)
router.get('/materials', (req, res) => {
  const type = String(req.query.material_type || '').trim()
  const conds = ['m.teacher_user_id = ?']
  const params = [req.user.id]
  if (type) { conds.push('m.material_type = ?'); params.push(type) }

  const rows = db.prepare(`
    SELECT m.*, sub.name AS subject_name, st.label || '-' || d.name AS class_label,
           sf.original_name AS file_name
    FROM teacher_study_materials m
    LEFT JOIN subjects sub ON sub.id = m.subject_id
    LEFT JOIN divisions d ON d.id = m.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN secure_files sf ON sf.id = m.file_id
    WHERE ${conds.join(' AND ')}
    ORDER BY m.id DESC
  `).all(...params)
  return res.json({ materials: rows })
})

router.post('/materials', (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 160)
  const materialType = String(req.body?.material_type || 'Notes').trim()
  const allowed = ['Notes', 'Worksheet', 'Textbook', 'Presentation', 'Video Link', 'Revision']
  if (!title || !allowed.includes(materialType)) {
    return res.status(400).json({ error: 'Valid title and material type are required.' })
  }
  const r = db.prepare(`
    INSERT INTO teacher_study_materials (teacher_user_id, division_id, subject_id, material_type, title, description, file_id, external_url, shared_with_class)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    req.body?.division_id ? Number(req.body.division_id) : null,
    req.body?.subject_id ? Number(req.body.subject_id) : null,
    materialType,
    title,
    String(req.body?.description || '').trim().slice(0, 400),
    req.body?.file_id ? Number(req.body.file_id) : null,
    String(req.body?.external_url || '').trim().slice(0, 300),
    req.body?.shared_with_class === false ? 0 : 1
  )
  logAudit(req.user.id, 'STUDY_MATERIAL_UPLOAD', 'teacher_study_materials', r.lastInsertRowid, `${materialType}: ${title}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

// Teacher Profile & Documents
router.get('/my-profile', (req, res) => {
  const tid = req.user.id
  const user = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, u.created_at, u.department, u.designation, u.employee_id, u.two_factor_enabled,
           sp.qualification, sp.joining_date, sp.staff_category
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE u.id = ?
  `).get(tid)

  const documents = db.prepare(`
    SELECT id, cert_type, cert_no, issued_date, notes
    FROM staff_certificates
    WHERE staff_user_id = ?
    ORDER BY id DESC
  `).all(tid)

  const sessions = db.prepare(`
    SELECT id, device_label, ip_address, created_at, last_seen_at, revoked_at
    FROM user_sessions
    WHERE user_id = ?
    ORDER BY id DESC LIMIT 20
  `).all(tid)

  return res.json({ user, documents, sessions })
})

// Rich Create Homework metadata (academic years, assigned classes/subjects, chapters, topics)
router.get('/homework/meta', (req, res) => {
  const academic_years = db.prepare('SELECT id, name, is_active FROM academic_years ORDER BY start_date DESC').all()
  const activeYearId = academic_years.find((y) => y.is_active)?.id || academic_years[0]?.id || 1

  const divisions = req.user.role === 'Teacher'
    ? db.prepare(`
        SELECT DISTINCT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
        FROM teacher_assignments ta
        JOIN divisions d ON d.id = ta.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE ta.teacher_user_id = ? AND COALESCE(ta.is_active, 1) = 1
        UNION
        SELECT DISTINCT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
        FROM class_teacher_assignments cta
        JOIN divisions d ON d.id = cta.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE cta.teacher_user_id = ? AND cta.is_active = 1
        ORDER BY st.std_number, d.name
      `).all(req.user.id, req.user.id)
    : db.prepare(`
        SELECT d.id, d.standard_id, d.name, st.std_number, st.label || '-' || d.name AS class_label
        FROM divisions d JOIN standards st ON st.id = d.standard_id
        ORDER BY st.std_number, d.name
      `).all()

  const subjects = db.prepare('SELECT id, code, name FROM subjects ORDER BY name').all()
  const chapters = db.prepare('SELECT id, standard_id, subject_id, title FROM chapters ORDER BY id').all()
  const topics = db.prepare('SELECT id, chapter_id, title FROM topics ORDER BY id').all()

  return res.json({ active_year_id: activeYearId, academic_years, divisions, subjects, chapters, topics })
})

// List teacher's created homework (Draft + Published + Scheduled + Cancelled) with inline questions & submission stats
router.get('/homework', (req, res) => {
  const rows = db.prepare(`
    SELECT h.*, st.label || '-' || d.name AS class_label, sub.name AS subject_name,
           c.title AS chapter_title, t.title AS topic_title,
           sf.original_name AS file_name,
           ay.name AS academic_year,
           (SELECT COUNT(*) FROM student_enrollments se WHERE se.division_id = h.division_id AND se.status = 'Active') AS enrolled_count,
           (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id) AS submitted_count,
           (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.status = 'Evaluated') AS evaluated_count
    FROM homework h
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = h.subject_id
    LEFT JOIN chapters c ON c.id = h.chapter_id
    LEFT JOIN topics t ON t.id = h.topic_id
    LEFT JOIN secure_files sf ON sf.id = h.file_id
    LEFT JOIN academic_years ay ON ay.id = h.academic_year_id
    WHERE h.teacher_user_id = ?
    ORDER BY h.id DESC
  `).all(req.user.id).map((h) => ({
    ...h,
    questions: db.prepare('SELECT id, question_text, marks, sort_order FROM homework_questions WHERE homework_id = ? ORDER BY sort_order, id').all(h.id),
  }))
  return res.json({ homework: rows })
})

// Edit existing homework
router.put('/homework/:id', (req, res) => {
  const id = Number(req.params.id)
  const hw = db.prepare('SELECT id, teacher_user_id FROM homework WHERE id = ?').get(id)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })
  if (req.user.role === 'Teacher' && hw.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: you can only edit your own homework.' })
  }
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 180)
  const dueDate = String(b.due_date || '').trim()
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'Title and valid due date are required.' })
  }
  db.prepare(`
    UPDATE homework
    SET title = ?, instructions = ?, due_date = ?, max_marks = ?, difficulty = ?, homework_type = ?, status = ?
    WHERE id = ?
  `).run(
    title,
    String(b.instructions || '').trim(),
    dueDate,
    Number(b.max_marks || 0),
    ['Easy', 'Medium', 'Hard'].includes(b.difficulty) ? b.difficulty : 'Medium',
    String(b.homework_type || 'Written work'),
    ['Draft', 'Published', 'Scheduled', 'Cancelled'].includes(b.status) ? b.status : 'Published',
    id
  )
  logAudit(req.user.id, 'HOMEWORK_EDIT', 'homework', id, title)
  return res.json({ ok: true, id })
})

// Create Homework (Draft or Publish) with inline questions & full metadata
router.post('/homework', (req, res) => {
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 180)
  const divisionId = Number(b.division_id)
  const subjectId = Number(b.subject_id)
  const dueDate = String(b.due_date || '').trim()
  const status = b.status === 'Draft' ? 'Draft' : 'Published'
  const difficulty = ['Easy', 'Medium', 'Hard'].includes(b.difficulty) ? b.difficulty : 'Medium'
  const allowedTypes = [
    'Written work', 'Textbook questions', 'Maths problems', 'Reading activity',
    'Project work', 'Worksheet', 'Practical activity', 'Drawing activity', 'Research assignment',
  ]
  const homeworkType = allowedTypes.includes(b.homework_type) ? b.homework_type : 'Written work'

  if (!title || !Number.isInteger(divisionId) || !Number.isInteger(subjectId) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'Title, class/division, subject, and valid submission deadline are required.' })
  }

  const r = db.prepare(`
    INSERT INTO homework (
      division_id, subject_id, teacher_user_id, title, instructions, due_date, file_id,
      academic_year_id, chapter_id, topic_id, homework_type, assigned_date, max_marks,
      difficulty, allow_file_submission, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    divisionId, subjectId, req.user.id, title,
    String(b.instructions || '').trim(), dueDate,
    b.file_id ? Number(b.file_id) : null,
    b.academic_year_id ? Number(b.academic_year_id) : null,
    b.chapter_id ? Number(b.chapter_id) : null,
    b.topic_id ? Number(b.topic_id) : null,
    homeworkType,
    /^\d{4}-\d{2}-\d{2}$/.test(String(b.assigned_date || '')) ? String(b.assigned_date) : new Date().toISOString().slice(0, 10),
    Number(b.max_marks || 0),
    difficulty,
    b.allow_file_submission === false ? 0 : 1,
    status
  )
  const hwId = Number(r.lastInsertRowid)

  const questions = Array.isArray(b.questions) ? b.questions : []
  const insQ = db.prepare('INSERT INTO homework_questions (homework_id, question_text, marks, sort_order) VALUES (?, ?, ?, ?)')
  let qCount = 0
  for (let i = 0; i < questions.length; i += 1) {
    const qt = String(questions[i]?.question_text || '').trim()
    if (!qt) continue
    insQ.run(hwId, qt.slice(0, 600), Number(questions[i]?.marks || 0), i + 1)
    qCount += 1
  }

  logAudit(req.user.id, status === 'Draft' ? 'HOMEWORK_DRAFT_SAVE' : 'HOMEWORK_PUBLISH', 'homework', hwId, `${title} (${homeworkType}, ${qCount} questions)`)
  return res.status(201).json({ ok: true, id: hwId, status, questions_saved: qCount })
})

router.patch('/homework/:id/publish', (req, res) => {
  const id = Number(req.params.id)
  const hw = db.prepare('SELECT id, teacher_user_id FROM homework WHERE id = ?').get(id)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })
  if (req.user.role === 'Teacher' && hw.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: you can only publish your own homework.' })
  }
  db.prepare("UPDATE homework SET status = 'Published' WHERE id = ?").run(id)
  logAudit(req.user.id, 'HOMEWORK_PUBLISH', 'homework', id, 'Draft published')
  return res.json({ ok: true, id, status: 'Published' })
})

// Duplicate existing homework as Draft
router.post('/homework/:id/duplicate', (req, res) => {
  const id = Number(req.params.id)
  const hw = db.prepare('SELECT * FROM homework WHERE id = ?').get(id)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })
  const r = db.prepare(`
    INSERT INTO homework (
      division_id, subject_id, teacher_user_id, title, instructions, due_date, file_id,
      academic_year_id, chapter_id, topic_id, homework_type, assigned_date, max_marks,
      difficulty, allow_file_submission, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft')
  `).run(
    hw.division_id, hw.subject_id, req.user.id, `${hw.title} (Copy)`, hw.instructions, hw.due_date, hw.file_id,
    hw.academic_year_id, hw.chapter_id, hw.topic_id, hw.homework_type || 'Written work',
    new Date().toISOString().slice(0, 10), hw.max_marks || 0, hw.difficulty || 'Medium', hw.allow_file_submission ?? 1
  )
  const newId = Number(r.lastInsertRowid)
  const qs = db.prepare('SELECT question_text, marks, sort_order FROM homework_questions WHERE homework_id = ?').all(id)
  const insQ = db.prepare('INSERT INTO homework_questions (homework_id, question_text, marks, sort_order) VALUES (?, ?, ?, ?)')
  for (const q of qs) insQ.run(newId, q.question_text, q.marks, q.sort_order)
  logAudit(req.user.id, 'HOMEWORK_DUPLICATE', 'homework', newId, `from=${id}`)
  return res.status(201).json({ ok: true, id: newId })
})

// Cancel homework
router.patch('/homework/:id/cancel', (req, res) => {
  const id = Number(req.params.id)
  const hw = db.prepare('SELECT id, teacher_user_id FROM homework WHERE id = ?').get(id)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })
  if (req.user.role === 'Teacher' && hw.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  db.prepare("UPDATE homework SET status = 'Cancelled' WHERE id = ?").run(id)
  logAudit(req.user.id, 'HOMEWORK_CANCEL', 'homework', id, 'Cancelled')
  return res.json({ ok: true, id, status: 'Cancelled' })
})

// Distribute / Assign Homework (class, multiple divisions, or selected students) with Teacher scope check
router.get('/homework-assignments', (req, res) => {
  const rows = db.prepare(`
    SELECT ha.*, h.title AS homework_title, sub.name AS subject_name,
           st.label || '-' || d.name AS class_label,
           s.full_name AS student_name
    FROM homework_assignments ha
    JOIN homework h ON h.id = ha.homework_id
    JOIN subjects sub ON sub.id = h.subject_id
    LEFT JOIN divisions d ON d.id = ha.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN students s ON s.id = ha.student_id
    WHERE ha.assigned_by = ? OR h.teacher_user_id = ?
    ORDER BY ha.id DESC LIMIT 100
  `).all(req.user.id, req.user.id)
  return res.json({ assignments: rows })
})

router.post('/homework/:id/assign', (req, res) => {
  const hwId = Number(req.params.id)
  const hw = db.prepare('SELECT * FROM homework WHERE id = ?').get(hwId)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })

  const divisionIds = Array.isArray(req.body?.division_ids) ? req.body.division_ids.map(Number).filter(Number.isInteger) : []
  const studentIds = Array.isArray(req.body?.student_ids) ? req.body.student_ids.map(Number).filter(Number.isInteger) : []
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.due_date || '')) ? String(req.body.due_date) : hw.due_date
  const publishAt = String(req.body?.publish_at || '').trim()
  const notifyParents = req.body?.notify_parents !== false
  const isScheduled = publishAt && publishAt > new Date().toISOString().slice(0, 10)
  const status = isScheduled ? 'Scheduled' : 'Assigned'

  if (divisionIds.length === 0 && studentIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one class/division or student.' })
  }

  // Enforce Subject/Class Teacher allocation scope for Teachers
  if (req.user.role === 'Teacher') {
    const allowedDivs = new Set(getTeacherDivisionIds(req.user.id))
    const ctDivs = db.prepare('SELECT division_id FROM class_teacher_assignments WHERE teacher_user_id = ? AND is_active = 1').all(req.user.id)
    for (const c of ctDivs) allowedDivs.add(c.division_id)
    for (const did of divisionIds) {
      if (!allowedDivs.has(did)) {
        return res.status(403).json({ error: 'Forbidden: you can only assign homework to your allocated classes.' })
      }
    }
  }

  const ins = db.prepare(`
    INSERT INTO homework_assignments (homework_id, division_id, student_id, due_date, publish_at, status, notified_count, assigned_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const targetStudentIds = new Set(studentIds)
  for (const did of divisionIds) {
    const enrolled = db.prepare("SELECT student_id FROM student_enrollments WHERE division_id = ? AND status = 'Active'").all(did)
    for (const e of enrolled) targetStudentIds.add(e.student_id)
  }

  let totalNotified = 0
  if (notifyParents && !isScheduled && targetStudentIds.size > 0) {
    const ph = [...targetStudentIds].map(() => '?').join(',')
    const parents = db.prepare(`SELECT DISTINCT parent_user_id FROM parent_students WHERE student_id IN (${ph})`).all(...targetStudentIds)
    for (const p of parents) {
      try {
        db.prepare(`
          INSERT INTO platform_notifications (event_id, recipient_user_id, notif_type, title, body, channel_in_app, channel_email, channel_sms, channel_push)
          VALUES (NULL, ?, 'HOMEWORK_ASSIGNED', ?, ?, 'delivered', 'not_configured', 'not_configured', 'not_configured')
        `).run(p.parent_user_id, `Homework Assigned: ${hw.title}`, `Due ${dueDate}`)
        totalNotified += 1
      } catch {}
    }
  }

  let created = 0
  for (const did of divisionIds) {
    ins.run(hwId, did, null, dueDate, publishAt, status, totalNotified, req.user.id)
    created += 1
  }
  for (const sid of studentIds) {
    ins.run(hwId, null, sid, dueDate, publishAt, status, totalNotified, req.user.id)
    created += 1
  }

  logAudit(req.user.id, 'HOMEWORK_ASSIGN', 'homework_assignments', hwId, `targets=${created} notified=${totalNotified} status=${status}`)
  return res.status(201).json({ ok: true, created, recipients: targetStudentIds.size, notified: totalNotified, status })
})

router.patch('/homework-assignments/:id/cancel', (req, res) => {
  const id = Number(req.params.id)
  db.prepare("UPDATE homework_assignments SET status = 'Cancelled' WHERE id = ?").run(id)
  logAudit(req.user.id, 'HOMEWORK_ASSIGN_CANCEL', 'homework_assignments', id, 'Cancelled')
  return res.json({ ok: true, id, status: 'Cancelled' })
})

// Assign / notify parents for a homework assignment
router.post('/homework/:id/notify', (req, res) => {
  const id = Number(req.params.id)
  const hw = db.prepare(`
    SELECT h.*, st.label || '-' || d.name AS class_label, sub.name AS subject_name
    FROM homework h
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = h.subject_id
    WHERE h.id = ?
  `).get(id)
  if (!hw) return res.status(404).json({ error: 'Homework not found.' })
  const parents = db.prepare(`
    SELECT DISTINCT ps.parent_user_id
    FROM student_enrollments se
    JOIN parent_students ps ON ps.student_id = se.student_id
    WHERE se.division_id = ? AND se.status = 'Active'
  `).all(hw.division_id)
  let notified = 0
  for (const p of parents) {
    try {
      db.prepare(`
        INSERT INTO platform_notifications (event_id, recipient_user_id, notif_type, title, body, channel_in_app, channel_email, channel_sms, channel_push)
        VALUES (NULL, ?, 'HOMEWORK_ASSIGNED', ?, ?, 'delivered', 'not_configured', 'not_configured', 'not_configured')
      `).run(p.parent_user_id, `New Homework: ${hw.title}`, `${hw.class_label} · ${hw.subject_name} — Due ${hw.due_date}`)
      notified += 1
    } catch {}
  }
  logAudit(req.user.id, 'HOMEWORK_NOTIFY', 'homework', id, `notified=${notified}`)
  return res.json({ ok: true, notified })
})

// Pending Submissions Tracker
router.get('/homework/pending', (req, res) => {
  const hwRows = db.prepare(`
    SELECT h.id AS homework_id, h.title, h.due_date, h.division_id,
           st.label || '-' || d.name AS class_label, sub.name AS subject_name
    FROM homework h
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN subjects sub ON sub.id = h.subject_id
    WHERE h.teacher_user_id = ? AND COALESCE(h.status, 'Published') = 'Published'
    ORDER BY h.due_date ASC
  `).all(req.user.id)

  const today = new Date().toISOString().slice(0, 10)
  const items = []
  for (const hw of hwRows) {
    const enrolled = db.prepare(`
      SELECT s.id AS student_id, s.full_name AS student_name, s.reg_no
      FROM student_enrollments se JOIN students s ON s.id = se.student_id
      WHERE se.division_id = ? AND se.status = 'Active' AND s.status = 'Active'
    `).all(hw.division_id)
    for (const stu of enrolled) {
      const sub = db.prepare('SELECT id, status, submitted_at, teacher_feedback FROM homework_submissions WHERE homework_id = ? AND student_id = ? LIMIT 1')
        .get(hw.homework_id, stu.student_id)
      const derivedStatus = !sub
        ? (hw.due_date < today ? 'Late / Not Submitted' : 'Not Submitted')
        : (sub.status === 'Evaluated' ? 'Evaluated' : 'Awaiting Evaluation')
      if (derivedStatus !== 'Evaluated') {
        items.push({
          homework_id: hw.homework_id,
          title: hw.title,
          class_label: hw.class_label,
          subject_name: hw.subject_name,
          due_date: hw.due_date,
          student_id: stu.student_id,
          student_name: stu.student_name,
          reg_no: stu.reg_no,
          submission_id: sub?.id || null,
          status: derivedStatus,
          teacher_feedback: sub?.teacher_feedback || '',
        })
      }
    }
  }
  return res.json({ items })
})

// Save Homework Feedback (+ AI encouraging suggestion helper)
router.post('/homework/feedback', (req, res) => {
  const hwId = Number(req.body?.homework_id)
  const sid = Number(req.body?.student_id)
  const feedback = String(req.body?.feedback || '').trim().slice(0, 600)
  if (!Number.isInteger(hwId) || !Number.isInteger(sid) || !feedback) {
    return res.status(400).json({ error: 'Homework, student, and feedback text are required.' })
  }
  const existing = db.prepare('SELECT id FROM homework_submissions WHERE homework_id = ? AND student_id = ? LIMIT 1').get(hwId, sid)
  if (existing) {
    db.prepare("UPDATE homework_submissions SET teacher_feedback = ?, status = 'Evaluated' WHERE id = ?").run(feedback, existing.id)
  } else {
    db.prepare("INSERT INTO homework_submissions (homework_id, student_id, submission_text, teacher_feedback, status) VALUES (?, ?, '', ?, 'Evaluated')")
      .run(hwId, sid, feedback)
  }
  const parents = db.prepare('SELECT parent_user_id FROM parent_students WHERE student_id = ?').all(sid)
  for (const p of parents) {
    try {
      db.prepare(`
        INSERT INTO platform_notifications (event_id, recipient_user_id, notif_type, title, body, channel_in_app, channel_email, channel_sms, channel_push)
        VALUES (NULL, ?, 'HOMEWORK_FEEDBACK', 'Homework Feedback Shared', ?, 'delivered', 'not_configured', 'not_configured', 'not_configured')
      `).run(p.parent_user_id, feedback)
    } catch {}
  }
  logAudit(req.user.id, 'HOMEWORK_FEEDBACK', 'homework_submissions', hwId, `student=${sid}`)
  return res.json({ ok: true })
})

// Homework Reports Summary
router.get('/homework/reports', (req, res) => {
  const tid = req.user.id
  const total_assigned = db.prepare('SELECT COUNT(*) AS c FROM homework WHERE teacher_user_id = ?').get(tid).c
  const drafts = db.prepare("SELECT COUNT(*) AS c FROM homework WHERE teacher_user_id = ? AND status = 'Draft'").get(tid).c
  const published = db.prepare("SELECT COUNT(*) AS c FROM homework WHERE teacher_user_id = ? AND COALESCE(status, 'Published') = 'Published'").get(tid).c
  const cancelled = db.prepare("SELECT COUNT(*) AS c FROM homework WHERE teacher_user_id = ? AND status = 'Cancelled'").get(tid).c
  const submitted = db.prepare(`
    SELECT COUNT(*) AS c FROM homework_submissions hs
    JOIN homework h ON h.id = hs.homework_id WHERE h.teacher_user_id = ?
  `).get(tid).c
  const evaluated = db.prepare(`
    SELECT COUNT(*) AS c FROM homework_submissions hs
    JOIN homework h ON h.id = hs.homework_id WHERE h.teacher_user_id = ? AND hs.status = 'Evaluated'
  `).get(tid).c

  const by_class = db.prepare(`
    SELECT st.label || '-' || d.name AS class_label, COUNT(h.id) AS homework_count,
           SUM((SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id = h.id)) AS submissions
    FROM homework h
    JOIN divisions d ON d.id = h.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE h.teacher_user_id = ?
    GROUP BY h.division_id
  `).all(tid)

  const by_subject = db.prepare(`
    SELECT sub.name AS subject_name, COUNT(h.id) AS homework_count
    FROM homework h JOIN subjects sub ON sub.id = h.subject_id
    WHERE h.teacher_user_id = ?
    GROUP BY h.subject_id
  `).all(tid)

  const activeYear = db.prepare('SELECT name FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.name || '2026-27'
  return res.json({
    school_name: 'B.T. Shahani Navin Hind English Primary School',
    academic_year: activeYear,
    generated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    kpis: { total_assigned, drafts, published, cancelled, submitted, evaluated },
    by_class,
    by_subject,
  })
})

// Change Own Password (validates current password + policy)
router.post('/change-password', (req, res) => {
  const currentPassword = String(req.body?.current_password || '')
  const newPassword = String(req.body?.new_password || '')
  const raw = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id)
  if (!raw || !verifyPassword(currentPassword, raw.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' })
  }
  const policyErr = validatePasswordPolicy(newPassword)
  if (policyErr) return res.status(400).json({ error: policyErr })

  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .run(hashPassword(newPassword), req.user.id)
  logAudit(req.user.id, 'PASSWORD_CHANGED', 'users', req.user.id, 'Self-service password change')
  return res.json({ ok: true, message: 'Password updated successfully.' })
})

export default router
