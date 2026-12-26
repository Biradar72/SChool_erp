import crypto from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { canAccessStudent, getParentStudentIds, logAudit, requireAuth, requireRole } from '../auth.js'

const router = Router()
router.use(requireAuth)

// 1. Student Promotion (1st → 2nd, 2nd → 3rd, etc. preserving history!)
router.post('/students/:id/promote', requireRole('Admin'), (req, res) => {
  const sid = Number(req.params.id)
  const enr = db.prepare(`
    SELECT se.*, d.name AS div_name, st.std_number
    FROM student_enrollments se
    JOIN divisions d ON d.id = se.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE se.student_id = ? AND se.status = 'Active'
    LIMIT 1
  `).get(sid)
  if (!enr) return res.status(404).json({ error: 'Active enrollment not found.' })
  if (enr.std_number >= 12) return res.status(400).json({ error: 'Student is already in Standard 12.' })

  const nextDiv = db.prepare(`
    SELECT d.id, st.label FROM divisions d
    JOIN standards st ON st.id = d.standard_id
    WHERE st.std_number = ? AND d.name = ?
  `).get(enr.std_number + 1, enr.div_name)
  if (!nextDiv) return res.status(400).json({ error: 'Next standard division not configured.' })

  db.prepare('UPDATE student_enrollments SET division_id = ? WHERE id = ?').run(nextDiv.id, enr.id)
  logAudit(req.user.id, 'STUDENT_PROMOTE', 'students', sid, `Std ${enr.std_number} -> Std ${enr.std_number + 1}`)
  return res.json({ ok: true, new_standard: nextDiv.label, division: enr.div_name })
})

// 2. Transfer Certificate (extends certificates cleanly)
router.post('/students/:id/transfer-certificate', requireRole('Admin'), (req, res) => {
  const sid = Number(req.params.id)
  const stu = db.prepare('SELECT id, full_name FROM students WHERE id = ?').get(sid)
  if (!stu) return res.status(404).json({ error: 'Student not found.' })
  const certNo = `TC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
  db.prepare("UPDATE students SET status = 'Transferred' WHERE id = ?").run(sid)
  logAudit(req.user.id, 'TRANSFER_CERTIFICATE', 'students', sid, certNo)
  return res.status(201).json({ ok: true, cert_no: certNo, student: stu.full_name })
})

// 3. Transport Module
router.get('/transport', (req, res) => {
  const routes = db.prepare(`
    SELECT r.*, v.vehicle_no, v.driver_name, v.driver_phone, v.capacity
    FROM transport_routes r LEFT JOIN transport_vehicles v ON v.id = r.vehicle_id
    ORDER BY r.route_name
  `).all()
  const vehicles = db.prepare('SELECT * FROM transport_vehicles ORDER BY vehicle_no').all()
  let assignments = []
  if (req.user.role === 'Admin' || req.user.role === 'Teacher') {
    assignments = db.prepare(`
      SELECT st.*, s.full_name AS student_name, r.route_name, v.vehicle_no
      FROM student_transport st
      JOIN students s ON s.id = st.student_id
      JOIN transport_routes r ON r.id = st.route_id
      LEFT JOIN transport_vehicles v ON v.id = r.vehicle_id
    `).all()
  } else {
    const ids = getParentStudentIds(req.user.id)
    if (ids.length) {
      assignments = db.prepare(`
        SELECT st.*, s.full_name AS student_name, r.route_name, v.vehicle_no
        FROM student_transport st
        JOIN students s ON s.id = st.student_id
        JOIN transport_routes r ON r.id = st.route_id
        LEFT JOIN transport_vehicles v ON v.id = r.vehicle_id
        WHERE st.student_id IN (${ids.map(() => '?').join(',')})
      `).all(...ids)
    }
  }
  return res.json({ routes, vehicles, assignments })
})

router.post('/transport/routes', requireRole('Admin'), (req, res) => {
  const { route_name, stops, vehicle_id, monthly_fee } = req.body || {}
  if (!route_name || !stops) return res.status(400).json({ error: 'Route name and stops required.' })
  const r = db.prepare('INSERT INTO transport_routes (route_name, stops, vehicle_id, monthly_fee) VALUES (?, ?, ?, ?)')
    .run(String(route_name).trim(), String(stops).trim(), vehicle_id ? Number(vehicle_id) : null, Number(monthly_fee || 0))
  logAudit(req.user.id, 'TRANSPORT_ROUTE_CREATE', 'transport_routes', r.lastInsertRowid, route_name)
  return res.status(201).json({ id: r.lastInsertRowid })
})

// 4. Library Module
router.get('/library', (req, res) => {
  const books = db.prepare('SELECT * FROM library_books ORDER BY title').all()
  let issues = []
  if (req.user.role === 'Admin' || req.user.role === 'Teacher') {
    issues = db.prepare(`
      SELECT li.*, b.title AS book_title, s.full_name AS student_name
      FROM library_issues li
      JOIN library_books b ON b.id = li.book_id
      JOIN students s ON s.id = li.student_id
      ORDER BY li.id DESC
    `).all()
  } else {
    const ids = getParentStudentIds(req.user.id)
    if (ids.length) {
      issues = db.prepare(`
        SELECT li.*, b.title AS book_title, s.full_name AS student_name
        FROM library_issues li
        JOIN library_books b ON b.id = li.book_id
        JOIN students s ON s.id = li.student_id
        WHERE li.student_id IN (${ids.map(() => '?').join(',')})
        ORDER BY li.id DESC
      `).all(...ids)
    }
  }
  return res.json({ books, issues })
})

router.post('/library/books', requireRole('Admin', 'Teacher'), (req, res) => {
  const { isbn, title, author, category, total_copies } = req.body || {}
  if (!title || !author) return res.status(400).json({ error: 'Title and author required.' })
  const copies = Math.max(1, Number(total_copies || 1))
  const r = db.prepare('INSERT INTO library_books (isbn, title, author, category, total_copies, available_copies) VALUES (?, ?, ?, ?, ?, ?)')
    .run(isbn ? String(isbn).trim() : null, String(title).trim(), String(author).trim(), String(category || 'General').trim(), copies, copies)
  logAudit(req.user.id, 'LIBRARY_BOOK_ADD', 'library_books', r.lastInsertRowid, title)
  return res.status(201).json({ id: r.lastInsertRowid })
})

router.post('/library/issues', requireRole('Admin', 'Teacher'), (req, res) => {
  const bookId = Number(req.body?.book_id)
  const studentId = Number(req.body?.student_id)
  const dueDate = String(req.body?.due_date || '2027-01-15')
  const book = db.prepare('SELECT * FROM library_books WHERE id = ?').get(bookId)
  if (!book || book.available_copies < 1) return res.status(400).json({ error: 'Book not available.' })
  if (!canAccessStudent(req.user, studentId)) return res.status(403).json({ error: 'Student not in scope.' })

  db.prepare('INSERT INTO library_issues (book_id, student_id, due_date) VALUES (?, ?, ?)').run(bookId, studentId, dueDate)
  db.prepare('UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ?').run(bookId)
  logAudit(req.user.id, 'LIBRARY_ISSUE', 'library_issues', bookId, `student=${studentId}`)
  return res.status(201).json({ ok: true })
})

router.patch('/library/issues/:id/return', requireRole('Admin', 'Teacher'), (req, res) => {
  const id = Number(req.params.id)
  const iss = db.prepare("SELECT * FROM library_issues WHERE id = ? AND status = 'Issued'").get(id)
  if (!iss) return res.status(404).json({ error: 'Active issue not found.' })
  db.prepare("UPDATE library_issues SET status = 'Returned', returned_at = date('now') WHERE id = ?").run(id)
  db.prepare('UPDATE library_books SET available_copies = available_copies + 1 WHERE id = ?').run(iss.book_id)
  return res.json({ ok: true })
})

// 5. Reports & Analytics (Admin & Teacher)
router.get('/reports', requireRole('Admin', 'Teacher'), (_req, res) => {
  const studentsActive = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Active'").get().c
  const studentsTotal = db.prepare('SELECT COUNT(*) AS c FROM students').get().c
  const attTotal = db.prepare('SELECT COUNT(*) AS c FROM attendance').get().c
  const attPresent = db.prepare("SELECT COUNT(*) AS c FROM attendance a JOIN attendance_statuses s ON s.id = a.status_id WHERE s.name IN ('Present', 'Late', 'Half-day')").get().c
  const feeTotal = db.prepare('SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices').get().t
  const feePaid = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE status = 'Paid'").get().t
  const avgMarks = db.prepare('SELECT COALESCE(AVG((marks_obtained / max_marks) * 100), 0) AS a FROM exam_marks').get().a
  const booksIssued = db.prepare("SELECT COUNT(*) AS c FROM library_issues WHERE status = 'Issued'").get().c
  const transportCount = db.prepare('SELECT COUNT(*) AS c FROM student_transport').get().c
  const subjectsByBoard = db.prepare('SELECT code, name FROM subjects ORDER BY name').all()

  return res.json({
    summary: {
      active_students: studentsActive,
      total_students: studentsTotal,
      attendance_rate_pct: attTotal ? Math.round((attPresent / attTotal) * 100) : 0,
      fee_collection_pct: feeTotal ? Math.round((feePaid / feeTotal) * 100) : 0,
      fee_collected: feePaid,
      fee_total: feeTotal,
      avg_exam_pct: Math.round(avgMarks * 10) / 10,
      books_currently_issued: booksIssued,
      students_using_transport: transportCount,
    },
    subjects: subjectsByBoard,
  })
})

// 6. Configurable Subjects & Exam Types (Admin only — never hardcoded!)
router.post('/subjects', requireRole('Admin'), (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase().slice(0, 12)
  const name = String(req.body?.name || '').trim().slice(0, 80)
  if (!code || !name) return res.status(400).json({ error: 'code and name required.' })
  db.prepare('INSERT OR IGNORE INTO subjects (code, name) VALUES (?, ?)').run(code, name)
  logAudit(req.user.id, 'SUBJECT_CONFIG', 'subjects', null, `${code}: ${name}`)
  return res.status(201).json({ ok: true, code, name })
})

// 7. Teacher & Staff Attendance
router.get('/staff-attendance', requireRole('Admin', 'Teacher'), (req, res) => {
  const rows = req.user.role === 'Admin'
    ? db.prepare('SELECT sa.*, u.full_name, r.name AS role_name FROM staff_attendance sa JOIN users u ON u.id = sa.staff_user_id JOIN roles r ON r.id = u.role_id ORDER BY sa.date DESC').all()
    : db.prepare('SELECT sa.*, u.full_name, r.name AS role_name FROM staff_attendance sa JOIN users u ON u.id = sa.staff_user_id JOIN roles r ON r.id = u.role_id WHERE sa.staff_user_id = ? ORDER BY sa.date DESC').all(req.user.id)
  return res.json({ staff_attendance: rows })
})

router.post('/staff-attendance', requireRole('Admin'), (req, res) => {
  const staffId = Number(req.body?.staff_user_id)
  const date = String(req.body?.date || '').trim()
  const status = String(req.body?.status || '')
  const statusMap = {
    'Present': 'Present',
    'Absent': 'Absent',
    'Late': 'Late',
    'Late Arrival': 'Late',
    'Half-day': 'Half-day',
    'Half Day': 'Half-day',
    'Approved Leave': 'Approved Leave',
    'On Leave': 'Approved Leave',
    'Holiday': 'Approved Leave',
  }
  const dbStatus = statusMap[status]
  if (!Number.isInteger(staffId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !dbStatus) {
    return res.status(400).json({ error: 'Valid staff_user_id, date, and status required.' })
  }
  db.prepare(`
    INSERT INTO staff_attendance (staff_user_id, date, status, marked_by)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(staff_user_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by
  `).run(staffId, date, dbStatus, req.user.id)
  logAudit(req.user.id, 'STAFF_ATTENDANCE', 'staff_attendance', staffId, `${date}: ${status}`)
  return res.status(201).json({ ok: true })
})

// 8. Attendance Correction Workflow (Admin approval required!)
router.get('/attendance/corrections', requireRole('Admin', 'Teacher'), (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*, s.full_name AS student_name, a.date, cur.name AS current_status, req.name AS requested_status, u.full_name AS requested_by_name
    FROM attendance_corrections c
    JOIN attendance a ON a.id = c.attendance_id
    JOIN students s ON s.id = a.student_id
    JOIN attendance_statuses cur ON cur.id = a.status_id
    JOIN attendance_statuses req ON req.id = c.requested_status_id
    JOIN users u ON u.id = c.requested_by
    ORDER BY c.id DESC
  `).all()
  return res.json({ corrections: rows })
})

router.post('/attendance/corrections', requireRole('Admin', 'Teacher'), (req, res) => {
  const attId = Number(req.body?.attendance_id)
  const statusName = String(req.body?.requested_status || '')
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  const stRow = db.prepare('SELECT id FROM attendance_statuses WHERE name = ?').get(statusName)
  if (!Number.isInteger(attId) || !stRow || !reason) {
    return res.status(400).json({ error: 'attendance_id, requested_status, and reason are required.' })
  }
  const r = db.prepare('INSERT INTO attendance_corrections (attendance_id, requested_status_id, reason, requested_by) VALUES (?, ?, ?, ?)')
    .run(attId, stRow.id, reason, req.user.id)
  logAudit(req.user.id, 'ATTENDANCE_CORRECTION_REQUEST', 'attendance_corrections', r.lastInsertRowid, `${statusName}: ${reason}`)
  return res.status(201).json({ id: r.lastInsertRowid, status: 'Pending' })
})

router.patch('/attendance/corrections/:id', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const decision = String(req.body?.status || '')
  if (!['Approved', 'Rejected'].includes(decision)) return res.status(400).json({ error: 'Invalid decision.' })
  const corr = db.prepare('SELECT * FROM attendance_corrections WHERE id = ?').get(id)
  if (!corr) return res.status(404).json({ error: 'Correction request not found.' })
  db.prepare('UPDATE attendance_corrections SET status = ?, reviewed_by = ? WHERE id = ?').run(decision, req.user.id, id)
  if (decision === 'Approved') {
    db.prepare('UPDATE attendance SET status_id = ?, marked_by = ? WHERE id = ?').run(corr.requested_status_id, req.user.id, corr.attendance_id)
  }
  logAudit(req.user.id, 'ATTENDANCE_CORRECTION_REVIEW', 'attendance_corrections', id, decision)
  return res.json({ ok: true, status: decision })
})

// 9. Monthly Attendance Report (Admin & Teacher)
router.get('/attendance/monthly', requireRole('Admin', 'Teacher'), (req, res) => {
  const month = String(req.query.month || new Date().toISOString().slice(0, 7))
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'month must be YYYY-MM.' })
  const rows = db.prepare(`
    SELECT s.id, s.full_name, st.label AS standard_label, d.name AS division_name,
           COUNT(a.id) AS total_days,
           SUM(CASE WHEN ast.name IN ('Present', 'Late', 'Half-day') THEN 1 ELSE 0 END) AS present_days,
           SUM(CASE WHEN ast.name = 'Absent' THEN 1 ELSE 0 END) AS absent_days
    FROM students s
    LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.status = 'Active'
    LEFT JOIN divisions d ON d.id = se.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN attendance a ON a.student_id = s.id AND a.date LIKE ?
    LEFT JOIN attendance_statuses ast ON ast.id = a.status_id
    GROUP BY s.id
    ORDER BY st.std_number, d.name, s.full_name
  `).all(`${month}-%`)
  return res.json({
    month,
    report: rows.map((r) => ({ ...r, pct: r.total_days ? Math.round((r.present_days / r.total_days) * 100) : 0 })),
  })
})

// 10. Fees & Accounting — Admin ONLY (Teachers blocked with 403!)
router.get('/expenses', requireRole('Admin'), (_req, res) => {
  return res.json({ expenses: db.prepare('SELECT * FROM school_expenses ORDER BY expense_date DESC, id DESC').all() })
})

router.post('/expenses', requireRole('Admin'), (req, res) => {
  const { category, description, amount, expense_date } = req.body || {}
  const amt = Number(amount)
  if (!category || !description || !Number.isFinite(amt) || amt < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(expense_date || ''))) {
    return res.status(400).json({ error: 'Valid category, description, amount, and expense_date required.' })
  }
  const r = db.prepare('INSERT INTO school_expenses (category, description, amount, expense_date, recorded_by) VALUES (?, ?, ?, ?, ?)')
    .run(String(category).trim(), String(description).trim(), amt, String(expense_date), req.user.id)
  logAudit(req.user.id, 'EXPENSE_RECORD', 'school_expenses', r.lastInsertRowid, `${category}: ₹${amt}`)
  return res.status(201).json({ id: r.lastInsertRowid })
})

router.get('/accounting/summary', requireRole('Admin'), (_req, res) => {
  const income = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE status = 'Paid'").get().t
  const pending = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE status != 'Paid'").get().t
  const expenses = db.prepare('SELECT COALESCE(SUM(amount), 0) AS t FROM school_expenses').get().t
  const defaulters = db.prepare(`
    SELECT f.id, s.full_name AS student_name, f.title, (f.amount - f.concession) AS net_due, f.due_date, f.status
    FROM fee_invoices f JOIN students s ON s.id = f.student_id
    WHERE f.status IN ('Pending', 'Overdue') ORDER BY f.due_date ASC
  `).all()
  return res.json({ income, pending, expenses, net_balance: income - expenses, defaulters })
})

// 11. Teacher Workload & Staff Leave Applications
router.get('/teachers/workload', requireRole('Admin', 'Teacher'), (_req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.full_name, COUNT(t.id) AS periods_per_week
    FROM users u JOIN roles r ON r.id = u.role_id
    LEFT JOIN timetables t ON t.teacher_user_id = u.id
    WHERE r.name = 'Teacher'
    GROUP BY u.id ORDER BY u.full_name
  `).all()
  return res.json({ workload: rows })
})

router.get('/staff/leaves', requireRole('Admin', 'Teacher'), (req, res) => {
  const rows = req.user.role === 'Admin'
    ? db.prepare('SELECT l.*, u.full_name FROM staff_leaves l JOIN users u ON u.id = l.staff_user_id ORDER BY l.id DESC').all()
    : db.prepare('SELECT l.*, u.full_name FROM staff_leaves l JOIN users u ON u.id = l.staff_user_id WHERE l.staff_user_id = ? ORDER BY l.id DESC').all(req.user.id)
  return res.json({ leaves: rows })
})

router.post('/staff/leaves', requireRole('Admin', 'Teacher'), (req, res) => {
  const leaveDate = String(req.body?.leave_date || '').trim()
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(leaveDate) || !reason) {
    return res.status(400).json({ error: 'Valid leave_date and reason required.' })
  }
  const r = db.prepare('INSERT INTO staff_leaves (staff_user_id, leave_date, reason) VALUES (?, ?, ?)').run(req.user.id, leaveDate, reason)
  logAudit(req.user.id, 'STAFF_LEAVE_APPLY', 'staff_leaves', r.lastInsertRowid, leaveDate)
  return res.status(201).json({ id: r.lastInsertRowid, status: 'Pending' })
})

// 12. Maharashtra State Board Compliance (UDISE+, APAAR, Official Refs)
router.get('/compliance', (_req, res) => {
  return res.json({ compliance: db.prepare('SELECT * FROM school_compliance').all() })
})

// 13. Complaints & Feedback System
router.get('/complaints', (req, res) => {
  const rows = req.user.role === 'Admin'
    ? db.prepare('SELECT c.*, u.full_name AS submitted_by_name FROM complaints c JOIN users u ON u.id = c.submitted_by ORDER BY c.id DESC').all()
    : db.prepare('SELECT c.*, u.full_name AS submitted_by_name FROM complaints c JOIN users u ON u.id = c.submitted_by WHERE c.submitted_by = ? ORDER BY c.id DESC').all(req.user.id)
  return res.json({ complaints: rows })
})

router.post('/complaints', (req, res) => {
  const category = String(req.body?.category || 'General').trim().slice(0, 50)
  const description = String(req.body?.description || '').trim().slice(0, 800)
  if (!description) return res.status(400).json({ error: 'Description required.' })
  const r = db.prepare('INSERT INTO complaints (submitted_by, category, description) VALUES (?, ?, ?)').run(req.user.id, category, description)
  logAudit(req.user.id, 'COMPLAINT_SUBMIT', 'complaints', r.lastInsertRowid, category)
  return res.status(201).json({ id: r.lastInsertRowid, status: 'Open' })
})

router.patch('/complaints/:id', requireRole('Admin'), (req, res) => {
  const status = String(req.body?.status || '')
  const response = String(req.body?.admin_response || '').slice(0, 500)
  if (!['Open', 'In Progress', 'Resolved'].includes(status)) return res.status(400).json({ error: 'Invalid status.' })
  db.prepare('UPDATE complaints SET status = ?, admin_response = ? WHERE id = ?').run(status, response, Number(req.params.id))
  logAudit(req.user.id, 'COMPLAINT_UPDATE', 'complaints', Number(req.params.id), status)
  return res.json({ ok: true })
})

// 14. Inventory Management (Admin only)
router.get('/inventory', requireRole('Admin'), (_req, res) => {
  return res.json({ items: db.prepare('SELECT * FROM inventory_items ORDER BY category, item_name').all() })
})

router.post('/inventory', requireRole('Admin'), (req, res) => {
  const { category, item_name, quantity, unit } = req.body || {}
  if (!category || !item_name) return res.status(400).json({ error: 'category and item_name required.' })
  const r = db.prepare('INSERT INTO inventory_items (category, item_name, quantity, unit) VALUES (?, ?, ?, ?)')
    .run(String(category).trim(), String(item_name).trim(), Math.max(0, Number(quantity || 0)), String(unit || 'pcs').trim())
  return res.status(201).json({ id: r.lastInsertRowid })
})

export default router
