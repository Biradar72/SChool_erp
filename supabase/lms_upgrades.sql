-- =============================================================================
-- B.T. Shahani Navin Hind English Primary School — LMS Upgrades (PostgreSQL)
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (uses IF NOT EXISTS)
-- =============================================================================

-- 1. Digital Library & Chapter Resources (Notes, Worksheets, Videos per Chapter)
CREATE TABLE IF NOT EXISTS chapter_resources (
  id BIGSERIAL PRIMARY KEY,
  standard_id INT REFERENCES standards(id) ON DELETE SET NULL,
  subject_id INT REFERENCES subjects(id) ON DELETE SET NULL,
  chapter_title TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('Video', 'Notes', 'Worksheet', 'Summary', 'Interactive')),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  resource_url TEXT DEFAULT '',
  file_id BIGINT REFERENCES secure_files(id) ON DELETE SET NULL,
  tags TEXT DEFAULT '',
  is_high_yield BOOLEAN NOT NULL DEFAULT FALSE,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. AI-Generated Quiz Drafts (Teacher reviews & approves before publishing!)
CREATE TABLE IF NOT EXISTS ai_quiz_drafts (
  id BIGSERIAL PRIMARY KEY,
  teacher_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  standard_id INT REFERENCES standards(id) ON DELETE SET NULL,
  subject_id INT REFERENCES subjects(id) ON DELETE SET NULL,
  chapter_title TEXT NOT NULL,
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved', 'Discarded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chapter_res_sub ON chapter_resources(standard_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_ai_quiz_drafts_teacher ON ai_quiz_drafts(teacher_user_id, status);
