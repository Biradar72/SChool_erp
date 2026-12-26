import { Router } from 'express'
import { db } from '../db.js'
import { logAudit, requireAuth, requireRole } from '../auth.js'

const VALID_TYPES = new Set([
  'Event',
  'Holiday',
  'Examination',
  'Announcement',
  'Parent Meeting',
  'Activity',
  'Staff Meeting',
  'Notification',
  'Festival',
  'Vacation',
  'Half-Day',
  'Exam',
])

const VALID_STATUSES = new Set(['Draft', 'Pending Approval', 'Published', 'Cancelled', 'Archived'])
const VALID_AUDIENCES = new Set([
  'entire_school',
  'teachers',
  'parents',
  'students',
  'staff',
  'standards',
  'divisions',
  'selected_users',
])

export function initCalendarPlatform() {
  const cols = db.prepare('PRAGMA table_info(school_events)').all().map((c) => c.name)
  const addCol = (name, def) => {
    if (!cols.includes(name)) db.exec(`ALTER TABLE school_events ADD COLUMN ${name} ${def};`)
  }
  addCol('end_date', "TEXT DEFAULT ''")
  addCol('start_time', "TEXT DEFAULT ''")
  addCol('end_time', "TEXT DEFAULT ''")
  addCol('is_all_day', 'INTEGER NOT NULL DEFAULT 1')
  addCol('location', "TEXT DEFAULT ''")
  addCol('attachment_file_id', 'INTEGER')
  addCol('organizer', "TEXT DEFAULT ''")
  addCol('recurrence', "TEXT DEFAULT 'none'")
  addCol('reminder_minutes', 'INTEGER NOT NULL DEFAULT 60')
  addCol('audience_type', "TEXT NOT NULL DEFAULT 'entire_school'")
  addCol('status', "TEXT NOT NULL DEFAULT 'Published'")
  addCol('publish_across_platform', 'INTEGER NOT NULL DEFAULT 1')
  addCol('source_type', "TEXT DEFAULT 'calendar'")
  addCol('source_ref_id', 'INTEGER')
  addCol('created_by', 'INTEGER')
  addCol('published_at', 'TEXT')
  addCol('updated_at', "TEXT DEFAULT ''")
  addCol('event_category', "TEXT DEFAULT 'Event'")

  db.exec(`
    CREATE TABLE IF NOT EXISTS event_audience_standards (
      event_id INTEGER NOT NULL,
      standard_id INTEGER NOT NULL,
      PRIMARY KEY (event_id, standard_id),
      FOREIGN KEY (event_id) REFERENCES school_events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS event_audience_divisions (
      event_id INTEGER NOT NULL,
      division_id INTEGER NOT NULL,
      PRIMARY KEY (event_id, division_id),
      FOREIGN KEY (event_id) REFERENCES school_events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS event_audience_users (
      event_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      PRIMARY KEY (event_id, user_id),
      FOREIGN KEY (event_id) REFERENCES school_events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS platform_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER,
      recipient_user_id INTEGER NOT NULL,
      notif_type TEXT NOT NULL DEFAULT 'published',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      channel_in_app TEXT NOT NULL DEFAULT 'delivered',
      channel_email TEXT NOT NULL DEFAULT 'not_configured',
      channel_sms TEXT NOT NULL DEFAULT 'not_configured',
      channel_push TEXT NOT NULL DEFAULT 'not_configured',
      is_read INTEGER NOT NULL DEFAULT 0,
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, recipient_user_id, notif_type),
      FOREIGN KEY (event_id) REFERENCES school_events(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_notification_prefs (
      user_id INTEGER PRIMARY KEY,
      allow_event_alerts INTEGER NOT NULL DEFAULT 1,
      allow_reminders INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `)
}

function resolveAudienceUserIds(eventId, audienceType) {
  const uids = new Set()
  const addAll = (sql, ...args) => {
    for (const r of db.prepare(sql).all(...args)) uids.add(r.id)
  }

  if (audienceType === 'entire_school') {
    addAll('SELECT id FROM users WHERE is_active = 1')
  } else if (audienceType === 'teachers') {
    addAll("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher' AND u.is_active = 1")
  } else if (audienceType === 'parents' || audienceType === 'students') {
    // Students access via their linked parent accounts in the current portal
    addAll("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Parent' AND u.is_active = 1")
  } else if (audienceType === 'staff') {
    addAll("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name IN ('Teacher','Admin') AND u.is_active = 1")
  } else if (audienceType === 'standards') {
    const stdIds = db.prepare('SELECT standard_id FROM event_audience_standards WHERE event_id = ?').all(eventId).map((x) => x.standard_id)
    if (stdIds.length > 0) {
      const ph = stdIds.map(() => '?').join(',')
      addAll(`
        SELECT DISTINCT ps.parent_user_id AS id
        FROM parent_students ps
        JOIN student_enrollments se ON se.student_id = ps.student_id AND se.status = 'Active'
        JOIN divisions d ON d.id = se.division_id
        WHERE d.standard_id IN (${ph})
      `, ...stdIds)
      addAll(`
        SELECT DISTINCT ta.teacher_user_id AS id
        FROM teacher_assignments ta
        JOIN divisions d ON d.id = ta.division_id
        WHERE d.standard_id IN (${ph})
      `, ...stdIds)
    }
  } else if (audienceType === 'divisions') {
    const divIds = db.prepare('SELECT division_id FROM event_audience_divisions WHERE event_id = ?').all(eventId).map((x) => x.division_id)
    if (divIds.length > 0) {
      const ph = divIds.map(() => '?').join(',')
      addAll(`
        SELECT DISTINCT ps.parent_user_id AS id
        FROM parent_students ps
        JOIN student_enrollments se ON se.student_id = ps.student_id AND se.status = 'Active'
        WHERE se.division_id IN (${ph})
      `, ...divIds)
      addAll(`SELECT DISTINCT teacher_user_id AS id FROM teacher_assignments WHERE division_id IN (${ph})`, ...divIds)
    }
  } else if (audienceType === 'selected_users') {
    addAll('SELECT user_id AS id FROM event_audience_users WHERE event_id = ?', eventId)
  }

  return [...uids]
}

function mapDbEventType(category) {
  if (category === 'Holiday' || category === 'Vacation' || category === 'Festival') return 'Holiday'
  if (category === 'Examination' || category === 'Exam') return 'Exam'
  return 'Event'
}

function dispatchEventNotifications(event, notifType = 'published', customTitle = null, customBody = null) {
  const recipientIds = resolveAudienceUserIds(event.id, event.audience_type || 'entire_school')
  const displayType = event.event_category || event.event_type
  const title = customTitle || `${displayType}: ${event.title}`
  const datePart = event.end_date && event.end_date !== event.event_date
    ? `${event.event_date} to ${event.end_date}`
    : event.event_date
  const timePart = event.is_all_day ? 'All Day' : `${event.start_time || ''}${event.end_time ? `–${event.end_time}` : ''}`.trim()
  const body = customBody || `${event.description || event.title} · ${datePart}${timePart ? ` (${timePart})` : ''}${event.location ? ` · ${event.location}` : ''}`

  const emailStatus = process.env.SMTP_HOST ? 'queued' : 'not_configured'
  const smsStatus = process.env.SMS_API_KEY ? 'queued' : 'not_configured'
  const pushStatus = process.env.VAPID_PUBLIC_KEY ? 'queued' : 'not_configured'

  const ins = db.prepare(`
    INSERT OR IGNORE INTO platform_notifications (
      event_id, recipient_user_id, notif_type, title, body,
      channel_in_app, channel_email, channel_sms, channel_push
    )
    VALUES (?, ?, ?, ?, ?, 'delivered', ?, ?, ?)
  `)
  let created = 0
  for (const uid of recipientIds) {
    const r = ins.run(event.id, uid, notifType, title.slice(0, 140), body.slice(0, 500), emailStatus, smsStatus, pushStatus)
    if (r.changes > 0) created += 1
  }
  return { total_recipients: recipientIds.length, notifications_created: created }
}

function syncEventAudience(eventId, body) {
  db.prepare('DELETE FROM event_audience_standards WHERE event_id = ?').run(eventId)
  db.prepare('DELETE FROM event_audience_divisions WHERE event_id = ?').run(eventId)
  db.prepare('DELETE FROM event_audience_users WHERE event_id = ?').run(eventId)

  const insStd = db.prepare('INSERT OR IGNORE INTO event_audience_standards (event_id, standard_id) VALUES (?, ?)')
  for (const id of (Array.isArray(body?.standard_ids) ? body.standard_ids : [])) {
    if (Number.isInteger(Number(id))) insStd.run(eventId, Number(id))
  }
  const insDiv = db.prepare('INSERT OR IGNORE INTO event_audience_divisions (event_id, division_id) VALUES (?, ?)')
  for (const id of (Array.isArray(body?.division_ids) ? body.division_ids : [])) {
    if (Number.isInteger(Number(id))) insDiv.run(eventId, Number(id))
  }
  const insUsr = db.prepare('INSERT OR IGNORE INTO event_audience_users (event_id, user_id) VALUES (?, ?)')
  for (const id of (Array.isArray(body?.user_ids) ? body.user_ids : [])) {
    if (Number.isInteger(Number(id))) insUsr.run(eventId, Number(id))
  }
}

const router = Router()
router.use(requireAuth)

// Audience metadata for Event Form
router.get('/meta', (_req, res) => {
  const standards = db.prepare('SELECT id, std_number, label FROM standards ORDER BY std_number').all()
  const divisions = db.prepare(`
    SELECT d.id, d.standard_id, st.label || '-' || d.name AS label
    FROM divisions d JOIN standards st ON st.id = d.standard_id
    ORDER BY st.std_number, d.name
  `).all()
  const users = db.prepare(`
    SELECT u.id, u.full_name, u.email, r.name AS role_name
    FROM users u JOIN roles r ON r.id = u.role_id
    WHERE u.is_active = 1
    ORDER BY r.name, u.full_name
  `).all()
  return res.json({ standards, divisions, users })
})

// Role & audience-filtered events list
router.get('/events', (req, res) => {
  const all = db.prepare(`
    SELECT e.*,
           (SELECT COUNT(*) FROM platform_notifications pn WHERE pn.event_id = e.id AND pn.notif_type = 'published') AS notified_count,
           (SELECT COUNT(*) FROM platform_notifications pn WHERE pn.event_id = e.id AND pn.notif_type = 'published' AND pn.is_read = 1) AS read_count,
           sf.original_name AS attachment_name
    FROM school_events e
    LEFT JOIN secure_files sf ON sf.id = e.attachment_file_id
    ORDER BY e.event_date DESC, e.id DESC
  `).all()

  if (req.user.role === 'Admin') {
    const enriched = all.map((e) => ({
      ...e,
      standard_ids: db.prepare('SELECT standard_id FROM event_audience_standards WHERE event_id = ?').all(e.id).map((x) => x.standard_id),
      division_ids: db.prepare('SELECT division_id FROM event_audience_divisions WHERE event_id = ?').all(e.id).map((x) => x.division_id),
      user_ids: db.prepare('SELECT user_id FROM event_audience_users WHERE event_id = ?').all(e.id).map((x) => x.user_id),
    }))
    return res.json({ events: enriched })
  }

  // Non-admins only see Published events targeted at them (strict server-side enforcement!)
  const visible = all.filter((e) => {
    if (e.status !== 'Published') return false
    const recipients = resolveAudienceUserIds(e.id, e.audience_type || 'entire_school')
    return recipients.includes(req.user.id)
  })
  return res.json({ events: visible })
})

// Create Event (supports all 8 action button categories + unlimited past/future dates + attachment + publish checkbox)
router.post('/events', requireRole('Admin'), (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 140)
  const eventType = VALID_TYPES.has(req.body?.event_type) ? req.body.event_type : 'Event'
  const eventDate = String(req.body?.event_date || '').trim()
  const endDate = String(req.body?.end_date || eventDate).trim()
  const startTime = String(req.body?.start_time || '').trim().slice(0, 10)
  const endTime = String(req.body?.end_time || '').trim().slice(0, 10)
  const isAllDay = req.body?.is_all_day === false ? 0 : 1
  const description = String(req.body?.description || '').trim().slice(0, 1000)
  const location = String(req.body?.location || '').trim().slice(0, 120)
  const attachmentFileId = req.body?.attachment_file_id ? Number(req.body.attachment_file_id) : null
  const organizer = String(req.body?.organizer || req.user.name || '').trim().slice(0, 100)
  const recurrence = String(req.body?.recurrence || 'none').trim().slice(0, 30)
  const reminderMinutes = Math.max(0, Number(req.body?.reminder_minutes ?? 60))
  const audienceType = VALID_AUDIENCES.has(req.body?.audience_type) ? req.body.audience_type : 'entire_school'
  const publishNow = req.body?.publish_across_platform !== false && req.body?.status !== 'Draft'
  const status = publishNow ? 'Published' : (VALID_STATUSES.has(req.body?.status) ? req.body.status : 'Draft')

  if (title.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return res.status(400).json({ error: 'Valid event title and start date (YYYY-MM-DD) are required.' })
  }
  if (endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < eventDate)) {
    return res.status(400).json({ error: 'End date must be on or after start date.' })
  }

  const r = db.prepare(`
    INSERT INTO school_events (
      title, event_type, event_category, event_date, end_date, start_time, end_time, is_all_day,
      description, location, attachment_file_id, organizer, recurrence, reminder_minutes,
      audience_type, status, publish_across_platform, created_by, published_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    title, mapDbEventType(eventType), eventType, eventDate, endDate || eventDate, startTime, endTime, isAllDay,
    description, location, attachmentFileId, organizer, recurrence, reminderMinutes,
    audienceType, status, publishNow ? 1 : 0, req.user.id,
    status === 'Published' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null
  )
  const eventId = Number(r.lastInsertRowid)
  syncEventAudience(eventId, req.body)

  // Integration: Examination events also appear in exams table (preventing duplicates via source_ref_id)
  if (eventType === 'Examination' && status === 'Published') {
    const activeAy = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').get()
    const examType = db.prepare('SELECT id FROM exam_types LIMIT 1').get()
    if (activeAy && examType) {
      const ex = db.prepare('INSERT INTO exams (academic_year_id, exam_type_id, name, start_date) VALUES (?, ?, ?, ?)')
        .run(activeAy.id, examType.id, title, eventDate)
      db.prepare("UPDATE school_events SET source_type = 'exam', source_ref_id = ? WHERE id = ?").run(ex.lastInsertRowid, eventId)
    }
  }

  let notifyResult = { total_recipients: 0, notifications_created: 0 }
  if (status === 'Published') {
    const event = db.prepare('SELECT * FROM school_events WHERE id = ?').get(eventId)
    notifyResult = dispatchEventNotifications(event, 'published')
  }

  logAudit(req.user.id, 'CALENDAR_EVENT_CREATED', 'school_events', eventId, `${eventType}: ${title} status=${status} notified=${notifyResult.notifications_created}`)
  return res.status(201).json({ ok: true, id: eventId, status, ...notifyResult })
})

// Edit event
router.put('/events/:id', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const cur = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  if (!cur) return res.status(404).json({ error: 'Event not found.' })

  const title = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 140) : cur.title
  const eventType = VALID_TYPES.has(req.body?.event_type) ? req.body.event_type : cur.event_type
  const eventDate = req.body?.event_date || cur.event_date
  const endDate = req.body?.end_date || cur.end_date || eventDate
  const startTime = req.body?.start_time !== undefined ? String(req.body.start_time) : cur.start_time
  const endTime = req.body?.end_time !== undefined ? String(req.body.end_time) : cur.end_time
  const isAllDay = req.body?.is_all_day !== undefined ? (req.body.is_all_day ? 1 : 0) : cur.is_all_day
  const description = req.body?.description !== undefined ? String(req.body.description) : cur.description
  const location = req.body?.location !== undefined ? String(req.body.location) : cur.location
  const organizer = req.body?.organizer !== undefined ? String(req.body.organizer) : cur.organizer
  const recurrence = req.body?.recurrence !== undefined ? String(req.body.recurrence) : cur.recurrence
  const reminderMinutes = req.body?.reminder_minutes !== undefined ? Number(req.body.reminder_minutes) : cur.reminder_minutes
  const audienceType = VALID_AUDIENCES.has(req.body?.audience_type) ? req.body.audience_type : cur.audience_type

  db.prepare(`
    UPDATE school_events
    SET title = ?, event_type = ?, event_category = ?, event_date = ?, end_date = ?, start_time = ?, end_time = ?, is_all_day = ?,
        description = ?, location = ?, organizer = ?, recurrence = ?, reminder_minutes = ?,
        audience_type = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(title, mapDbEventType(eventType), eventType, eventDate, endDate, startTime, endTime, isAllDay, description, location, organizer, recurrence, reminderMinutes, audienceType, id)
  if (req.body?.standard_ids || req.body?.division_ids || req.body?.user_ids) {
    syncEventAudience(id, req.body)
  }
  logAudit(req.user.id, 'CALENDAR_EVENT_UPDATED', 'school_events', id, title)
  return res.json({ ok: true })
})

// Publish / Cancel / Archive / Duplicate / Send Reminder / Status
router.post('/events/:id/publish', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const ev = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  if (!ev) return res.status(404).json({ error: 'Event not found.' })
  db.prepare("UPDATE school_events SET status = 'Published', publish_across_platform = 1, published_at = datetime('now') WHERE id = ?").run(id)
  const updated = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  const result = dispatchEventNotifications(updated, 'published')
  logAudit(req.user.id, 'CALENDAR_EVENT_PUBLISHED', 'school_events', id, `notified=${result.notifications_created}`)
  return res.json({ ok: true, ...result })
})

router.post('/events/:id/cancel', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const ev = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  if (!ev) return res.status(404).json({ error: 'Event not found.' })
  db.prepare("UPDATE school_events SET status = 'Cancelled', updated_at = datetime('now') WHERE id = ?").run(id)
  const result = dispatchEventNotifications(ev, 'cancelled', `CANCELLED: ${ev.title}`, `This event scheduled on ${ev.event_date} has been cancelled.`)
  logAudit(req.user.id, 'CALENDAR_EVENT_CANCELLED', 'school_events', id, `notified=${result.notifications_created}`)
  return res.json({ ok: true, ...result })
})

router.post('/events/:id/archive', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  db.prepare("UPDATE school_events SET status = 'Archived', updated_at = datetime('now') WHERE id = ?").run(id)
  logAudit(req.user.id, 'CALENDAR_EVENT_ARCHIVED', 'school_events', id, '')
  return res.json({ ok: true })
})

router.post('/events/:id/duplicate', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const src = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  if (!src) return res.status(404).json({ error: 'Event not found.' })
  const r = db.prepare(`
    INSERT INTO school_events (
      title, event_type, event_date, end_date, start_time, end_time, is_all_day,
      description, location, attachment_file_id, organizer, recurrence, reminder_minutes,
      audience_type, status, publish_across_platform, created_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', 0, ?)
  `).run(
    `${src.title} (Copy)`, src.event_type, src.event_date, src.end_date, src.start_time, src.end_time, src.is_all_day,
    src.description, src.location, src.attachment_file_id, src.organizer, src.recurrence, src.reminder_minutes,
    src.audience_type, req.user.id
  )
  const newId = Number(r.lastInsertRowid)
  logAudit(req.user.id, 'CALENDAR_EVENT_DUPLICATED', 'school_events', newId, `From #${id}`)
  return res.status(201).json({ ok: true, id: newId })
})

router.post('/events/:id/remind', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const ev = db.prepare('SELECT * FROM school_events WHERE id = ?').get(id)
  if (!ev) return res.status(404).json({ error: 'Event not found.' })
  const result = dispatchEventNotifications(ev, 'reminder', `Reminder: ${ev.title}`, `Upcoming ${ev.event_type} on ${ev.event_date}${ev.location ? ` at ${ev.location}` : ''}.`)
  logAudit(req.user.id, 'CALENDAR_EVENT_REMINDER', 'school_events', id, `reminded=${result.notifications_created}`)
  return res.json({ ok: true, ...result })
})

router.get('/events/:id/status', requireRole('Admin'), (req, res) => {
  const id = Number(req.params.id)
  const total = db.prepare('SELECT COUNT(*) AS c FROM platform_notifications WHERE event_id = ?').get(id).c
  const read = db.prepare('SELECT COUNT(*) AS c FROM platform_notifications WHERE event_id = ? AND is_read = 1').get(id).c
  const channels = db.prepare(`
    SELECT channel_in_app, channel_email, channel_sms, channel_push
    FROM platform_notifications WHERE event_id = ? LIMIT 1
  `).get(id) || { channel_in_app: 'pending', channel_email: 'not_configured', channel_sms: 'not_configured', channel_push: 'not_configured' }
  return res.json({ total, read, unread: Math.max(0, total - read), channels })
})

// Unified Global Notification Bell API (ALL roles, paginated!)
router.get('/notifications', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 15))
  const offset = (page - 1) * limit

  const items = db.prepare(`
    SELECT pn.id, pn.event_id, pn.notif_type, pn.title, pn.body, pn.is_read, pn.created_at,
           e.event_type, e.event_date
    FROM platform_notifications pn
    LEFT JOIN school_events e ON e.id = pn.event_id
    WHERE pn.recipient_user_id = ?
    ORDER BY pn.id DESC
    LIMIT ? OFFSET ?
  `).all(req.user.id, limit, offset)

  const unreadCount = db.prepare('SELECT COUNT(*) AS c FROM platform_notifications WHERE recipient_user_id = ? AND is_read = 0').get(req.user.id).c
  const total = db.prepare('SELECT COUNT(*) AS c FROM platform_notifications WHERE recipient_user_id = ?').get(req.user.id).c
  return res.json({ notifications: items, unread_count: unreadCount, total, page, limit })
})

router.patch('/notifications/:id/read', (req, res) => {
  const id = Number(req.params.id)
  db.prepare("UPDATE platform_notifications SET is_read = 1, read_at = datetime('now') WHERE id = ? AND recipient_user_id = ?")
    .run(id, req.user.id)
  return res.json({ ok: true })
})

router.patch('/notifications/read-all', (req, res) => {
  db.prepare("UPDATE platform_notifications SET is_read = 1, read_at = datetime('now') WHERE recipient_user_id = ? AND is_read = 0")
    .run(req.user.id)
  return res.json({ ok: true })
})

export default router
