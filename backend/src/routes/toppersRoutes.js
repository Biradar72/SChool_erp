import { Router } from 'express'
import { db } from '../db.js'
import { logAudit, requireAuth, requireRole } from '../auth.js'

export function initToppersModule() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS topper_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      academic_year_id INTEGER,
      exam_id INTEGER,
      subject_id INTEGER,
      division_id INTEGER,
      category TEXT NOT NULL CHECK (category IN ('Overall', 'Standard', 'Division', 'Subject', 'Examination', 'Improvement', 'Perfect Attendance', 'Achievement')),
      rank_no INTEGER NOT NULL DEFAULT 1,
      total_marks REAL NOT NULL DEFAULT 0,
      max_marks REAL NOT NULL DEFAULT 0,
      percentage REAL NOT NULL DEFAULT 0,
      description TEXT DEFAULT '',
      photo_url TEXT DEFAULT '',
      parent_consent INTEGER NOT NULL DEFAULT 0,
      review_status TEXT NOT NULL DEFAULT 'Pending' CHECK (review_status IN ('Pending', 'Approved', 'Archived')),
      is_published_public INTEGER NOT NULL DEFAULT 0,
      approved_by INTEGER,
      approved_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL,
      FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
      FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS topper_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  const ins = db.prepare('INSERT OR IGNORE INTO topper_settings (key, value) VALUES (?, ?)')
  // Public visibility enabled for now (can be disabled anytime by Root Admin)
  ins.run('public_toppers_enabled', 'true')
  ins.run('internal_visible_to_teachers', 'true')
  ins.run('internal_visible_to_parents', 'true')
  ins.run('min_percentage', '60')
  ins.run('public_show_percentage', 'false')
  ins.run('public_show_photo', 'true')
  ins.run('public_show_class', 'true')
  ins.run('tie_handling', 'shared')
}

function getSettings() {
  const rows = db.prepare('SELECT key, value FROM topper_settings').all()
  const out = {}
  for (const r of rows) out[r.key] = r.value
  return out
}

const router = Router()

// ========== PUBLIC WEBSITE ENDPOINT (STRICTLY GATED!) ==========
router.get('/public', (req, res) => {
  const settings = getSettings()
  if (settings.public_toppers_enabled !== 'true') {
    return res.json({ enabled: false, toppers: [], settings: {} })
  }

  const yearId = req.query.academic_year_id ? Number(req.query.academic_year_id) : null
  const category = String(req.query.category || '').trim()
  const conds = [
    "t.review_status = 'Approved'",
    't.is_published_public = 1',
    't.parent_consent = 1',
  ]
  const params = []
  if (yearId) { conds.push('t.academic_year_id = ?'); params.push(yearId) }
  if (category) { conds.push('t.category = ?'); params.push(category) }

  const showPct = settings.public_show_percentage === 'true'
  const showPhoto = settings.public_show_photo === 'true'
  const showClass = settings.public_show_class === 'true'

  const rows = db.prepare(`
    SELECT t.id, t.category, t.rank_no, t.percentage, t.description, t.photo_url,
           s.full_name AS student_name,
           st.label || '-' || d.name AS class_label,
           ay.name AS academic_year,
           e.name AS exam_name,
           sub.name AS subject_name
    FROM topper_records t
    JOIN students s ON s.id = t.student_id
    LEFT JOIN divisions d ON d.id = t.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN academic_years ay ON ay.id = t.academic_year_id
    LEFT JOIN exams e ON e.id = t.exam_id
    LEFT JOIN subjects sub ON sub.id = t.subject_id
    WHERE ${conds.join(' AND ')}
    ORDER BY t.rank_no ASC, t.percentage DESC
  `).all(...params).map((r) => ({
    id: r.id,
    student_name: r.student_name,
    category: r.category,
    rank_no: r.rank_no,
    description: r.description,
    academic_year: r.academic_year,
    exam_name: r.exam_name,
    subject_name: r.subject_name,
    class_label: showClass ? r.class_label : null,
    percentage: showPct ? r.percentage : null,
    photo_url: showPhoto ? r.photo_url : '',
  }))

  return res.json({ enabled: true, toppers: rows, settings: { show_pct: showPct, show_photo: showPhoto, show_class: showClass } })
})

// ========== INTERNAL LOGGED-IN ENDPOINT (All Authorised Roles) ==========
router.use(requireAuth)

router.get('/internal', (req, res) => {
  const settings = getSettings()
  if (req.user.role === 'Teacher' && settings.internal_visible_to_teachers !== 'true') {
    return res.json({ toppers: [], hidden: true })
  }
  if (req.user.role === 'Parent' && settings.internal_visible_to_parents !== 'true') {
    return res.json({ toppers: [], hidden: true })
  }
  const rows = db.prepare(`
    SELECT t.id, t.category, t.rank_no, t.percentage, t.total_marks, t.max_marks, t.description, t.photo_url,
           s.full_name AS student_name,
           st.label || '-' || d.name AS class_label,
           ay.name AS academic_year,
           e.name AS exam_name,
           sub.name AS subject_name
    FROM topper_records t
    JOIN students s ON s.id = t.student_id
    LEFT JOIN divisions d ON d.id = t.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN academic_years ay ON ay.id = t.academic_year_id
    LEFT JOIN exams e ON e.id = t.exam_id
    LEFT JOIN subjects sub ON sub.id = t.subject_id
    WHERE t.review_status = 'Approved'
    ORDER BY t.rank_no ASC, t.percentage DESC
  `).all()
  return res.json({ toppers: rows, hidden: false })
})

// ========== ROOT ADMIN / ADMIN MANAGEMENT ENDPOINTS ==========
router.use(requireRole('Admin'))

router.get('/admin/all', (req, res) => {
  const category = String(req.query.category || '').trim()
  const reviewStatus = String(req.query.review_status || '').trim()
  const conds = []
  const params = []
  if (category) { conds.push('t.category = ?'); params.push(category) }
  if (reviewStatus) { conds.push('t.review_status = ?'); params.push(reviewStatus) }

  const rows = db.prepare(`
    SELECT t.*, s.full_name AS student_name, s.reg_no,
           st.label || '-' || d.name AS class_label,
           ay.name AS academic_year,
           e.name AS exam_name,
           sub.name AS subject_name
    FROM topper_records t
    JOIN students s ON s.id = t.student_id
    LEFT JOIN divisions d ON d.id = t.division_id
    LEFT JOIN standards st ON st.id = d.standard_id
    LEFT JOIN academic_years ay ON ay.id = t.academic_year_id
    LEFT JOIN exams e ON e.id = t.exam_id
    LEFT JOIN subjects sub ON sub.id = t.subject_id
    ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''}
    ORDER BY t.rank_no ASC, t.percentage DESC, t.id DESC
  `).all(...params)

  return res.json({ toppers: rows, settings: getSettings() })
})

// Automatic Topper Calculation from verified exam_marks (supports shared ranks for ties!)
router.post('/admin/calculate', (req, res) => {
  const settings = getSettings()
  const minPct = Number(settings.min_percentage || 60)
  const activeYearId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get()?.id || 1

  const totals = db.prepare(`
    SELECT em.student_id, se.division_id,
           SUM(em.marks_obtained) AS total_marks,
           SUM(em.max_marks) AS max_marks,
           ROUND(SUM(CAST(em.marks_obtained AS REAL)) / NULLIF(SUM(em.max_marks), 0) * 100, 2) AS percentage
    FROM exam_marks em
    LEFT JOIN student_enrollments se ON se.student_id = em.student_id AND se.status = 'Active'
    GROUP BY em.student_id
    HAVING percentage >= ?
    ORDER BY percentage DESC
  `).all(minPct)

  let created = 0
  let currentRank = 0
  let prevPct = null
  const ins = db.prepare(`
    INSERT INTO topper_records (
      student_id, academic_year_id, division_id, category, rank_no,
      total_marks, max_marks, percentage, description, review_status, is_published_public
    ) VALUES (?, ?, ?, 'Overall', ?, ?, ?, ?, ?, 'Pending', 0)
  `)
  for (let i = 0; i < totals.length; i += 1) {
    const row = totals[i]
    // Shared rank on tie!
    if (prevPct === null || row.percentage < prevPct) {
      currentRank = i + 1
      prevPct = row.percentage
    }
    const dup = db.prepare("SELECT id FROM topper_records WHERE student_id = ? AND academic_year_id = ? AND category = 'Overall' AND review_status != 'Archived' LIMIT 1")
      .get(row.student_id, activeYearId)
    if (dup) continue
    ins.run(row.student_id, activeYearId, row.division_id || null, currentRank, row.total_marks, row.max_marks, row.percentage, `Auto-calculated Overall Rank #${currentRank}`)
    created += 1
  }

  logAudit(req.user.id, 'TOPPERS_CALCULATE', 'topper_records', null, `created=${created} min_pct=${minPct}`)
  return res.json({ ok: true, created, evaluated: totals.length })
})

// Manual Achievement / Topper creation
router.post('/admin/add', (req, res) => {
  const b = req.body || {}
  const sid = Number(b.student_id)
  if (!Number.isInteger(sid)) return res.status(400).json({ error: 'Valid student required.' })
  const enrollment = db.prepare("SELECT division_id, academic_year_id FROM student_enrollments WHERE student_id = ? AND status = 'Active' LIMIT 1").get(sid)
  const allowedCats = ['Overall', 'Standard', 'Division', 'Subject', 'Examination', 'Improvement', 'Perfect Attendance', 'Achievement']
  const cat = allowedCats.includes(b.category) ? b.category : 'Achievement'

  const r = db.prepare(`
    INSERT INTO topper_records (
      student_id, academic_year_id, division_id, category, rank_no, percentage,
      description, photo_url, parent_consent, review_status, is_published_public
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0)
  `).run(
    sid,
    enrollment?.academic_year_id || 1,
    enrollment?.division_id || null,
    cat,
    Number(b.rank_no || 1),
    Number(b.percentage || 0),
    String(b.description || '').slice(0, 300),
    String(b.photo_url || '').slice(0, 400),
    b.parent_consent ? 1 : 0
  )
  logAudit(req.user.id, 'TOPPER_ADD', 'topper_records', r.lastInsertRowid, `student=${sid} cat=${cat}`)
  return res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

// Approve / Archive / Toggle Parent Consent / Publish Publicly (STRICT Root Admin check for public publishing!)
router.patch('/admin/:id', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM topper_records WHERE id = ?').get(id)
  if (!row) return res.status(404).json({ error: 'Topper record not found.' })

  const reviewStatus = ['Pending', 'Approved', 'Archived'].includes(req.body?.review_status) ? req.body.review_status : row.review_status
  const parentConsent = req.body?.parent_consent !== undefined ? (req.body.parent_consent ? 1 : 0) : row.parent_consent
  let isPub = req.body?.is_published_public !== undefined ? (req.body.is_published_public ? 1 : 0) : row.is_published_public

  if (isPub === 1 && !req.user.is_root_admin) {
    return res.status(403).json({ error: 'Only Root Admin can publish toppers to the public website.' })
  }
  if (isPub === 1 && parentConsent !== 1) {
    return res.status(400).json({ error: 'Parent/guardian consent must be confirmed before publishing a minor publicly.' })
  }
  if (reviewStatus !== 'Approved') isPub = 0

  db.prepare(`
    UPDATE topper_records
    SET review_status = ?, parent_consent = ?, is_published_public = ?,
        description = COALESCE(?, description),
        photo_url = COALESCE(?, photo_url),
        approved_by = CASE WHEN ? = 'Approved' THEN ? ELSE approved_by END,
        approved_at = CASE WHEN ? = 'Approved' THEN datetime('now') ELSE approved_at END
    WHERE id = ?
  `).run(
    reviewStatus, parentConsent, isPub,
    req.body?.description ?? null,
    req.body?.photo_url ?? null,
    reviewStatus, req.user.id,
    reviewStatus, id
  )

  logAudit(req.user.id, 'TOPPER_UPDATE', 'topper_records', id, `status=${reviewStatus} consent=${parentConsent} public=${isPub}`)
  return res.json({ ok: true, id, review_status: reviewStatus, parent_consent: parentConsent, is_published_public: isPub })
})

// Settings (Root Admin ONLY!)
router.put('/admin/settings', (req, res) => {
  if (!req.user.is_root_admin) {
    return res.status(403).json({ error: 'Only Root Admin can change public publication settings.' })
  }
  const input = req.body?.settings || req.body || {}
  const upsert = db.prepare(`
    INSERT INTO topper_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `)
  for (const [k, v] of Object.entries(input)) {
    upsert.run(String(k).slice(0, 60), String(v).slice(0, 120))
  }
  logAudit(req.user.id, 'TOPPERS_SETTINGS_UPDATE', 'topper_settings', null, JSON.stringify(input))
  return res.json({ ok: true, settings: getSettings() })
})

export default router
