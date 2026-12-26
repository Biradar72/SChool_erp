import { db } from './db.js'

export function initExtras() {
  db.exec(`
    -- Transport Module (routes, vehicles, student assignments)
    CREATE TABLE IF NOT EXISTS transport_vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_no TEXT UNIQUE NOT NULL,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 30
    );

    CREATE TABLE IF NOT EXISTS transport_routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_name TEXT UNIQUE NOT NULL,
      stops TEXT NOT NULL,
      vehicle_id INTEGER REFERENCES transport_vehicles(id) ON DELETE SET NULL,
      monthly_fee REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS student_transport (
      student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
      route_id INTEGER NOT NULL REFERENCES transport_routes(id) ON DELETE CASCADE,
      pickup_stop TEXT NOT NULL
    );

    -- Library Module (books & issue/return records)
    CREATE TABLE IF NOT EXISTS library_books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT UNIQUE,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      total_copies INTEGER NOT NULL DEFAULT 1,
      available_copies INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS library_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      issued_at TEXT DEFAULT (date('now')),
      due_date TEXT NOT NULL,
      returned_at TEXT,
      status TEXT NOT NULL CHECK(status IN ('Issued', 'Returned')) DEFAULT 'Issued'
    );

    -- Teacher & Staff Attendance
    CREATE TABLE IF NOT EXISTS staff_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late', 'Half-day', 'Approved Leave')),
      marked_by INTEGER NOT NULL REFERENCES users(id),
      UNIQUE(staff_user_id, date)
    );

    -- Attendance Correction Requests (requires Admin approval!)
    CREATE TABLE IF NOT EXISTS attendance_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_id INTEGER NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
      requested_status_id INTEGER NOT NULL REFERENCES attendance_statuses(id),
      reason TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Rejected')) DEFAULT 'Pending',
      requested_by INTEGER NOT NULL REFERENCES users(id),
      reviewed_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );
  `)

  // Configurable Secondary (SSC 9–10) & Higher Secondary (HSC 11–12) exam types
  const addExamType = db.prepare('INSERT OR IGNORE INTO exam_types (name) VALUES (?)')
  for (const et of ['Preliminary Examination', 'Internal Assessment', 'HSC Preparation Test', 'Half-Yearly Examination', 'Project Assessment']) {
    addExamType.run(et)
  }

  // Ensure all 8 fee categories exist
  const addFeeCat = db.prepare('INSERT OR IGNORE INTO fee_categories (name) VALUES (?)')
  for (const fc of ['Term Fees', 'Laboratory Fees']) addFeeCat.run(fc)

  // School Expenses & Accounting (Admin-only financial module!)
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      expense_date TEXT NOT NULL,
      recorded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- AI Syllabus Completion Tracker (teacher marks chapters completed)
    CREATE TABLE IF NOT EXISTS syllabus_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
      is_completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      updated_by INTEGER REFERENCES users(id),
      UNIQUE(chapter_id, academic_year_id)
    );

    -- Complaints & Feedback System
    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submitted_by INTEGER NOT NULL REFERENCES users(id),
      student_id INTEGER REFERENCES students(id),
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Open', 'In Progress', 'Resolved')) DEFAULT 'Open',
      admin_response TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- School Inventory Management
    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'pcs'
    );

    -- Maharashtra State Board & Compliance (UDISE+, APAAR consent notes)
    CREATE TABLE IF NOT EXISTS school_compliance (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)

  // Stream subjects for HSC (Science, Commerce, Arts)
  const addSubStream = db.prepare('INSERT OR IGNORE INTO subjects (code, name) VALUES (?, ?)')
  for (const [code, name] of [
    ['PHY', 'Physics'],
    ['CHEM', 'Chemistry'],
    ['BIO', 'Biology'],
    ['ACC', 'Accountancy'],
    ['ECON', 'Economics'],
  ]) addSubStream.run(code, name)

  const setComp = db.prepare('INSERT OR IGNORE INTO school_compliance (key, value) VALUES (?, ?)')
  setComp.run('udise_code', '27250000000 (placeholder — update with school UDISE+ code)')
  setComp.run('apaar_note', 'APAAR ID collected only with verifiable parental consent.')
  setComp.run('mahahsscboard_url', 'https://mahahsscboard.in/Syllabus_SSC_HSC2023.pdf')
  setComp.run('board_rules_url', 'https://www.mahahsscboard.in/rules.pdf')
  setComp.run('apaar_portal_url', 'https://apaar.education.gov.in/')

  if (db.prepare('SELECT COUNT(*) AS c FROM inventory_items').get().c === 0) {
    db.prepare("INSERT INTO inventory_items (category, item_name, quantity, unit) VALUES ('Stationery', 'Whiteboard Markers', 48, 'pcs')").run()
    db.prepare("INSERT INTO inventory_items (category, item_name, quantity, unit) VALUES ('Laboratory', 'Microscopes', 12, 'units')").run()
    db.prepare("INSERT INTO inventory_items (category, item_name, quantity, unit) VALUES ('Sports', 'Cricket Kits', 6, 'sets')").run()
  }
  if (db.prepare('SELECT COUNT(*) AS c FROM school_expenses').get().c === 0) {
    const adminId = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' LIMIT 1").get()?.id
    if (adminId) {
      db.prepare("INSERT INTO school_expenses (category, description, amount, expense_date, recorded_by) VALUES ('Utilities', 'Electricity & Internet — December', 4800, '2026-12-20', ?)").run(adminId)
      db.prepare("INSERT INTO school_expenses (category, description, amount, expense_date, recorded_by) VALUES ('Library', 'New Marathi & Science textbooks', 3200, '2026-12-22', ?)").run(adminId)
    }
  }

  // Ensure Maharashtra State Board Primary (1–5) & Upper Primary (6–8) subjects exist
  const addSub = db.prepare('INSERT OR IGNORE INTO subjects (code, name) VALUES (?, ?)')
  for (const [code, name] of [
    ['EVS', 'Environmental Studies'],
    ['HIST', 'History and Civics'],
    ['GEO', 'Geography'],
    ['ACT', 'Activity-based Learning'],
  ]) addSub.run(code, name)

  // Seed Transport
  if (db.prepare('SELECT COUNT(*) AS c FROM transport_vehicles').get().c === 0) {
    const v1 = db.prepare("INSERT INTO transport_vehicles (vehicle_no, driver_name, driver_phone, capacity) VALUES ('MH-12-AB-1042', 'Suresh Pawar', '9822001122', 32)").run().lastInsertRowid
    const v2 = db.prepare("INSERT INTO transport_vehicles (vehicle_no, driver_name, driver_phone, capacity) VALUES ('MH-12-CD-2088', 'Ganesh Shinde', '9822003344', 28)").run().lastInsertRowid
    const r1 = db.prepare("INSERT INTO transport_routes (route_name, stops, vehicle_id, monthly_fee) VALUES ('Route 1 — Kothrud', 'Kothrud Depot → Karve Statue → School', ?, 900)").run(v1).lastInsertRowid
    db.prepare("INSERT INTO transport_routes (route_name, stops, vehicle_id, monthly_fee) VALUES ('Route 2 — Baner', 'Baner Phata → Aundh → School', ?, 1100)").run(v2)
    const stu1 = db.prepare('SELECT id FROM students ORDER BY id LIMIT 1').get()?.id
    if (stu1) {
      db.prepare("INSERT OR IGNORE INTO student_transport (student_id, route_id, pickup_stop) VALUES (?, ?, 'Karve Statue')").run(stu1, r1)
    }
  }

  // Seed Library
  if (db.prepare('SELECT COUNT(*) AS c FROM library_books').get().c === 0) {
    const b1 = db.prepare("INSERT INTO library_books (isbn, title, author, category, total_copies, available_copies) VALUES ('978-81-001', 'Maharashtra Board Maths Std 5', 'Balbharati', 'Textbook', 15, 14)").run().lastInsertRowid
    db.prepare("INSERT INTO library_books (isbn, title, author, category, total_copies, available_copies) VALUES ('978-81-002', 'Wings of Fire (Young Edition)', 'A.P.J. Abdul Kalam', 'Biography', 8, 8)").run()
    db.prepare("INSERT INTO library_books (isbn, title, author, category, total_copies, available_copies) VALUES ('978-81-003', 'Panchatantra Stories (Marathi)', 'Vishnu Sharma', 'Stories', 10, 10)").run()
    const stu1 = db.prepare('SELECT id FROM students ORDER BY id LIMIT 1').get()?.id
    if (stu1) {
      db.prepare("INSERT INTO library_issues (book_id, student_id, due_date, status) VALUES (?, ?, '2027-01-10', 'Issued')").run(b1, stu1)
    }
  }
}
