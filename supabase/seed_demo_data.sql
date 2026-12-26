-- =============================================================================
-- B.T. Shahani Navin Hind English Primary School — Demo Seed Data (PostgreSQL)
-- Paste into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (uses ON CONFLICT DO NOTHING where applicable)
-- =============================================================================

-- 1. Academic Years & Semesters
INSERT INTO academic_years (name, start_date, end_date, is_active) VALUES
  ('2026-27', '2026-06-15', '2027-04-30', TRUE),
  ('2027-28', '2027-06-15', '2028-04-30', FALSE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO semesters (academic_year_id, name, start_date, end_date)
SELECT id, 'Semester 1', '2026-06-15', '2026-10-31' FROM academic_years WHERE name = '2026-27'
ON CONFLICT DO NOTHING;

INSERT INTO semesters (academic_year_id, name, start_date, end_date)
SELECT id, 'Semester 2', '2026-11-01', '2027-04-30' FROM academic_years WHERE name = '2026-27'
ON CONFLICT DO NOTHING;

-- 2. Standards (Classes 1–7) & Divisions (A, B)
INSERT INTO standards (std_number, label) VALUES
  (1, 'Standard 1'), (2, 'Standard 2'), (3, 'Standard 3'), (4, 'Standard 4'),
  (5, 'Standard 5'), (6, 'Standard 6'), (7, 'Standard 7')
ON CONFLICT (std_number) DO NOTHING;

INSERT INTO divisions (standard_id, name)
SELECT s.id, d.name FROM standards s
CROSS JOIN (VALUES ('A'), ('B')) AS d(name)
ON CONFLICT (standard_id, name) DO NOTHING;

-- 3. Subjects & Classrooms
INSERT INTO subjects (code, name) VALUES
  ('MATH', 'Mathematics'),
  ('ENG', 'English'),
  ('SCI', 'Science'),
  ('MAR', 'Marathi'),
  ('HIN', 'Hindi'),
  ('EVS', 'Environmental Studies'),
  ('COMP', 'Computer Science'),
  ('GK', 'General Knowledge')
ON CONFLICT (code) DO NOTHING;

INSERT INTO rooms (name, capacity) VALUES
  ('Room 101', 40), ('Room 102', 40), ('Room 103', 40), ('Room 104', 40),
  ('Room 201', 40), ('Room 202', 40), ('Computer Lab', 35), ('Science Lab', 35)
ON CONFLICT (name) DO NOTHING;

-- 4. Departments & Designations
INSERT INTO departments (name, description) VALUES
  ('Teaching Staff', 'Primary school faculty (Classes 1–7)'),
  ('Administration', 'School office & administration')
ON CONFLICT (name) DO NOTHING;

INSERT INTO designations (name) VALUES
  ('Class Teacher'), ('Subject Teacher'), ('Senior Teacher')
ON CONFLICT (name) DO NOTHING;

-- 5. Sample Teachers (5 teachers) — note: placeholder password_hash; invite/reset before real login!
INSERT INTO users (email, full_name, role_id, password_hash, phone, employee_id, is_active)
SELECT v.email, v.full_name, r.id, 'DEMO_RESET_BEFORE_LOGIN', v.phone, v.emp_id, TRUE
FROM (VALUES
  ('ananya.deshmukh@btshahani.edu.in', 'Ananya Deshmukh', '9822000101', 'EMP-001'),
  ('rohan.kulkarni@btshahani.edu.in', 'Rohan Kulkarni', '9822000102', 'EMP-002'),
  ('meera.joshi@btshahani.edu.in', 'Meera Joshi', '9822000103', 'EMP-003'),
  ('sneha.patil@btshahani.edu.in', 'Sneha Patil', '9822000104', 'EMP-004'),
  ('vikram.sawant@btshahani.edu.in', 'Vikram Sawant', '9822000105', 'EMP-005')
) AS v(email, full_name, phone, emp_id)
JOIN roles r ON r.name = 'Teacher'
ON CONFLICT (email) DO NOTHING;

INSERT INTO staff_profiles (user_id, employee_id, staff_category, qualification, joining_date, monthly_salary)
SELECT u.id, u.employee_id, 'Teaching', 'B.Ed., D.Ed.', '2024-06-15', 32000
FROM users u JOIN roles r ON r.id = u.role_id
WHERE r.name = 'Teacher'
ON CONFLICT (user_id) DO NOTHING;

-- 6. Sample Parents (including 1 parent with 5 children!)
INSERT INTO users (email, full_name, role_id, password_hash, phone, is_active)
SELECT v.email, v.full_name, r.id, 'DEMO_RESET_BEFORE_LOGIN', v.phone, TRUE
FROM (VALUES
  ('rajesh.sharma.parent@btshahani.edu.in', 'Rajesh Sharma (5 Children)', '9823001001'),
  ('priya.desai.parent@btshahani.edu.in', 'Priya Desai (2 Children)', '9823001002'),
  ('amit.more.parent@btshahani.edu.in', 'Amit More (1 Child)', '9823001003')
) AS v(email, full_name, phone)
JOIN roles r ON r.name = 'Parent'
ON CONFLICT (email) DO NOTHING;

-- 7. Sample Students (8 students: 5 siblings for Rajesh Sharma + 2 for Priya Desai + 1 for Amit More)
INSERT INTO students (reg_no, full_name, dob, gender, address, emergency_contact, preferred_language_id, medium_id, status)
SELECT v.reg_no, v.full_name, v.dob::date, v.gender, '774 Bhawani Peth, Pune 411042', v.phone, l.id, m.id, 'Active'
FROM (VALUES
  ('BTS-2026-001', 'Aarav Sharma',  '2020-03-14', 'Male',   '9823001001'),
  ('BTS-2026-002', 'Diya Sharma',   '2019-07-22', 'Female', '9823001001'),
  ('BTS-2026-003', 'Kabir Sharma',  '2018-01-10', 'Male',   '9823001001'),
  ('BTS-2026-004', 'Anika Sharma',  '2017-11-05', 'Female', '9823001001'),
  ('BTS-2026-005', 'Vihaan Sharma', '2016-05-19', 'Male',   '9823001001'),
  ('BTS-2026-006', 'Saanvi Desai',  '2018-09-02', 'Female', '9823001002'),
  ('BTS-2026-007', 'Rohan Desai',   '2015-12-28', 'Male',   '9823001002'),
  ('BTS-2026-008', 'Tanvi More',    '2016-04-11', 'Female', '9823001003')
) AS v(reg_no, full_name, dob, gender, phone)
JOIN languages l ON l.code = 'en'
JOIN mediums m ON m.name = 'English'
ON CONFLICT (reg_no) DO NOTHING;

-- Link ALL 5 Sharma children to Rajesh Sharma
INSERT INTO parent_students (parent_user_id, student_id, relationship)
SELECT u.id, s.id, 'Father'
FROM users u, students s
WHERE u.email = 'rajesh.sharma.parent@btshahani.edu.in'
  AND s.reg_no IN ('BTS-2026-001', 'BTS-2026-002', 'BTS-2026-003', 'BTS-2026-004', 'BTS-2026-005')
ON CONFLICT DO NOTHING;

-- Link 2 Desai children to Priya Desai
INSERT INTO parent_students (parent_user_id, student_id, relationship)
SELECT u.id, s.id, 'Mother'
FROM users u, students s
WHERE u.email = 'priya.desai.parent@btshahani.edu.in'
  AND s.reg_no IN ('BTS-2026-006', 'BTS-2026-007')
ON CONFLICT DO NOTHING;

-- Link 1 More child to Amit More
INSERT INTO parent_students (parent_user_id, student_id, relationship)
SELECT u.id, s.id, 'Father'
FROM users u, students s
WHERE u.email = 'amit.more.parent@btshahani.edu.in'
  AND s.reg_no = 'BTS-2026-008'
ON CONFLICT DO NOTHING;

-- 8. Enroll Students into Classes 1–6 (Active 2026-27)
INSERT INTO student_enrollments (student_id, academic_year_id, division_id, roll_no, status)
SELECT s.id, ay.id, d.id, v.roll_no, 'Active'
FROM (VALUES
  ('BTS-2026-001', 1, 'A', 1),
  ('BTS-2026-002', 2, 'A', 1),
  ('BTS-2026-003', 3, 'A', 1),
  ('BTS-2026-004', 4, 'A', 1),
  ('BTS-2026-005', 5, 'A', 1),
  ('BTS-2026-006', 3, 'A', 2),
  ('BTS-2026-007', 6, 'A', 1),
  ('BTS-2026-008', 5, 'A', 2)
) AS v(reg_no, std_num, div_name, roll_no)
JOIN students s ON s.reg_no = v.reg_no
JOIN academic_years ay ON ay.name = '2026-27'
JOIN standards st ON st.std_number = v.std_num
JOIN divisions d ON d.standard_id = st.id AND d.name = v.div_name
ON CONFLICT (student_id, academic_year_id) DO NOTHING;

-- 9. Dual Teacher Assignments (Class Teacher + Subject Teacher)
INSERT INTO class_teacher_assignments (academic_year_id, division_id, teacher_user_id, is_active, remarks)
SELECT ay.id, d.id, u.id, TRUE, 'Primary Class In-charge 2026-27'
FROM (VALUES
  ('ananya.deshmukh@btshahani.edu.in', 5, 'A'),
  ('rohan.kulkarni@btshahani.edu.in',  3, 'A'),
  ('meera.joshi@btshahani.edu.in',     1, 'A')
) AS v(email, std_num, div_name)
JOIN users u ON u.email = v.email
JOIN academic_years ay ON ay.name = '2026-27'
JOIN standards st ON st.std_number = v.std_num
JOIN divisions d ON d.standard_id = st.id AND d.name = v.div_name;

INSERT INTO teacher_assignments (teacher_user_id, academic_year_id, division_id, subject_id, is_active)
SELECT u.id, ay.id, d.id, sub.id, TRUE
FROM (VALUES
  ('ananya.deshmukh@btshahani.edu.in', 5, 'A', 'MATH'),
  ('ananya.deshmukh@btshahani.edu.in', 6, 'A', 'MATH'),
  ('rohan.kulkarni@btshahani.edu.in',  3, 'A', 'SCI'),
  ('meera.joshi@btshahani.edu.in',     1, 'A', 'ENG'),
  ('sneha.patil@btshahani.edu.in',     4, 'A', 'MAR'),
  ('vikram.sawant@btshahani.edu.in',   5, 'A', 'COMP')
) AS v(email, std_num, div_name, sub_code)
JOIN users u ON u.email = v.email
JOIN academic_years ay ON ay.name = '2026-27'
JOIN standards st ON st.std_number = v.std_num
JOIN divisions d ON d.standard_id = st.id AND d.name = v.div_name
JOIN subjects sub ON sub.code = v.sub_code;

-- 10. Quick Verification Summary
SELECT
  (SELECT COUNT(*) FROM users WHERE role_id = (SELECT id FROM roles WHERE name='Teacher')) AS total_teachers,
  (SELECT COUNT(*) FROM users WHERE role_id = (SELECT id FROM roles WHERE name='Parent')) AS total_parents,
  (SELECT COUNT(*) FROM students) AS total_students,
  (SELECT COUNT(*) FROM parent_students WHERE parent_user_id = (SELECT id FROM users WHERE email = 'rajesh.sharma.parent@btshahani.edu.in')) AS sharma_children_count;
