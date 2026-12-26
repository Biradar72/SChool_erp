import { db, } from './db.js'
import { logAudit } from './auth.js'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function getTodayWeekday() {
  return DAYS[new Date().getDay()]
}

export function initTelegramReminders() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS teacher_telegram_settings (
      teacher_user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      telegram_chat_id TEXT DEFAULT '',
      reminder_minutes_before INTEGER NOT NULL DEFAULT 10 CHECK(reminder_minutes_before BETWEEN 1 AND 60),
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS telegram_reminder_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      timetable_id INTEGER REFERENCES timetables(id) ON DELETE SET NULL,
      sent_date TEXT NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('sent', 'simulated', 'failed')),
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(teacher_user_id, timetable_id, sent_date)
    );

    -- Direct In-App & Browser/Phone Push Notifications (Teachers ONLY — no Chat ID needed!)
    CREATE TABLE IF NOT EXISTS teacher_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      timetable_id INTEGER REFERENCES timetables(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `)

  // Seed default reminder setting for seeded teacher (ready to plug in real Chat ID)
  const teacher = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher' LIMIT 1").get()
  if (teacher) {
    db.prepare(`
      INSERT OR IGNORE INTO teacher_telegram_settings (teacher_user_id, telegram_chat_id, reminder_minutes_before, enabled)
      VALUES (?, '', 10, 1)
    `).run(teacher.id)
  }
}

export async function sendTelegramAlert(teacherUserId, message, timetableId = null) {
  // STRICT SAFETY CHECK: Reminders pull teacher phone from DB & go to TEACHERS ONLY (never students/parents!)
  const user = db.prepare('SELECT u.id, u.full_name, u.phone, r.name AS role_name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?').get(teacherUserId)
  if (!user || user.role_name !== 'Teacher') {
    return { mode: 'blocked', error: 'Reminders are restricted to Teachers only.' }
  }

  const settings = db.prepare('SELECT * FROM teacher_telegram_settings WHERE teacher_user_id = ?').get(teacherUserId)
  const chatId = String(settings?.telegram_chat_id || '').trim()
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim()
  const today = new Date().toISOString().slice(0, 10)
  const targetInfo = `phone=${user.phone || 'not-set'}`

  let mode = 'simulated'
  if (botToken && chatId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'HTML' }),
      })
      mode = res.ok ? 'sent' : 'failed'
    } catch {
      mode = 'failed'
    }
  }

  if (timetableId) {
    db.prepare(`
      INSERT OR IGNORE INTO telegram_reminder_logs (teacher_user_id, timetable_id, sent_date, mode, message)
      VALUES (?, ?, ?, ?, ?)
    `).run(teacherUserId, timetableId, today, mode, message)
  } else {
    db.prepare(`
      INSERT INTO telegram_reminder_logs (teacher_user_id, timetable_id, sent_date, mode, message)
      VALUES (?, NULL, ?, ?, ?)
    `).run(teacherUserId, today, mode, message)
  }

  // ALWAYS create a direct in-app/browser notification for the teacher (zero Chat ID needed!)
  db.prepare(`
    INSERT INTO teacher_notifications (teacher_user_id, timetable_id, title, body)
    VALUES (?, ?, ?, ?)
  `).run(teacherUserId, timetableId, 'Class Reminder', message)

  logAudit(teacherUserId, 'TEACHER_NOTIFICATION', 'teacher_notifications', timetableId, `mode=${mode} ${targetInfo}`)
  return { mode, phone: user.phone || null, message }
}

// Automatically links a teacher's Telegram Chat ID when they share their phone number with the bot
export async function syncTeacherChatIdsFromBot() {
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim()
  if (!botToken) return
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates`)
    const data = await res.json()
    for (const upd of data.result || []) {
      const contact = upd.message?.contact
      if (!contact?.phone_number || !upd.message?.chat?.id) continue
      const digits = String(contact.phone_number).replace(/\D/g, '').slice(-10)
      const teacher = db.prepare(`
        SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
        WHERE r.name = 'Teacher' AND REPLACE(u.phone, ' ', '') LIKE ?
      `).get(`%${digits}`)
      if (teacher) {
        db.prepare(`
          INSERT INTO teacher_telegram_settings (teacher_user_id, telegram_chat_id, reminder_minutes_before, enabled)
          VALUES (?, ?, 10, 1)
          ON CONFLICT(teacher_user_id) DO UPDATE SET telegram_chat_id = excluded.telegram_chat_id
        `).run(teacher.id, String(upd.message.chat.id))
      }
    }
  } catch {
    // Ignore transient network errors
  }
}

function minutesSinceMidnight(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export async function runReminderCheck() {
  const now = new Date()
  const dayName = DAYS[now.getDay()]
  const today = now.toISOString().slice(0, 10)
  const nowMins = now.getHours() * 60 + now.getMinutes()

  const dueClasses = db.prepare(`
    SELECT t.id AS timetable_id, t.teacher_user_id, t.start_time, t.end_time,
           sub.name AS subject_name, st.label AS standard_label, d.name AS division_name,
           r.name AS room_name, ts.reminder_minutes_before, ts.enabled
    FROM timetables t
    JOIN users u ON u.id = t.teacher_user_id
    JOIN roles rl ON rl.id = u.role_id AND rl.name = 'Teacher'
    JOIN teacher_telegram_settings ts ON ts.teacher_user_id = t.teacher_user_id
    JOIN subjects sub ON sub.id = t.subject_id
    JOIN divisions d ON d.id = t.division_id
    JOIN standards st ON st.id = d.standard_id
    JOIN rooms r ON r.id = t.room_id
    WHERE t.day_of_week = ? AND ts.enabled = 1
  `).all(dayName)

  for (const cls of dueClasses) {
    const startMins = minutesSinceMidnight(cls.start_time)
    const diff = startMins - nowMins
    if (diff > 0 && diff <= cls.reminder_minutes_before) {
      const alreadySent = db.prepare(
        'SELECT 1 FROM telegram_reminder_logs WHERE teacher_user_id = ? AND timetable_id = ? AND sent_date = ?'
      ).get(cls.teacher_user_id, cls.timetable_id, today)
      if (!alreadySent) {
        const text = `⏰ Class Reminder (${diff} min): ${cls.subject_name} for ${cls.standard_label}-${cls.division_name} in ${cls.room_name} (${cls.start_time}–${cls.end_time}).`
        await sendTelegramAlert(cls.teacher_user_id, text, cls.timetable_id)
      }
    }
  }
}

export function startTelegramScheduler() {
  const timer = setInterval(() => {
    syncTeacherChatIdsFromBot().then(() => runReminderCheck()).catch(() => {})
  }, 60 * 1000)
  timer.unref?.()
}
