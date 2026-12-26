-- =============================================================================
-- B.T. Shahani Navin Hind English Primary School — Demo Login Accounts (PostgreSQL)
-- Matches the 4 demo buttons shown on the Login page (frontend/src/pages/Login.jsx)
-- Paste into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (uses ON CONFLICT (email) DO UPDATE)
-- =============================================================================

-- Ensure the 3 roles exist
INSERT INTO roles (name) VALUES ('Admin'), ('Teacher'), ('Parent')
ON CONFLICT (name) DO NOTHING;

-- 1. Root Admin: root@school.local / RootAdmin@123
INSERT INTO users (email, username, full_name, role_id, password_hash, phone, is_root_admin, is_active, account_status)
SELECT
  'root@school.local',
  'rootadmin',
  'System Root Admin',
  r.id,
  '2912db87e0f88c2a0394c715bcf89acb:55db77a8fb892ac79756d653369ff98be1548a1a9425de9c24d49391403aa5fe55024cd30a93557c9613e636f0e4f54f5df71bcb0caefe5a10d27517e36b9588',
  '9820000001',
  TRUE,
  TRUE,
  'Active'
FROM roles r WHERE r.name = 'Admin'
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  is_root_admin = TRUE,
  is_active = TRUE,
  account_status = 'Active';

-- 2. Sub Admin: admin@school.local / Admin@123
INSERT INTO users (email, username, full_name, role_id, password_hash, phone, is_root_admin, is_active, account_status)
SELECT
  'admin@school.local',
  'subadmin',
  'School Sub Admin',
  r.id,
  '6d0d32f8f2a8b485cc4b6e7e1dc946eb:3d06f2c41b17baace4d1e31bf83f6be1994db4e6b493fb2ca5f18eeb488d9d14327cbfb19db32436e91f093091c9aea9ae9bd14c6a4aba1779ee499a6b8be3db',
  '9820000002',
  FALSE,
  TRUE,
  'Active'
FROM roles r WHERE r.name = 'Admin'
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  is_root_admin = FALSE,
  is_active = TRUE,
  account_status = 'Active';

-- 3. Teacher: teacher@school.local / Teacher@123
INSERT INTO users (email, username, full_name, role_id, password_hash, phone, is_root_admin, is_active, account_status)
SELECT
  'teacher@school.local',
  'demoteacher',
  'Ananya Deshmukh',
  r.id,
  'ec84a94d87e385ec61e80b8633f25d64:c7918a03a241bcd17db5fb0d02849f54909db172b7a11d30c31995a45c657a20ea74ef2ad242a920db370333d2993f4ae486f747134619036f84feacf048faa4',
  '9820000003',
  FALSE,
  TRUE,
  'Active'
FROM roles r WHERE r.name = 'Teacher'
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  is_active = TRUE,
  account_status = 'Active';

-- 4. Parent (2 kids): parent@school.local / Parent@123
INSERT INTO users (email, username, full_name, role_id, password_hash, phone, is_root_admin, is_active, account_status)
SELECT
  'parent@school.local',
  'demoparent',
  'Priya Kulkarni',
  r.id,
  '58071fbecc0d913cad1ea1d9d4aac128:5c1efaf761e242af1f8c65194a123efbf088dc56d801ed9d2e84507f66f8c8eb08a28a3985acd81080f349c97660b5bd3693e2f48f30b39b8a4111b280f8d1a0',
  '9820000004',
  FALSE,
  TRUE,
  'Active'
FROM roles r WHERE r.name = 'Parent'
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  is_active = TRUE,
  account_status = 'Active';

-- Link first 2 active students to parent@school.local so "Open Child Learning Space" shows immediately
INSERT INTO parent_students (parent_user_id, student_id, relationship)
SELECT u.id, s.id, 'Mother'
FROM users u
CROSS JOIN (SELECT id FROM students WHERE status = 'Active' ORDER BY id LIMIT 2) s
WHERE u.email = 'parent@school.local'
ON CONFLICT (parent_user_id, student_id) DO NOTHING;
