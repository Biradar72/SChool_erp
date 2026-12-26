-- =============================================================================
-- B.T. Shahani Navin Hind English Primary School — Student LMS Progress Tables
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (uses IF NOT EXISTS and ON CONFLICT DO NOTHING)
-- =============================================================================

-- 1. Abacus Levels (lookup referenced by abacus_attempts)
CREATE TABLE IF NOT EXISTS abacus_levels (
  id SERIAL PRIMARY KEY,
  level_no INT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  mode TEXT NOT NULL
);

INSERT INTO abacus_levels (level_no, title, description, mode) VALUES
  (1, 'Abacus Introduction', 'Explore upper (5) and lower (1) beads.', 'recognize'),
  (2, 'Understanding Numbers', 'Represent 2- and 3-digit numbers on rods.', 'recognize'),
  (3, 'Single-digit Addition', 'Build fluency with 1–9 addition.', 'add1'),
  (4, 'Single-digit Subtraction', 'Build fluency with 1–9 subtraction.', 'sub1'),
  (5, 'Multi-digit Calculations', '2-digit addition & subtraction.', 'multi'),
  (6, 'Multiplication', 'Fast times-table calculation drills.', 'mul'),
  (7, 'Division', 'Clean integer division practice.', 'div'),
  (8, 'Mental Abacus', 'Visualise beads mentally without touching rods.', 'mental')
ON CONFLICT (level_no) DO NOTHING;

-- 2. Abacus Attempts
CREATE TABLE IF NOT EXISTS abacus_attempts (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  level_id INT NOT NULL REFERENCES abacus_levels(id),
  questions_attempted INT NOT NULL,
  correct_answers INT NOT NULL,
  incorrect_answers INT NOT NULL,
  duration_seconds INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Vedic Maths Progress
CREATE TABLE IF NOT EXISTS vedic_progress (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  method_key TEXT NOT NULL,
  attempted INT NOT NULL DEFAULT 0,
  correct INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, method_key)
);

-- 4. Brain Gym Scores
CREATE TABLE IF NOT EXISTS brain_gym_scores (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  activity_key TEXT NOT NULL,
  stage_group TEXT NOT NULL,
  score INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Overall Learning Progress Summary (per student)
CREATE TABLE IF NOT EXISTS learning_progress (
  student_id BIGINT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  maths_stars INT NOT NULL DEFAULT 0,
  gk_correct INT NOT NULL DEFAULT 0,
  writing_draft TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Reading & Writing Submissions
CREATE TABLE IF NOT EXISTS writing_submissions (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  language_id INT NOT NULL REFERENCES languages(id),
  prompt TEXT NOT NULL,
  content TEXT NOT NULL,
  word_count INT NOT NULL,
  teacher_feedback TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. AI Friendly Teacher Conversation History
CREATE TABLE IF NOT EXISTS ai_teacher_history (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  character_key TEXT NOT NULL,
  topic_query TEXT NOT NULL,
  sources_used INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes (fast Student & Teacher progress queries)
CREATE INDEX IF NOT EXISTS idx_abacus_attempts_student ON abacus_attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_vedic_progress_student ON vedic_progress(student_id);
CREATE INDEX IF NOT EXISTS idx_brain_gym_student ON brain_gym_scores(student_id);
CREATE INDEX IF NOT EXISTS idx_writing_subs_student ON writing_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_ai_teacher_hist_student ON ai_teacher_history(student_id);
