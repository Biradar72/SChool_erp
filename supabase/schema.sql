-- =============================================================================
-- B.T. Shahani Navin Hind English Primary School — Pune (411042)
-- Normalized (3NF/BCNF) Supabase PostgreSQL Schema
-- Paste directly into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. CANONICAL LOOKUP TABLES (3NF Normalization)
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL CHECK (name IN ('Admin', 'Teacher', 'Parent'))
);

CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS designations (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS mediums (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS languages (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS streams (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS standards (
  id SERIAL PRIMARY KEY,
  std_number INT UNIQUE NOT NULL,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS divisions (
  id SERIAL PRIMARY KEY,
  standard_id INT NOT NULL REFERENCES standards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (standard_id, name)
);

CREATE TABLE IF NOT EXISTS academic_years (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS semesters (
  id SERIAL PRIMARY KEY,
  academic_year_id INT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  UNIQUE (academic_year_id, name)
);

CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  capacity INT DEFAULT 40
);

CREATE TABLE IF NOT EXISTS attendance_statuses (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS event_categories (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  db_event_type TEXT NOT NULL CHECK (db_event_type IN ('Holiday', 'Event', 'Exam'))
);

CREATE TABLE IF NOT EXISTS notification_channels (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL
);

-- 2. IDENTITY, RBAC, SESSIONS & INVITATIONS
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE,
  full_name TEXT NOT NULL,
  role_id INT NOT NULL REFERENCES roles(id),
  password_hash TEXT NOT NULL,
  phone TEXT DEFAULT '',
  department_id INT REFERENCES departments(id) ON DELETE SET NULL,
  designation_id INT REFERENCES designations(id) ON DELETE SET NULL,
  employee_id TEXT DEFAULT '',
  is_root_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  account_status TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active', 'Inactive', 'Suspended', 'Archived')),
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  token_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jti TEXT UNIQUE NOT NULL,
  device_label TEXT DEFAULT 'Web Browser',
  user_agent TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS account_invitations (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  invited_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sub_admin_module_permissions (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_name TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT FALSE,
  can_add BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (user_id, module_name)
);

-- 3. STUDENTS, PARENTS, ENROLLMENTS & HISTORY
CREATE TABLE IF NOT EXISTS secure_files (
  id BIGSERIAL PRIMARY KEY,
  stored_name TEXT UNIQUE NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL,
  entity_type TEXT DEFAULT 'general',
  entity_id BIGINT,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id BIGSERIAL PRIMARY KEY,
  reg_no TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  dob DATE,
  gender TEXT DEFAULT '',
  blood_group TEXT DEFAULT '',
  address TEXT DEFAULT '',
  emergency_contact TEXT DEFAULT '',
  previous_school TEXT DEFAULT '',
  admission_date DATE DEFAULT CURRENT_DATE,
  preferred_language_id INT REFERENCES languages(id),
  medium_id INT REFERENCES mediums(id),
  stream_id INT REFERENCES streams(id),
  photo_file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  apaar_id TEXT DEFAULT '',
  udise_pen TEXT DEFAULT '',
  aadhaar_last4 TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Transferred', 'Graduated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parent_students (
  parent_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent',
  PRIMARY KEY (parent_user_id, student_id)
);

CREATE TABLE IF NOT EXISTS student_enrollments (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INT NOT NULL REFERENCES academic_years(id),
  division_id INT NOT NULL REFERENCES divisions(id),
  roll_no INT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Transferred')),
  UNIQUE (student_id, academic_year_id)
);

CREATE TABLE IF NOT EXISTS student_documents (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  doc_type TEXT NOT NULL,
  doc_name TEXT DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_promotions_log (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  from_academic_year_id INT REFERENCES academic_years(id),
  to_academic_year_id INT REFERENCES academic_years(id),
  from_division_id INT REFERENCES divisions(id),
  to_division_id INT REFERENCES divisions(id),
  remarks TEXT DEFAULT '',
  performed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. STAFF & DUAL TEACHER ASSIGNMENTS (Subject Teacher + Class Teacher)
CREATE TABLE IF NOT EXISTS staff_profiles (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  employee_id TEXT DEFAULT '',
  department_id INT REFERENCES departments(id),
  designation_id INT REFERENCES designations(id),
  staff_category TEXT DEFAULT 'Teaching',
  qualification TEXT DEFAULT '',
  joining_date DATE,
  monthly_salary NUMERIC(12,2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id BIGSERIAL PRIMARY KEY,
  staff_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  status TEXT NOT NULL,
  check_in_time TEXT DEFAULT '',
  check_out_time TEXT DEFAULT '',
  break_minutes INT DEFAULT 0,
  working_minutes INT DEFAULT 0,
  is_late_arrival BOOLEAN DEFAULT FALSE,
  source TEXT DEFAULT 'Manual',
  remarks TEXT DEFAULT '',
  marked_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (staff_user_id, date)
);

CREATE TABLE IF NOT EXISTS staff_leaves (
  id BIGSERIAL PRIMARY KEY,
  staff_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_assignments (
  id BIGSERIAL PRIMARY KEY,
  teacher_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academic_year_id INT NOT NULL REFERENCES academic_years(id),
  division_id INT NOT NULL REFERENCES divisions(id),
  subject_id INT NOT NULL REFERENCES subjects(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS class_teacher_assignments (
  id BIGSERIAL PRIMARY KEY,
  academic_year_id INT NOT NULL REFERENCES academic_years(id),
  division_id INT NOT NULL REFERENCES divisions(id),
  teacher_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  remarks TEXT DEFAULT '',
  assigned_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS teacher_assignment_history (
  id BIGSERIAL PRIMARY KEY,
  assignment_type TEXT NOT NULL CHECK (assignment_type IN ('Subject Teacher', 'Class Teacher')),
  action TEXT NOT NULL CHECK (action IN ('Assigned', 'Replaced', 'Removed')),
  academic_year_id INT REFERENCES academic_years(id),
  division_id INT REFERENCES divisions(id),
  subject_id INT REFERENCES subjects(id),
  teacher_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  previous_teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  remarks TEXT DEFAULT '',
  performed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TIMETABLE, CALENDAR, STUDENT ATTENDANCE & LEAVES
CREATE TABLE IF NOT EXISTS timetables (
  id BIGSERIAL PRIMARY KEY,
  academic_year_id INT NOT NULL REFERENCES academic_years(id),
  semester_id INT REFERENCES semesters(id) ON DELETE SET NULL,
  division_id INT NOT NULL REFERENCES divisions(id),
  subject_id INT NOT NULL REFERENCES subjects(id),
  teacher_user_id BIGINT NOT NULL REFERENCES users(id),
  room_id INT REFERENCES rooms(id) ON DELETE SET NULL,
  day_of_week TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS school_events (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  event_category_id INT REFERENCES event_categories(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('Holiday', 'Event', 'Exam')),
  event_date DATE NOT NULL,
  end_date DATE,
  description TEXT DEFAULT '',
  location TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Published',
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  division_id INT NOT NULL REFERENCES divisions(id),
  date DATE NOT NULL,
  status_id INT NOT NULL REFERENCES attendance_statuses(id),
  remarks TEXT DEFAULT '',
  is_submitted BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ,
  marked_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (student_id, date)
);

CREATE TABLE IF NOT EXISTS student_leaves (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  leave_date DATE NOT NULL,
  end_date DATE,
  reason TEXT NOT NULL,
  attachment_file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  review_note TEXT DEFAULT '',
  requested_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS low_attendance_warnings (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  attendance_pct NUMERIC(5,2) NOT NULL,
  threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 75,
  message TEXT NOT NULL,
  acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_at TIMESTAMPTZ,
  sent_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. HOMEWORK, STANDALONE QUIZZES, EXAMS & TOPPERS
CREATE TABLE IF NOT EXISTS homework (
  id BIGSERIAL PRIMARY KEY,
  academic_year_id INT REFERENCES academic_years(id),
  division_id INT NOT NULL REFERENCES divisions(id),
  subject_id INT NOT NULL REFERENCES subjects(id),
  teacher_user_id BIGINT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  instructions TEXT DEFAULT '',
  homework_type TEXT DEFAULT 'Written work',
  assigned_date DATE DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  max_marks NUMERIC(6,2) DEFAULT 0,
  difficulty TEXT DEFAULT 'Medium',
  allow_file_submission BOOLEAN DEFAULT TRUE,
  file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS homework_questions (
  id BIGSERIAL PRIMARY KEY,
  homework_id BIGINT NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  marks NUMERIC(6,2) DEFAULT 0,
  sort_order INT DEFAULT 1
);

CREATE TABLE IF NOT EXISTS homework_submissions (
  id BIGSERIAL PRIMARY KEY,
  homework_id BIGINT NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  submission_text TEXT DEFAULT '',
  file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  teacher_feedback TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Submitted',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_quizzes (
  id BIGSERIAL PRIMARY KEY,
  teacher_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  division_id INT REFERENCES divisions(id),
  subject_id INT REFERENCES subjects(id),
  total_marks NUMERIC(6,2) DEFAULT 0,
  timer_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  duration_minutes INT DEFAULT 0,
  allow_retakes BOOLEAN NOT NULL DEFAULT FALSE,
  due_at DATE,
  status TEXT NOT NULL DEFAULT 'Draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_quiz_questions (
  id BIGSERIAL PRIMARY KEY,
  quiz_id BIGINT NOT NULL REFERENCES teacher_quizzes(id) ON DELETE CASCADE,
  question_type TEXT NOT NULL,
  question_text TEXT NOT NULL,
  options_json JSONB DEFAULT '[]'::jsonb,
  correct_answer TEXT DEFAULT '',
  marks NUMERIC(6,2) DEFAULT 1,
  sort_order INT DEFAULT 1
);

CREATE TABLE IF NOT EXISTS teacher_quiz_assignments (
  id BIGSERIAL PRIMARY KEY,
  quiz_id BIGINT NOT NULL REFERENCES teacher_quizzes(id) ON DELETE CASCADE,
  assignment_mode TEXT NOT NULL CHECK (assignment_mode IN ('class', 'students')),
  division_id INT REFERENCES divisions(id) ON DELETE CASCADE,
  student_id BIGINT REFERENCES students(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_quiz_submissions (
  id BIGSERIAL PRIMARY KEY,
  quiz_id BIGINT NOT NULL REFERENCES teacher_quizzes(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  auto_marks NUMERIC(6,2) DEFAULT 0,
  manual_marks NUMERIC(6,2) DEFAULT 0,
  total_marks NUMERIC(6,2) DEFAULT 0,
  percentage NUMERIC(5,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Submitted',
  teacher_comment TEXT DEFAULT '',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exams (
  id BIGSERIAL PRIMARY KEY,
  academic_year_id INT REFERENCES academic_years(id),
  name TEXT NOT NULL,
  start_date DATE
);

CREATE TABLE IF NOT EXISTS exam_marks (
  id BIGSERIAL PRIMARY KEY,
  exam_id BIGINT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INT NOT NULL REFERENCES subjects(id),
  marks_obtained NUMERIC(6,2) NOT NULL,
  max_marks NUMERIC(6,2) NOT NULL,
  min_pass_marks NUMERIC(6,2) DEFAULT 35,
  recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS topper_records (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INT REFERENCES academic_years(id),
  division_id INT REFERENCES divisions(id),
  category TEXT NOT NULL,
  rank_no INT NOT NULL DEFAULT 1,
  percentage NUMERIC(5,2) DEFAULT 0,
  description TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  parent_consent BOOLEAN NOT NULL DEFAULT FALSE,
  review_status TEXT NOT NULL DEFAULT 'Pending' CHECK (review_status IN ('Pending', 'Approved', 'Archived')),
  is_published_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PUBLIC WEBSITE CMS, NOTIFICATIONS & AUDIT
CREATE TABLE IF NOT EXISTS website_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS website_banners (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  cta_text TEXT DEFAULT 'Apply for Admission',
  image_url TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT DEFAULT 1
);

CREATE TABLE IF NOT EXISTS website_announcements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  category TEXT DEFAULT 'Announcement',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS website_enquiries (
  id BIGSERIAL PRIMARY KEY,
  ref_no TEXT UNIQUE NOT NULL,
  student_name TEXT NOT NULL,
  parent_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  standard_label TEXT DEFAULT 'Standard 1',
  message TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_notifications (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT REFERENCES school_events(id) ON DELETE SET NULL,
  recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notif_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id BIGINT,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_enroll_div ON student_enrollments(division_id, status);
CREATE INDEX IF NOT EXISTS idx_att_div_date ON attendance(division_id, date);
CREATE INDEX IF NOT EXISTS idx_att_stu ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_ta_teacher ON teacher_assignments(teacher_user_id, academic_year_id);
CREATE INDEX IF NOT EXISTS idx_cta_div ON class_teacher_assignments(division_id, academic_year_id);
CREATE INDEX IF NOT EXISTS idx_notif_rec ON platform_notifications(recipient_user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at DESC);

-- 9. SEED ESSENTIAL REFERENCE ROWS
INSERT INTO roles (name) VALUES ('Admin'), ('Teacher'), ('Parent') ON CONFLICT (name) DO NOTHING;
INSERT INTO mediums (name) VALUES ('English'), ('Marathi'), ('Semi-English') ON CONFLICT (name) DO NOTHING;
INSERT INTO languages (code, name) VALUES ('en', 'English'), ('mr', 'Marathi'), ('hi', 'Hindi') ON CONFLICT (code) DO NOTHING;
INSERT INTO attendance_statuses (name) VALUES ('Present'), ('Absent'), ('Late'), ('Half-day'), ('Approved Leave') ON CONFLICT (name) DO NOTHING;
INSERT INTO website_settings (key, value) VALUES
  ('school_name', 'B.T. Shahani Navin Hind English Primary School'),
  ('standards_offered', 'Co-educational English-Medium Primary School (Classes 1–7)'),
  ('mediums_offered', 'English Medium'),
  ('address', '774 Bhawani Peth / Harka Nagar, Rajewadi, Pune, Maharashtra 411042'),
  ('admission_status', 'Open'),
  ('academic_year', '2027–28')
ON CONFLICT (key) DO NOTHING;
