import crypto from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { logAudit, requireAuth, requireRole } from '../auth.js'

export function initWebsiteModule() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS website_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      cta_text TEXT DEFAULT 'Apply for Admission',
      image_url TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      category TEXT DEFAULT 'Announcement',
      is_public INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      album TEXT DEFAULT 'Campus Life',
      image_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_no TEXT UNIQUE NOT NULL,
      student_name TEXT NOT NULL,
      parent_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      standard_label TEXT DEFAULT 'Standard 1',
      message TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Interested', 'Application Submitted', 'Approved', 'Rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  const defaults = {
    school_name: 'B.T. Shahani Navin Hind English Primary School',
    slogan: 'Learn Today. Lead Tomorrow.',
    admission_status: 'Open',
    academic_year: '2027–28',
    standards_offered: 'Co-educational English-Medium Primary School (Classes 1–7)',
    mediums_offered: 'English Medium',
    about_text: 'B.T. Shahani Navin Hind English Primary School is a co-educational English-medium primary school (Classes 1–7) in Pune, Maharashtra, dedicated to strong foundational learning, discipline, creativity and values.',
    principal_message: 'Welcome to B.T. Shahani Navin Hind English Primary School. Our dedicated teachers nurture every child from Class 1 to 7 with curiosity, kindness and excellence.',
    address: '774 Bhawani Peth / Harka Nagar, Rajewadi, Pune, Maharashtra 411042',
    phone: '+91 98765 43210',
    email: 'office@btshahaniprimary.edu.in',
    whatsapp: '919876543210',
    maps_url: 'https://maps.google.com/?q=774+Bhawani+Peth+Harka+Nagar+Rajewadi+Pune+411042',
    seo_title: 'B.T. Shahani Navin Hind English Primary School — Pune (411042)',
    seo_description: 'Co-educational English-medium primary school (Classes 1–7) located at 774 Bhawani Peth / Harka Nagar, Rajewadi, Pune, Maharashtra 411042.',
    published: 'true',
  }
  const ins = db.prepare('INSERT OR IGNORE INTO website_settings (key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(defaults)) ins.run(k, v)

  const bannerCnt = db.prepare('SELECT COUNT(*) AS c FROM website_banners').get().c
  if (bannerCnt === 0) {
    db.prepare(`
      INSERT INTO website_banners (title, subtitle, cta_text, image_url, is_active, sort_order)
      VALUES (?, ?, ?, ?, 1, 1)
    `).run(
      'Admissions Open 2027–28',
      'Co-educational English-Medium Primary School (Classes 1–7) · Bhawani Peth, Pune',
      'Apply for Admission',
      ''
    )
    db.prepare(`
      INSERT INTO website_banners (title, subtitle, cta_text, image_url, is_active, sort_order)
      VALUES (?, ?, ?, ?, 1, 2)
    `).run(
      'Modern Classrooms & Holistic Growth',
      'Abacus, Vedic Maths, Brain Gym, Science Labs, Sports & Cultural Activities',
      'Enquire Now',
      ''
    )
  }

  const annCnt = db.prepare('SELECT COUNT(*) AS c FROM website_announcements').get().c
  if (annCnt === 0) {
    db.prepare('INSERT INTO website_announcements (title, body, category, is_public) VALUES (?, ?, ?, 1)')
      .run('Admission registration started for 2027–28', 'Online admission enquiries are now open for Standards 1 to 12.', 'Admissions')
    db.prepare('INSERT INTO website_announcements (title, body, category, is_public) VALUES (?, ?, ?, 1)')
      .run('Parent orientation programme', 'Parents are warmly invited to our upcoming campus orientation session.', 'Events')
    db.prepare('INSERT INTO website_announcements (title, body, category, is_public) VALUES (?, ?, ?, 1)')
      .run('Annual sports day announcement', 'Preparations have begun for our Annual Sports & Cultural Meet.', 'Activities')
  }
}

function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM website_settings').all()
  const out = {}
  for (const r of rows) out[r.key] = r.value
  return out
}

const router = Router()

// ========== PUBLIC ENDPOINTS (NO LOGIN — ZERO PRIVATE DATA EXPOSED!) ==========

router.get('/public', (_req, res) => {
  const settings = getSettingsMap()
  const banners = db.prepare('SELECT id, title, subtitle, cta_text, image_url FROM website_banners WHERE is_active = 1 ORDER BY sort_order, id').all()
  const announcements = db.prepare('SELECT id, title, body, category, created_at FROM website_announcements WHERE is_public = 1 ORDER BY id DESC LIMIT 10').all()
  const gallery = db.prepare('SELECT id, title, album, image_url, created_at FROM website_gallery ORDER BY id DESC LIMIT 24').all()
  return res.json({ settings, banners, announcements, gallery })
})

router.post('/enquiry', (req, res) => {
  const studentName = String(req.body?.student_name || '').trim().slice(0, 120)
  const parentName = String(req.body?.parent_name || '').trim().slice(0, 120)
  const phone = String(req.body?.phone || '').trim().slice(0, 24)
  const email = String(req.body?.email || '').trim().slice(0, 120)
  const standardLabel = String(req.body?.standard_label || 'Standard 1').trim().slice(0, 40)
  const message = String(req.body?.message || '').trim().slice(0, 400)

  if (!studentName || !parentName || phone.length < 7) {
    return res.status(400).json({ error: 'Student name, parent name, and valid phone number are required.' })
  }

  const refNo = `ENQ-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`
  const r = db.prepare(`
    INSERT INTO website_enquiries (ref_no, student_name, parent_name, phone, email, standard_label, message, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'New')
  `).run(refNo, studentName, parentName, phone, email, standardLabel, message)

  return res.status(201).json({
    ok: true,
    id: Number(r.lastInsertRowid),
    ref_no: refNo,
    message: `Thank you! Your admission enquiry reference number is ${refNo}. Our school office will contact you shortly.`,
  })
})

// ========== ROOT ADMIN / ADMIN CMS ENDPOINTS ==========
router.use(requireAuth, requireRole('Admin'))

router.get('/settings', (_req, res) => res.json({ settings: getSettingsMap() }))

router.put('/settings', (req, res) => {
  const input = req.body?.settings || req.body || {}
  const upsert = db.prepare(`
    INSERT INTO website_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `)
  for (const [k, v] of Object.entries(input)) {
    upsert.run(String(k).slice(0, 60), String(v ?? '').slice(0, 2000))
  }
  logAudit(req.user.id, 'WEBSITE_SETTINGS_UPDATE', 'website_settings', null, Object.keys(input).join(','))
  return res.json({ ok: true, settings: getSettingsMap() })
})

router.get('/banners', (_req, res) => {
  res.json({ banners: db.prepare('SELECT * FROM website_banners ORDER BY sort_order, id').all() })
})

router.post('/banners', (req, res) => {
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 140)
  if (!title) return res.status(400).json({ error: 'Banner title is required.' })
  const r = db.prepare('INSERT INTO website_banners (title, subtitle, cta_text, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
    .run(title, String(b.subtitle || '').slice(0, 240), String(b.cta_text || 'Apply for Admission').slice(0, 60), String(b.image_url || '').slice(0, 400), b.is_active === false ? 0 : 1, Number(b.sort_order || 1))
  logAudit(req.user.id, 'WEBSITE_BANNER_ADD', 'website_banners', r.lastInsertRowid, title)
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

router.delete('/banners/:id', (req, res) => {
  db.prepare('DELETE FROM website_banners WHERE id = ?').run(Number(req.params.id))
  res.json({ ok: true })
})

router.get('/announcements', (_req, res) => {
  res.json({ announcements: db.prepare('SELECT * FROM website_announcements ORDER BY id DESC').all() })
})

router.post('/announcements', (req, res) => {
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 160)
  if (!title) return res.status(400).json({ error: 'Announcement title is required.' })
  const r = db.prepare('INSERT INTO website_announcements (title, body, category, is_public, created_by) VALUES (?, ?, ?, ?, ?)')
    .run(title, String(b.body || '').slice(0, 500), String(b.category || 'Announcement').slice(0, 40), b.is_public === false ? 0 : 1, req.user.id)
  logAudit(req.user.id, 'WEBSITE_ANNOUNCEMENT_ADD', 'website_announcements', r.lastInsertRowid, title)
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

router.delete('/announcements/:id', (req, res) => {
  db.prepare('DELETE FROM website_announcements WHERE id = ?').run(Number(req.params.id))
  res.json({ ok: true })
})

router.get('/gallery', (_req, res) => {
  res.json({ gallery: db.prepare('SELECT * FROM website_gallery ORDER BY id DESC').all() })
})

router.post('/gallery', (req, res) => {
  const b = req.body || {}
  const title = String(b.title || '').trim().slice(0, 120)
  if (!title) return res.status(400).json({ error: 'Gallery item title is required.' })
  const r = db.prepare('INSERT INTO website_gallery (title, album, image_url) VALUES (?, ?, ?)')
    .run(title, String(b.album || 'Campus Life').slice(0, 60), String(b.image_url || '').slice(0, 400))
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) })
})

router.delete('/gallery/:id', (req, res) => {
  db.prepare('DELETE FROM website_gallery WHERE id = ?').run(Number(req.params.id))
  res.json({ ok: true })
})

router.get('/enquiries', (_req, res) => {
  res.json({ enquiries: db.prepare('SELECT * FROM website_enquiries ORDER BY id DESC').all() })
})

router.patch('/enquiries/:id', (req, res) => {
  const id = Number(req.params.id)
  const status = String(req.body?.status || '')
  const allowed = ['New', 'Contacted', 'Interested', 'Application Submitted', 'Approved', 'Rejected']
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status.' })
  db.prepare('UPDATE website_enquiries SET status = ? WHERE id = ?').run(status, id)
  logAudit(req.user.id, 'WEBSITE_ENQUIRY_STATUS', 'website_enquiries', id, status)
  res.json({ ok: true, status })
})

export default router
