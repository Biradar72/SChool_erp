import { Router } from 'express'
import { db } from '../db.js'
import { canAccessStudent, getParentStudentIds, logAudit, requireAuth, requireRole } from '../auth.js'

export function initQuizMgmt() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS teacher_quizzes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      division_id INTEGER,
      subject_id INTEGER,
      chapter_id INTEGER,
      topic_id INTEGER,
      file_id INTEGER,
      total_marks REAL NOT NULL DEFAULT 0,
      timer_enabled INTEGER NOT NULL DEFAULT 0,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      allow_retakes INTEGER NOT NULL DEFAULT 0,
      start_at TEXT DEFAULT '',
      due_at TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Scheduled', 'Published', 'Closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL,
      FOREIGN KEY (file_id) REFERENCES secure_files(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_quiz_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quiz_id INTEGER NOT NULL,
      question_type TEXT NOT NULL DEFAULT 'MCQ' CHECK (question_type IN ('MCQ', 'True/False', 'Fill in the Blank', 'Short Answer', 'Long Answer', 'Match the Following')),
      question_text TEXT NOT NULL,
      options_json TEXT DEFAULT '[]',
      correct_answer TEXT DEFAULT '',
      marks REAL NOT NULL DEFAULT 1,
      image_file_id INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (quiz_id) REFERENCES teacher_quizzes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS teacher_quiz_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quiz_id INTEGER NOT NULL,
      assignment_mode TEXT NOT NULL CHECK (assignment_mode IN ('class', 'students')),
      division_id INTEGER,
      student_id INTEGER,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (quiz_id) REFERENCES teacher_quizzes(id) ON DELETE CASCADE,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS teacher_quiz_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quiz_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '{}',
      started_at TEXT DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      time_taken_seconds INTEGER NOT NULL DEFAULT 0,
      auto_marks REAL NOT NULL DEFAULT 0,
      manual_marks REAL NOT NULL DEFAULT 0,
      total_marks REAL NOT NULL DEFAULT 0,
      percentage REAL NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      incorrect_count INTEGER NOT NULL DEFAULT 0,
      unanswered_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Evaluated')),
      teacher_comment TEXT DEFAULT '',
      result_published INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (quiz_id) REFERENCES teacher_quizzes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );
  `)
}

const router = Router()
router.use(requireAuth)

// ========== STUDENT / PARENT ENDPOINTS (strictly scoped to assigned quizzes only) ==========

router.get('/student/my-quizzes', (req, res) => {
  const childId = req.query.student_id ? Number(req.query.student_id) : null
  const allowedIds = req.user.role === 'Parent' ? getParentStudentIds(req.user.id) : []
  const targetId = childId && canAccessStudent(req.user, childId) ? childId : allowedIds[0]
  if (!targetId) return res.json({ quizzes: [] })

  const enrollment = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active' LIMIT 1").get(targetId)
  const divId = enrollment?.division_id || -1

  // Only show quizzes assigned to this student's class OR specifically to this student!
  const rows = db.prepare(`
    SELECT DISTINCT q.id, q.title, q.description, q.total_marks, q.timer_enabled, q.duration_minutes,
           q.allow_retakes, q.start_at, q.due_at, q.status,
           sub.name AS subject_name,
           st.label || '-' || d.name AS class_label,
           (SELECT COUNT(*) FROM teacher_quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count
    FROM teacher_quizzes q
    JOIN teacher_quiz_assignments qa ON qa.quiz_id = q.id
    LEFT JOIN subjects sub ON sub.id = q.subject_id
    LEFT JOIN divisions d ON d.id = q.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    WHERE q.status IN ('Published', 'Scheduled')
      AND (
        (qa.assignment_mode = 'students' AND qa.student_id = ?)
        OR (qa.assignment_mode = 'class' AND qa.division_id = ?)
      )
    ORDER BY q.id DESC
  `).all(targetId, divId).map((q) => {
    const submission = db.prepare(`
      SELECT id, submitted_at, auto_marks, manual_marks, total_marks, percentage,
             correct_count, incorrect_count, unanswered_count, status, teacher_comment, result_published
      FROM teacher_quiz_submissions
      WHERE quiz_id = ? AND student_id = ?
      ORDER BY id DESC LIMIT 1
    `).get(q.id, targetId) || null
    return { ...q, submission }
  })

  return res.json({ student_id: targetId, quizzes: rows })
})

router.get('/student/quizzes/:id', (req, res) => {
  const quizId = Number(req.params.id)
  const studentId = Number(req.query.student_id)
  if (!Number.isInteger(quizId) || !Number.isInteger(studentId) || !canAccessStudent(req.user, studentId)) {
    return res.status(403).json({ error: 'Forbidden: invalid student access.' })
  }
  const enrollment = db.prepare("SELECT division_id FROM student_enrollments WHERE student_id = ? AND status = 'Active' LIMIT 1").get(studentId)
  const assigned = db.prepare(`
    SELECT 1 FROM teacher_quiz_assignments
    WHERE quiz_id = ? AND (
      (assignment_mode = 'students' AND student_id = ?)
      OR (assignment_mode = 'class' AND division_id = ?)
    ) LIMIT 1
  `).get(quizId, studentId, enrollment?.division_id || -1)
  if (!assigned) {
    return res.status(403).json({ error: 'Forbidden: this quiz is not assigned to this student.' })
  }

  const quiz = db.prepare(`
    SELECT q.id, q.title, q.description, q.total_marks, q.timer_enabled, q.duration_minutes,
           q.allow_retakes, q.start_at, q.due_at, sub.name AS subject_name
    FROM teacher_quizzes q LEFT JOIN subjects sub ON sub.id = q.subject_id
    WHERE q.id = ?
  `).get(quizId)
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' })

  // Never expose correct_answer to students before submission!
  const questions = db.prepare(`
    SELECT id, question_type, question_text, options_json, marks, sort_order
    FROM teacher_quiz_questions
    WHERE quiz_id = ?
    ORDER BY sort_order, id
  `).all(quizId).map((q) => ({
    ...q,
    options: (() => { try { return JSON.parse(q.options_json || '[]') } catch { return [] } })(),
  }))

  return res.json({ quiz, questions })
})

router.post('/student/quizzes/:id/submit', (req, res) => {
  const quizId = Number(req.params.id)
  const studentId = Number(req.body?.student_id)
  if (!Number.isInteger(quizId) || !Number.isInteger(studentId) || !canAccessStudent(req.user, studentId)) {
    return res.status(403).json({ error: 'Forbidden.' })
  }
  const quiz = db.prepare('SELECT * FROM teacher_quizzes WHERE id = ?').get(quizId)
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' })

  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {}
  const timeTaken = Math.max(0, Number(req.body?.time_taken_seconds || 0))
  const questions = db.prepare('SELECT * FROM teacher_quiz_questions WHERE quiz_id = ? ORDER BY sort_order, id').all(quizId)

  let autoMarks = 0
  let correctCount = 0
  let incorrectCount = 0
  let unansweredCount = 0
  let hasDescriptive = false
  let totalPossible = 0

  for (const q of questions) {
    totalPossible += Number(q.marks || 0)
    const given = String(answers[q.id] ?? '').trim()
    if (!given) {
      unansweredCount += 1
      continue
    }
    if (q.question_type === 'MCQ' || q.question_type === 'True/False' || q.question_type === 'Fill in the Blank') {
      if (given.toLowerCase() === String(q.correct_answer || '').trim().toLowerCase()) {
        autoMarks += Number(q.marks || 0)
        correctCount += 1
      } else {
        incorrectCount += 1
      }
    } else {
      hasDescriptive = true
    }
  }

  const finalTotal = totalPossible > 0 ? totalPossible : Number(quiz.total_marks || 0)
  const pct = finalTotal > 0 ? Math.round((autoMarks / finalTotal) * 100) : 0
  const status = hasDescriptive ? 'Submitted' : 'Evaluated'

  const r = db.prepare(`
    INSERT INTO teacher_quiz_submissions (
      quiz_id, student_id, answers_json, started_at, time_taken_seconds,
      auto_marks, manual_marks, total_marks, percentage,
      correct_count, incorrect_count, unanswered_count, status, result_published
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    quizId, studentId, JSON.stringify(answers),
    String(req.body?.started_at || ''), timeTaken,
    autoMarks, finalTotal, pct,
    correctCount, incorrectCount, unansweredCount, status, status === 'Evaluated' ? 1 : 0
  )

  logAudit(req.user.id, 'QUIZ_SUBMIT', 'teacher_quiz_submissions', r.lastInsertRowid, `quiz=${quizId} student=${studentId} score=${autoMarks}/${finalTotal}`)
  return res.status(201).json({
    ok: true,
    submission_id: Number(r.lastInsertRowid),
    auto_marks: autoMarks,
    total_marks: finalTotal,
    percentage: pct,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    unanswered_count: unansweredCount,
    status,
  })
})

// ========== TEACHER ENDPOINTS (strictly scoped to teacher's own quizzes!) ==========
router.use(requireRole('Teacher'))

router.get('/dashboard', (req, res) => {
  const tid = req.user.id
  const total_quizzes = db.prepare('SELECT COUNT(*) AS c FROM teacher_quizzes WHERE teacher_user_id = ?').get(tid).c
  const active_quizzes = db.prepare("SELECT COUNT(*) AS c FROM teacher_quizzes WHERE teacher_user_id = ? AND status = 'Published'").get(tid).c
  const scheduled_quizzes = db.prepare("SELECT COUNT(*) AS c FROM teacher_quizzes WHERE teacher_user_id = ? AND status = 'Scheduled'").get(tid).c
  const drafts = db.prepare("SELECT COUNT(*) AS c FROM teacher_quizzes WHERE teacher_user_id = ? AND status = 'Draft'").get(tid).c
  const total_attempts = db.prepare(`
    SELECT COUNT(*) AS c FROM teacher_quiz_submissions s
    JOIN teacher_quizzes q ON q.id = s.quiz_id WHERE q.teacher_user_id = ?
  `).get(tid).c
  const pending_evals = db.prepare(`
    SELECT COUNT(*) AS c FROM teacher_quiz_submissions s
    JOIN teacher_quizzes q ON q.id = s.quiz_id WHERE q.teacher_user_id = ? AND s.status = 'Submitted'
  `).get(tid).c

  return res.json({
    kpis: { total_quizzes, active_quizzes, scheduled_quizzes, drafts, total_attempts, pending_evals },
  })
})

router.get('/quizzes', (req, res) => {
  const rows = db.prepare(`
    SELECT q.*, st.label || '-' || d.name AS class_label, sub.name AS subject_name,
           (SELECT COUNT(*) FROM teacher_quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
           (SELECT COUNT(*) FROM teacher_quiz_submissions s WHERE s.quiz_id = q.id) AS attempt_count
    FROM teacher_quizzes q
    LEFT JOIN divisions d ON d.id = q.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN subjects sub ON sub.id = q.subject_id
    WHERE q.teacher_user_id = ?
    ORDER BY q.id DESC
  `).all(req.user.id)
  return res.json({ quizzes: rows })
})

router.post('/quizzes', (req, res) => {
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 180)
  if (!title) return res.status(400).json({ error: 'Quiz title is required.' })
  const status = ['Draft', 'Scheduled', 'Published'].includes(b.status) ? b.status : 'Draft'
  const timerEnabled = b.timer_enabled ? 1 : 0
  const durationMinutes = timerEnabled ? Math.max(1, Number(b.duration_minutes || 15)) : 0
  const questions = Array.isArray(b.questions) ? b.questions : []
  const computedMarks = questions.reduce((sum, q) => sum + Number(q.marks || 1), 0)
  const totalMarks = Number(b.total_marks || computedMarks || 0)

  const r = db.prepare(`
    INSERT INTO teacher_quizzes (
      teacher_user_id, title, description, division_id, subject_id, chapter_id, topic_id,
      file_id, total_marks, timer_enabled, duration_minutes, allow_retakes, start_at, due_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, title, String(b.description || '').trim(),
    b.division_id ? Number(b.division_id) : null,
    b.subject_id ? Number(b.subject_id) : null,
    b.chapter_id ? Number(b.chapter_id) : null,
    b.topic_id ? Number(b.topic_id) : null,
    b.file_id ? Number(b.file_id) : null,
    totalMarks, timerEnabled, durationMinutes,
    b.allow_retakes ? 1 : 0,
    String(b.start_at || '').trim(),
    String(b.due_at || '').trim(),
    status
  )
  const quizId = Number(r.lastInsertRowid)
  const insQ = db.prepare(`
    INSERT INTO teacher_quiz_questions (quiz_id, question_type, question_text, options_json, correct_answer, marks, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  let qCount = 0
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i]
    const text = String(q?.question_text || '').trim()
    if (!text) continue
    const allowedTypes = ['MCQ', 'True/False', 'Fill in the Blank', 'Short Answer', 'Long Answer', 'Match the Following']
    const qType = allowedTypes.includes(q.question_type) ? q.question_type : 'MCQ'
    insQ.run(quizId, qType, text, JSON.stringify(Array.isArray(q.options) ? q.options : []), String(q.correct_answer || ''), Number(q.marks || 1), i + 1)
    qCount += 1
  }

  logAudit(req.user.id, 'QUIZ_CREATE', 'teacher_quizzes', quizId, `${title} (${qCount} questions, timer=${timerEnabled})`)
  return res.status(201).json({ ok: true, id: quizId, question_count: qCount, total_marks: totalMarks })
})

// Assign Quiz — Option A (Entire Class) OR Option B (Selected Students, private!)
router.post('/quizzes/:id/assign', (req, res) => {
  const quizId = Number(req.params.id)
  const quiz = db.prepare('SELECT * FROM teacher_quizzes WHERE id = ? AND teacher_user_id = ?').get(quizId, req.user.id)
  if (!quiz) return res.status(404).json({ error: 'Quiz not found or not owned by you.' })

  const mode = req.body?.assignment_mode === 'students' ? 'students' : 'class'
  const divisionIds = Array.isArray(req.body?.division_ids) ? req.body.division_ids.map(Number).filter(Number.isInteger) : []
  const studentIds = Array.isArray(req.body?.student_ids) ? req.body.student_ids.map(Number).filter(Number.isInteger) : []
  if (mode === 'class' && divisionIds.length === 0) return res.status(400).json({ error: 'Select at least one class/division.' })
  if (mode === 'students' && studentIds.length === 0) return res.status(400).json({ error: 'Select at least one student.' })

  const ins = db.prepare('INSERT INTO teacher_quiz_assignments (quiz_id, assignment_mode, division_id, student_id) VALUES (?, ?, ?, ?)')
  let targetStudents = new Set()
  if (mode === 'class') {
    for (const did of divisionIds) {
      ins.run(quizId, 'class', did, null)
      for (const e of db.prepare("SELECT student_id FROM student_enrollments WHERE division_id = ? AND status = 'Active'").all(did)) {
        targetStudents.add(e.student_id)
      }
    }
  } else {
    for (const sid of studentIds) {
      ins.run(quizId, 'students', null, sid)
      targetStudents.add(sid)
    }
  }

  db.prepare("UPDATE teacher_quizzes SET status = 'Published' WHERE id = ? AND status = 'Draft'").run(quizId)

  // Notify assigned students' parents
  let notified = 0
  if (req.body?.notify !== false && targetStudents.size > 0) {
    const ph = [...targetStudents].map(() => '?').join(',')
    for (const p of db.prepare(`SELECT DISTINCT parent_user_id FROM parent_students WHERE student_id IN (${ph})`).all(...targetStudents)) {
      try {
        db.prepare(`
          INSERT INTO platform_notifications (event_id, recipient_user_id, notif_type, title, body, channel_in_app, channel_email, channel_sms, channel_push)
          VALUES (NULL, ?, 'QUIZ_ASSIGNED', ?, ?, 'delivered', 'not_configured', 'not_configured', 'not_configured')
        `).run(p.parent_user_id, `New Quiz Assigned: ${quiz.title}`, `Total Marks: ${quiz.total_marks}${quiz.timer_enabled ? ` · Timer: ${quiz.duration_minutes} mins` : ' · No timer'}`)
        notified += 1
      } catch {}
    }
  }

  logAudit(req.user.id, 'QUIZ_ASSIGN', 'teacher_quiz_assignments', quizId, `mode=${mode} students=${targetStudents.size} notified=${notified}`)
  return res.status(201).json({ ok: true, mode, recipients: targetStudents.size, notified })
})

// Teacher Results & Marks Dashboard
router.get('/results', (req, res) => {
  const quizId = req.query.quiz_id ? Number(req.query.quiz_id) : null
  const rows = db.prepare(`
    SELECT s.*, q.title AS quiz_title, st.full_name AS student_name, st.reg_no,
           COALESCE(se.roll_no, st.id) AS roll_no
    FROM teacher_quiz_submissions s
    JOIN teacher_quizzes q ON q.id = s.quiz_id
    JOIN students st ON st.id = s.student_id
    LEFT JOIN student_enrollments se ON se.student_id = st.id AND se.status = 'Active'
    WHERE q.teacher_user_id = ? ${quizId ? 'AND s.quiz_id = ?' : ''}
    ORDER BY s.id DESC
  `).all(req.user.id, ...(quizId ? [quizId] : []))
  return res.json({ results: rows })
})

// Manual Evaluation for descriptive answers + publish result
router.patch('/results/:id/evaluate', (req, res) => {
  const id = Number(req.params.id)
  const sub = db.prepare(`
    SELECT s.*, q.teacher_user_id
    FROM teacher_quiz_submissions s JOIN teacher_quizzes q ON q.id = s.quiz_id
    WHERE s.id = ?
  `).get(id)
  if (!sub || sub.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: you can only evaluate your own quiz submissions.' })
  }
  const manualMarks = Math.max(0, Number(req.body?.manual_marks ?? sub.manual_marks))
  const comment = String(req.body?.teacher_comment || '').trim().slice(0, 400)
  const obtained = Number(sub.auto_marks || 0) + manualMarks
  const pct = sub.total_marks > 0 ? Math.round((obtained / sub.total_marks) * 100) : 0

  db.prepare(`
    UPDATE teacher_quiz_submissions
    SET manual_marks = ?, percentage = ?, teacher_comment = ?, status = 'Evaluated', result_published = 1
    WHERE id = ?
  `).run(manualMarks, pct, comment, id)
  logAudit(req.user.id, 'QUIZ_EVALUATE', 'teacher_quiz_submissions', id, `manual=${manualMarks} pct=${pct}%`)
  return res.json({ ok: true, obtained, percentage: pct })
})

export default router
