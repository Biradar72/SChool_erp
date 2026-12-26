-- Smart School AI — PostgreSQL Schema (Strict 3NF / BCNF / 4NF)
-- Ready to deploy directly onto PostgreSQL 15+ / Neon / RDS when hosting.

CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL CHECK (name IN ('Admin', 'Teacher', 'Parent'))
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  password_hash TEXT NOT NULL,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE education_stages (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  min_std INTEGER NOT NULL,
  max_std INTEGER NOT NULL
);

CREATE TABLE standards (
  id SERIAL PRIMARY KEY,
  std_number INTEGER UNIQUE NOT NULL CHECK (std_number BETWEEN 1 AND 12),
  label TEXT NOT NULL,
  stage_id INTEGER NOT NULL REFERENCES education_stages(id)
);

CREATE TABLE divisions (
  id SERIAL PRIMARY KEY,
  standard_id INTEGER NOT NULL REFERENCES standards(id),
  name TEXT NOT NULL,
  UNIQUE (standard_id, name)
);

CREATE TABLE mediums (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE streams (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE languages (id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT UNIQUE NOT NULL);
CREATE TABLE academic_years (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, start_date DATE NOT NULL, end_date DATE NOT NULL, is_active BOOLEAN NOT NULL DEFAULT FALSE);
CREATE TABLE subjects (id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT UNIQUE NOT NULL);
CREATE TABLE chapters (id SERIAL PRIMARY KEY, standard_id INTEGER NOT NULL REFERENCES standards(id), subject_id INTEGER NOT NULL REFERENCES subjects(id), title TEXT NOT NULL);
CREATE TABLE topics (id SERIAL PRIMARY KEY, chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE, title TEXT NOT NULL);
CREATE TABLE rooms (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, capacity INTEGER NOT NULL DEFAULT 40);

CREATE TABLE students (
  id SERIAL PRIMARY KEY,
  reg_no TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  dob DATE NOT NULL,
  gender TEXT,
  address TEXT DEFAULT '',
  emergency_contact TEXT DEFAULT '',
  previous_school TEXT DEFAULT '',
  admission_date DATE NOT NULL,
  preferred_language_id INTEGER NOT NULL REFERENCES languages(id),
  medium_id INTEGER NOT NULL REFERENCES mediums(id),
  stream_id INTEGER NOT NULL REFERENCES streams(id),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Promoted','Transferred','Left'))
);

CREATE TABLE student_enrollments (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
  division_id INTEGER NOT NULL REFERENCES divisions(id),
  roll_no INTEGER,
  status TEXT NOT NULL DEFAULT 'Active',
  UNIQUE (student_id, academic_year_id)
);

CREATE TABLE parent_students (
  parent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Guardian',
  PRIMARY KEY (parent_user_id, student_id)
);

CREATE TABLE learning_items (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('News', 'GK Question')),
  standard_id INTEGER NOT NULL REFERENCES standards(id),
  language_id INTEGER NOT NULL REFERENCES languages(id),
  body TEXT,
  source TEXT,
  news_date DATE,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INTEGER NOT NULL REFERENCES users(id),
  approved_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE learning_item_options (
  id SERIAL PRIMARY KEY,
  learning_item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE abacus_levels (
  id SERIAL PRIMARY KEY,
  level_no INTEGER UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  mode TEXT NOT NULL
);

CREATE TABLE abacus_attempts (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  level_id INTEGER NOT NULL REFERENCES abacus_levels(id),
  questions_attempted INTEGER NOT NULL,
  correct_answers INTEGER NOT NULL,
  incorrect_answers INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Section 10: PostgreSQL Row-Level Security (RLS)
-- Enforces family isolation at the database engine level.
-- ============================================================
CREATE TABLE parental_consents (
  id SERIAL PRIMARY KEY,
  parent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  consent_ai_learning BOOLEAN NOT NULL DEFAULT FALSE,
  consent_voice_transient BOOLEAN NOT NULL DEFAULT FALSE,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parent_user_id, student_id)
);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE abacus_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE parental_consents ENABLE ROW LEVEL SECURITY;

-- Example RLS policy using session setting `app.current_user_id`
CREATE POLICY parent_read_own_children ON students
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM parent_students ps
      WHERE ps.student_id = students.id
        AND ps.parent_user_id = NULLIF(current_setting('app.current_user_id', true), '')::INT
    )
  );

CREATE POLICY parent_read_own_abacus ON abacus_attempts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM parent_students ps
      WHERE ps.student_id = abacus_attempts.student_id
        AND ps.parent_user_id = NULLIF(current_setting('app.current_user_id', true), '')::INT
    )
  );

-- ============================================================
-- Product & Build Plan Additions: Multi-School, Daily Lessons,
-- Spaced Smart Revision (1-3-7 days), and Mistake Reporting
-- ============================================================
CREATE TABLE schools (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  board TEXT NOT NULL DEFAULT 'Maharashtra State Board',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN school_id INTEGER NOT NULL DEFAULT 1 REFERENCES schools(id);
ALTER TABLE students ADD COLUMN school_id INTEGER NOT NULL DEFAULT 1 REFERENCES schools(id);

CREATE TABLE daily_lessons (
  id SERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES schools(id),
  standard_number INTEGER NOT NULL,
  day_number INTEGER NOT NULL,
  subject TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 5,
  story_en TEXT NOT NULL,
  story_mr TEXT NOT NULL,
  story_hi TEXT NOT NULL,
  vedic_tip TEXT NOT NULL DEFAULT '',
  writing_prompt TEXT NOT NULL DEFAULT '',
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  published_at DATE DEFAULT CURRENT_DATE,
  UNIQUE (school_id, standard_number, day_number)
);

CREATE TABLE revision_queue (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
  stage_days INTEGER NOT NULL DEFAULT 1,
  next_due_date DATE NOT NULL,
  distinct_correct_days INTEGER NOT NULL DEFAULT 0,
  last_correct_date DATE,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'strong'))
);

CREATE TABLE content_reports (
  id SERIAL PRIMARY KEY,
  lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
  reported_by INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Fixed', 'Dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
