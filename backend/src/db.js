import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { hashPassword } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.resolve(__dirname, '../data')
fs.mkdirSync(dataDir, { recursive: true })

export const db = new DatabaseSync(path.join(dataDir, 'school_erp.sqlite'))
db.exec('PRAGMA foreign_keys = ON;')
db.exec('PRAGMA journal_mode = WAL;')

export function initDb() {
  db.exec(`
    -- Identity & Audit (3 primary login roles only: Admin, Teacher, Parent)
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL CHECK(name IN ('Admin', 'Teacher', 'Parent'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      password_hash TEXT NOT NULL,
      phone TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Configurable Academic Structure (Maharashtra State Board, 3NF/BCNF)
    CREATE TABLE IF NOT EXISTS education_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      min_std INTEGER NOT NULL,
      max_std INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS standards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      std_number INTEGER UNIQUE NOT NULL CHECK(std_number BETWEEN 1 AND 12),
      label TEXT NOT NULL,
      stage_id INTEGER NOT NULL REFERENCES education_stages(id)
    );

    CREATE TABLE IF NOT EXISTS divisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      standard_id INTEGER NOT NULL REFERENCES standards(id),
      name TEXT NOT NULL,
      UNIQUE(standard_id, name)
    );

    CREATE TABLE IF NOT EXISTS mediums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS streams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS languages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      standard_id INTEGER NOT NULL REFERENCES standards(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 40
    );

    CREATE TABLE IF NOT EXISTS school_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('Holiday', 'Event', 'Exam')),
      event_date TEXT NOT NULL,
      description TEXT DEFAULT ''
    );

    -- Staff & Scoped Teacher Assignments
    CREATE TABLE IF NOT EXISTS staff_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      designation TEXT NOT NULL,
      qualification TEXT NOT NULL,
      joining_date TEXT NOT NULL,
      monthly_salary REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS teacher_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
      division_id INTEGER NOT NULL REFERENCES divisions(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      UNIQUE(teacher_user_id, academic_year_id, division_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS staff_leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      leave_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Rejected')) DEFAULT 'Pending'
    );

    -- Separate Students Table + Multi-child Parent Junction (4NF)
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_no TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT,
      address TEXT DEFAULT '',
      emergency_contact TEXT DEFAULT '',
      previous_school TEXT DEFAULT '',
      admission_date TEXT NOT NULL,
      preferred_language_id INTEGER NOT NULL REFERENCES languages(id),
      medium_id INTEGER NOT NULL REFERENCES mediums(id),
      stream_id INTEGER NOT NULL REFERENCES streams(id),
      status TEXT NOT NULL CHECK(status IN ('Active', 'Promoted', 'Transferred', 'Left')) DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS student_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
      division_id INTEGER NOT NULL REFERENCES divisions(id),
      roll_no INTEGER,
      status TEXT NOT NULL CHECK(status IN ('Active', 'Promoted', 'Completed')) DEFAULT 'Active',
      UNIQUE(student_id, academic_year_id)
    );

    CREATE TABLE IF NOT EXISTS parent_students (
      parent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      relationship TEXT NOT NULL DEFAULT 'Guardian',
      PRIMARY KEY (parent_user_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      applicant_name TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      guardian_email TEXT NOT NULL,
      target_standard_id INTEGER NOT NULL REFERENCES standards(id),
      medium_id INTEGER NOT NULL REFERENCES mediums(id),
      status TEXT NOT NULL CHECK(status IN ('Submitted', 'Under Review', 'Approved', 'Rejected')) DEFAULT 'Submitted',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      cert_type TEXT NOT NULL CHECK(cert_type IN ('Bonafide', 'Leaving Certificate', 'ID Card')),
      cert_no TEXT UNIQUE NOT NULL,
      issued_by INTEGER NOT NULL REFERENCES users(id),
      issued_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS secure_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stored_name TEXT UNIQUE NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      uploaded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Attendance (normalized status lookup)
    CREATE TABLE IF NOT EXISTS attendance_statuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL CHECK(name IN ('Present', 'Absent', 'Late', 'Half-day', 'Approved Leave'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      division_id INTEGER NOT NULL REFERENCES divisions(id),
      date TEXT NOT NULL,
      status_id INTEGER NOT NULL REFERENCES attendance_statuses(id),
      marked_by INTEGER NOT NULL REFERENCES users(id),
      UNIQUE(student_id, date)
    );

    -- Timetable
    CREATE TABLE IF NOT EXISTS timetables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      division_id INTEGER NOT NULL REFERENCES divisions(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      teacher_user_id INTEGER NOT NULL REFERENCES users(id),
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday')),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL
    );

    -- Homework & Submissions
    CREATE TABLE IF NOT EXISTS homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      division_id INTEGER NOT NULL REFERENCES divisions(id),
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      teacher_user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      instructions TEXT NOT NULL,
      due_date TEXT NOT NULL,
      file_id INTEGER REFERENCES secure_files(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS homework_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      submission_text TEXT DEFAULT '',
      file_id INTEGER REFERENCES secure_files(id) ON DELETE SET NULL,
      teacher_feedback TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('Submitted', 'Reviewed')) DEFAULT 'Submitted',
      submitted_at TEXT DEFAULT (datetime('now')),
      UNIQUE(homework_id, student_id)
    );

    -- Exams & Configurable Grading (BCNF: no stored derived grade letter)
    CREATE TABLE IF NOT EXISTS exam_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grade_scales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      min_pct REAL NOT NULL,
      max_pct REAL NOT NULL,
      grade_label TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
      exam_type_id INTEGER NOT NULL REFERENCES exam_types(id),
      name TEXT NOT NULL,
      start_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exam_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      marks_obtained REAL NOT NULL,
      max_marks REAL NOT NULL CHECK(max_marks > 0),
      min_pass_marks REAL NOT NULL CHECK(min_pass_marks >= 0),
      recorded_by INTEGER NOT NULL REFERENCES users(id),
      UNIQUE(exam_id, student_id, subject_id)
    );

    -- Fees & Receipts (NO raw card details or payment credentials)
    CREATE TABLE IF NOT EXISTS fee_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fee_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
      fee_category_id INTEGER NOT NULL REFERENCES fee_categories(id),
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      concession REAL NOT NULL DEFAULT 0 CHECK(concession >= 0),
      due_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Paid', 'Overdue')) DEFAULT 'Pending',
      receipt_no TEXT UNIQUE,
      paid_at TEXT
    );

    -- Communication & Digital School Diary
    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      scope TEXT NOT NULL CHECK(scope IN ('School', 'Class')) DEFAULT 'School',
      division_id INTEGER REFERENCES divisions(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL REFERENCES users(id),
      recipient_id INTEGER NOT NULL REFERENCES users(id),
      student_id INTEGER REFERENCES students(id),
      body TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teacher_remarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      teacher_user_id INTEGER NOT NULL REFERENCES users(id),
      remark_date TEXT NOT NULL,
      remark TEXT NOT NULL
    );

    -- Smart Learning Academy (3NF/1NF: options moved to child table!)
    CREATE TABLE IF NOT EXISTS learning_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('News', 'GK Question')),
      standard_id INTEGER NOT NULL REFERENCES standards(id),
      language_id INTEGER NOT NULL REFERENCES languages(id),
      body TEXT,
      source TEXT,
      news_date TEXT,
      is_approved INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER NOT NULL REFERENCES users(id),
      approved_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_item_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      learning_item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
      option_text TEXT NOT NULL,
      is_correct INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS abacus_levels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level_no INTEGER UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      mode TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS abacus_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      level_id INTEGER NOT NULL REFERENCES abacus_levels(id),
      questions_attempted INTEGER NOT NULL,
      correct_answers INTEGER NOT NULL,
      incorrect_answers INTEGER NOT NULL,
      duration_seconds INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_progress (
      student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
      maths_stars INTEGER NOT NULL DEFAULT 0,
      gk_correct INTEGER NOT NULL DEFAULT 0,
      writing_draft TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS writing_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      language_id INTEGER NOT NULL REFERENCES languages(id),
      prompt TEXT NOT NULL,
      content TEXT NOT NULL,
      word_count INTEGER NOT NULL,
      teacher_feedback TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `)

  seedIfEmpty()
}

function seedIfEmpty() {
  if (db.prepare('SELECT COUNT(*) AS c FROM roles').get().c > 0) return

  // Roles
  for (const r of ['Admin', 'Teacher', 'Parent']) {
    db.prepare('INSERT INTO roles (name) VALUES (?)').run(r)
  }
  const roleId = (n) => db.prepare('SELECT id FROM roles WHERE name = ?').get(n).id

  // School settings
  const setSetting = db.prepare('INSERT INTO school_settings (key, value) VALUES (?, ?)')
  setSetting.run('school_name', 'B.T. Shahani Navin Hind English Primary School')
  setSetting.run('board', 'Maharashtra State Board')
  setSetting.run('academic_year', '2026-27')

  // Education Stages & Standards 1–12
  const addStage = db.prepare('INSERT INTO education_stages (name, min_std, max_std) VALUES (?, ?, ?)')
  const sPrimary = addStage.run('Primary', 1, 5).lastInsertRowid
  const sUpper = addStage.run('Upper Primary', 6, 8).lastInsertRowid
  const sSec = addStage.run('Secondary', 9, 10).lastInsertRowid
  const sHigh = addStage.run('Higher Secondary', 11, 12).lastInsertRowid

  const addStd = db.prepare('INSERT INTO standards (std_number, label, stage_id) VALUES (?, ?, ?)')
  const addDiv = db.prepare('INSERT INTO divisions (standard_id, name) VALUES (?, ?)')
  const stdIds = {}
  const divIds = {}
  for (let n = 1; n <= 12; n++) {
    const stg = n <= 5 ? sPrimary : n <= 8 ? sUpper : n <= 10 ? sSec : sHigh
    stdIds[n] = addStd.run(n, `Standard ${n}`, stg).lastInsertRowid
    divIds[`${n}-A`] = addDiv.run(stdIds[n], 'A').lastInsertRowid
    divIds[`${n}-B`] = addDiv.run(stdIds[n], 'B').lastInsertRowid
  }

  for (const m of ['Marathi', 'English', 'Semi-English']) {
    db.prepare('INSERT INTO mediums (name) VALUES (?)').run(m)
  }
  for (const s of ['General', 'Science', 'Commerce', 'Arts']) {
    db.prepare('INSERT INTO streams (name) VALUES (?)').run(s)
  }
  for (const [c, n] of [['en', 'English'], ['mr', 'Marathi'], ['hi', 'Hindi']]) {
    db.prepare('INSERT INTO languages (code, name) VALUES (?, ?)').run(c, n)
  }
  for (const s of ['Present', 'Absent', 'Late', 'Half-day', 'Approved Leave']) {
    db.prepare('INSERT INTO attendance_statuses (name) VALUES (?)').run(s)
  }
  for (const e of ['Unit Test', 'Weekly Test', 'Semester Examination', 'Terminal Examination', 'Annual Examination', 'Practical Examination', 'Oral Examination', 'Assignment', 'Project']) {
    db.prepare('INSERT INTO exam_types (name) VALUES (?)').run(e)
  }
  for (const f of ['Admission Fees', 'Tuition Fees', 'Examination Fees', 'Transport Fees', 'Library Fees', 'Other School Fees']) {
    db.prepare('INSERT INTO fee_categories (name) VALUES (?)').run(f)
  }
  const addScale = db.prepare('INSERT INTO grade_scales (min_pct, max_pct, grade_label) VALUES (?, ?, ?)')
  addScale.run(90, 100, 'A+')
  addScale.run(80, 89.99, 'A')
  addScale.run(70, 79.99, 'B+')
  addScale.run(60, 69.99, 'B')
  addScale.run(50, 59.99, 'C')
  addScale.run(35, 49.99, 'D')
  addScale.run(0, 34.99, 'F')

  const ayId = db.prepare("INSERT INTO academic_years (name, start_date, end_date, is_active) VALUES ('2026-27', '2026-06-01', '2027-04-30', 1)").run().lastInsertRowid

  const addSub = db.prepare('INSERT INTO subjects (code, name) VALUES (?, ?)')
  const subMath = addSub.run('MATH', 'Mathematics').lastInsertRowid
  const subSci = addSub.run('SCI', 'Science').lastInsertRowid
  const subEng = addSub.run('ENG', 'English').lastInsertRowid
  const subMar = addSub.run('MAR', 'Marathi').lastInsertRowid
  const subHin = addSub.run('HIN', 'Hindi').lastInsertRowid

  const chId = db.prepare('INSERT INTO chapters (standard_id, subject_id, title) VALUES (?, ?, ?)').run(stdIds[5], subMath, 'Fractions & Decimals').lastInsertRowid
  db.prepare('INSERT INTO topics (chapter_id, title) VALUES (?, ?)').run(chId, 'Equivalent Fractions')

  const room201 = db.prepare("INSERT INTO rooms (name, capacity) VALUES ('Room 201', 40)").run().lastInsertRowid
  const lab1 = db.prepare("INSERT INTO rooms (name, capacity) VALUES ('Science Lab 1', 30)").run().lastInsertRowid

  // 8 Abacus Academy Levels from spec
  const addLvl = db.prepare('INSERT INTO abacus_levels (level_no, title, description, mode) VALUES (?, ?, ?, ?)')
  addLvl.run(1, 'Abacus Introduction', 'Explore upper (5) and lower (1) beads.', 'recognize')
  addLvl.run(2, 'Understanding Numbers', 'Represent 2- and 3-digit numbers on rods.', 'recognize')
  addLvl.run(3, 'Single-digit Addition', 'Build fluency with 1–9 addition.', 'add1')
  addLvl.run(4, 'Single-digit Subtraction', 'Build fluency with 1–9 subtraction.', 'sub1')
  addLvl.run(5, 'Multi-digit Calculations', '2-digit addition & subtraction.', 'multi')
  addLvl.run(6, 'Multiplication', 'Fast times-table calculation drills.', 'mul')
  addLvl.run(7, 'Division', 'Clean integer division practice.', 'div')
  addLvl.run(8, 'Mental Abacus', 'Visualise beads mentally without touching rods.', 'mental')

  // Users (Admin, Teacher, Parent — no student login!)
  const addUser = db.prepare('INSERT INTO users (email, full_name, role_id, password_hash, phone) VALUES (?, ?, ?, ?, ?)')
  const adminId = addUser.run('admin@school.local', 'Principal Deshpande', roleId('Admin'), hashPassword('Admin@123'), '9820000001').lastInsertRowid
  const teacherId = addUser.run('teacher@school.local', 'Ananya Deshmukh', roleId('Teacher'), hashPassword('Teacher@123'), '9820000002').lastInsertRowid
  const parentId = addUser.run('parent@school.local', 'Priya Kulkarni', roleId('Parent'), hashPassword('Parent@123'), '9820000003').lastInsertRowid

  db.prepare("INSERT INTO staff_profiles (user_id, designation, qualification, joining_date, monthly_salary) VALUES (?, 'Senior Teacher', 'M.Sc., B.Ed.', '2021-06-15', 42000)").run(teacherId)
  db.prepare('INSERT INTO teacher_assignments (teacher_user_id, academic_year_id, division_id, subject_id) VALUES (?, ?, ?, ?)').run(teacherId, ayId, divIds['5-A'], subMath)
  db.prepare('INSERT INTO teacher_assignments (teacher_user_id, academic_year_id, division_id, subject_id) VALUES (?, ?, ?, ?)').run(teacherId, ayId, divIds['5-A'], subSci)
  db.prepare('INSERT INTO teacher_assignments (teacher_user_id, academic_year_id, division_id, subject_id) VALUES (?, ?, ?, ?)').run(teacherId, ayId, divIds['3-A'], subMath)

  const langEn = db.prepare("SELECT id FROM languages WHERE code = 'en'").get().id
  const langMr = db.prepare("SELECT id FROM languages WHERE code = 'mr'").get().id
  const langHi = db.prepare("SELECT id FROM languages WHERE code = 'hi'").get().id
  const medSemi = db.prepare("SELECT id FROM mediums WHERE name = 'Semi-English'").get().id
  const strGen = db.prepare("SELECT id FROM streams WHERE name = 'General'").get().id

  // TWO children linked to the ONE parent account (demonstrates multi-child switcher!)
  const addStu = db.prepare(`
    INSERT INTO students (reg_no, full_name, dob, gender, address, emergency_contact, previous_school, admission_date, preferred_language_id, medium_id, stream_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const stu1 = addStu.run('SSA-2026-001', 'Aarav Kulkarni', '2016-04-12', 'Male', 'Kothrud, Pune', '9820000003', 'Little Stars Preschool', '2022-06-10', langEn, medSemi, strGen).lastInsertRowid
  const stu2 = addStu.run('SSA-2026-002', 'Saanvi Kulkarni', '2018-09-22', 'Female', 'Kothrud, Pune', '9820000003', 'Little Stars Preschool', '2024-06-10', langMr, medSemi, strGen).lastInsertRowid

  db.prepare('INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no) VALUES (?, ?, ?, 1)').run(stu1, ayId, divIds['5-A'])
  db.prepare('INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no) VALUES (?, ?, ?, 4)').run(stu2, ayId, divIds['3-A'])
  db.prepare("INSERT INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, 'Mother')").run(parentId, stu1)
  db.prepare("INSERT INTO parent_students (parent_user_id, student_id, relationship) VALUES (?, ?, 'Mother')").run(parentId, stu2)

  // Timetable
  const addTT = db.prepare('INSERT INTO timetables (division_id, subject_id, teacher_user_id, room_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?, ?)')
  addTT.run(divIds['5-A'], subMath, teacherId, room201, 'Monday', '09:00', '09:45')
  addTT.run(divIds['5-A'], subSci, teacherId, lab1, 'Monday', '10:00', '10:45')
  addTT.run(divIds['5-A'], subEng, teacherId, room201, 'Tuesday', '09:00', '09:45')
  addTT.run(divIds['5-A'], subMar, teacherId, room201, 'Wednesday', '09:00', '09:45')
  addTT.run(divIds['5-A'], subHin, teacherId, room201, 'Thursday', '09:00', '09:45')
  addTT.run(divIds['3-A'], subMath, teacherId, room201, 'Monday', '11:00', '11:45')

  // Attendance
  const attStatus = (n) => db.prepare('SELECT id FROM attendance_statuses WHERE name = ?').get(n).id
  const addAtt = db.prepare('INSERT INTO attendance (student_id, division_id, date, status_id, marked_by) VALUES (?, ?, ?, ?, ?)')
  addAtt.run(stu1, divIds['5-A'], '2026-12-22', attStatus('Present'), teacherId)
  addAtt.run(stu1, divIds['5-A'], '2026-12-23', attStatus('Present'), teacherId)
  addAtt.run(stu1, divIds['5-A'], '2026-12-24', attStatus('Late'), teacherId)
  addAtt.run(stu2, divIds['3-A'], '2026-12-24', attStatus('Present'), teacherId)

  // Homework
  db.prepare('INSERT INTO homework (division_id, subject_id, teacher_user_id, title, instructions, due_date) VALUES (?, ?, ?, ?, ?, ?)').run(
    divIds['5-A'], subMath, teacherId, 'Practice Fractions Worksheet', 'Solve exercises 1 to 10 in your notebook and show all steps.', '2026-12-28'
  )

  // Exams & Marks
  const utType = db.prepare("SELECT id FROM exam_types WHERE name = 'Unit Test'").get().id
  const examId = db.prepare("INSERT INTO exams (academic_year_id, exam_type_id, name, start_date) VALUES (?, ?, 'Unit Test 1', '2026-11-10')").run(ayId, utType).lastInsertRowid
  const addMark = db.prepare('INSERT INTO exam_marks (exam_id, student_id, subject_id, marks_obtained, max_marks, min_pass_marks, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
  addMark.run(examId, stu1, subMath, 46, 50, 18, teacherId)
  addMark.run(examId, stu1, subSci, 41, 50, 18, teacherId)
  addMark.run(examId, stu1, subEng, 44, 50, 18, teacherId)
  addMark.run(examId, stu2, subMath, 48, 50, 18, teacherId)

  // Fees & Receipts
  const catTuition = db.prepare("SELECT id FROM fee_categories WHERE name = 'Tuition Fees'").get().id
  const catLib = db.prepare("SELECT id FROM fee_categories WHERE name = 'Library Fees'").get().id
  db.prepare("INSERT INTO fee_invoices (student_id, academic_year_id, fee_category_id, title, amount, concession, due_date, status, receipt_no, paid_at) VALUES (?, ?, ?, 'Term 1 Tuition Fee', 12000, 0, '2026-08-15', 'Paid', 'REC-2026-0001', '2026-08-10')").run(stu1, ayId, catTuition)
  db.prepare("INSERT INTO fee_invoices (student_id, academic_year_id, fee_category_id, title, amount, concession, due_date, status) VALUES (?, ?, ?, 'Term 2 Tuition Fee', 12000, 1000, '2027-01-15', 'Pending')").run(stu1, ayId, catTuition)
  db.prepare("INSERT INTO fee_invoices (student_id, academic_year_id, fee_category_id, title, amount, concession, due_date, status) VALUES (?, ?, ?, 'Library Fee', 1200, 0, '2026-12-10', 'Overdue')").run(stu2, ayId, catLib)

  // Notices, Events, Remarks
  db.prepare("INSERT INTO notices (title, body, scope, created_by) VALUES ('Winter Sports Day', 'Annual Sports Day will be held on 12 January 2027 on the main ground. Parents are warmly invited!', 'School', ?)").run(adminId)
  db.prepare("INSERT INTO school_events (title, event_type, event_date, description) VALUES ('Winter Sports Day', 'Event', '2027-01-12', 'Annual athletics and fun games.')").run()
  db.prepare("INSERT INTO teacher_remarks (student_id, teacher_user_id, remark_date, remark) VALUES (?, ?, '2026-12-24', 'Aarav showed strong concentration during today''s mental maths drill.')").run(stu1, teacherId)

  // Admissions
  db.prepare("INSERT INTO admissions (applicant_name, guardian_name, guardian_email, target_standard_id, medium_id, status, notes) VALUES ('Riya Sharma', 'Sunil Sharma', 'riya.sharma@example.com', ?, ?, 'Under Review', 'Documents received.')").run(stdIds[5], medSemi)

  // Normalized Learning Items + Options (NO repeating option_1/2/3!)
  const addItem = db.prepare(`
    INSERT INTO learning_items (title, item_type, standard_id, language_id, body, source, news_date, is_approved, is_published, created_by, approved_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
  `)
  const addOpt = db.prepare('INSERT INTO learning_item_options (learning_item_id, option_text, is_correct) VALUES (?, ?, ?)')

  addItem.run('India on the Moon (Chandrayaan-3)', 'News', stdIds[5], langEn, 'On 23 August 2023, India’s Chandrayaan-3 landed safely near the Moon’s south pole. ISRO built this historic mission.', 'School Science Desk', '2026-12-20', adminId, adminId)
  const gkEn = addItem.run('Which planet is called the Red Planet?', 'GK Question', stdIds[5], langEn, null, null, null, teacherId, adminId).lastInsertRowid
  addOpt.run(gkEn, 'Venus', 0)
  addOpt.run(gkEn, 'Jupiter', 0)
  addOpt.run(gkEn, 'Mars', 1)

  addItem.run('चंद्रावर भारत', 'News', stdIds[5], langMr, '२३ ऑगस्ट २०२३ रोजी भारताचे चांद्रयान-३ चंद्राच्या दक्षिण ध्रुवाजवळ सुखरूप उतरले. ही मोहीम इस्रोने तयार केली.', 'शाळा विज्ञान विभाग', '2026-12-20', adminId, adminId)
  const gkMr = addItem.run('महाराष्ट्राची राजधानी कोणती?', 'GK Question', stdIds[5], langMr, null, null, null, teacherId, adminId).lastInsertRowid
  addOpt.run(gkMr, 'पुणे', 0)
  addOpt.run(gkMr, 'मुंबई', 1)
  addOpt.run(gkMr, 'नाशिक', 0)

  const gkHi = addItem.run('भारत का राष्ट्रीय पक्षी कौन सा है?', 'GK Question', stdIds[5], langHi, null, null, null, teacherId, adminId).lastInsertRowid
  addOpt.run(gkHi, 'मोर', 1)
  addOpt.run(gkHi, 'तोता', 0)
  addOpt.run(gkHi, 'गौरैया', 0)

  // Initial learning progress & abacus history
  db.prepare('INSERT INTO learning_progress (student_id, maths_stars, gk_correct) VALUES (?, 5, 3)').run(stu1)
  db.prepare('INSERT INTO learning_progress (student_id, maths_stars, gk_correct) VALUES (?, 2, 1)').run(stu2)
  db.prepare('INSERT INTO abacus_attempts (student_id, level_id, questions_attempted, correct_answers, incorrect_answers, duration_seconds) VALUES (?, 3, 10, 9, 1, 48)').run(stu1)
}
