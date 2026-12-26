import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Dashboard({ user, activeChild, onNavigate }) {
  const [stats, setStats] = useState([])
  const [dayPlan, setDayPlan] = useState(null)
  const [selectedDay, setSelectedDay] = useState('')
  const [notifMsg, setNotifMsg] = useState('')
  const [notifs, setNotifs] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [browserPerm, setBrowserPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  const isTeacher = user.role === 'Teacher'

  useEffect(() => {
    const q = user.role === 'Parent' && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/dashboard${q}`).then((d) => setStats(d.stats || [])).catch(() => {})
  }, [user.role, activeChild?.id])

  function loadDayTimetable(day = '') {
    const q = day ? `?day=${encodeURIComponent(day)}` : ''
    api(`/api/teacher/timetable/day${q}`)
      .then((d) => {
        setDayPlan(d)
        setSelectedDay(d.selected_day)
      })
      .catch(() => {})
  }

  function loadNotifications(firePopup = false) {
    if (!isTeacher) return
    api('/api/teacher/notifications').then((d) => {
      const list = d.notifications || []
      setUnreadCount(d.unread_count || 0)
      setNotifs(list)
      if (firePopup && list[0] && list[0].is_read === 0 && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(list[0].title, { body: list[0].body })
      }
    }).catch(() => {})
  }

  async function enableBrowserAlerts() {
    if (typeof Notification === 'undefined') {
      setNotifMsg('Browser notifications are not supported in this browser.')
      return
    }
    const perm = await Notification.requestPermission()
    setBrowserPerm(perm)
    setNotifMsg(perm === 'granted' ? 'Direct browser/phone notifications enabled!' : 'Notification permission was blocked by the browser.')
  }

  async function testDirectNotification() {
    await api('/api/teacher/notifications/test', { method: 'POST' })
    setNotifMsg('Test notification sent to your bell & dashboard' + (browserPerm === 'granted' ? '!' : '.'))
    loadNotifications(true)
  }

  async function markRead(id) {
    await api(`/api/teacher/notifications/${id}/read`, { method: 'PATCH' })
    loadNotifications(false)
  }

  async function markAllRead() {
    await api('/api/teacher/notifications/read-all', { method: 'PATCH' })
    loadNotifications(false)
  }

  useEffect(() => {
    if (isTeacher || user.role === 'Admin') {
      loadDayTimetable()
      loadNotifications(false)
    }
    if (!isTeacher) return
    const t = setInterval(() => loadNotifications(false), 30000)
    return () => clearInterval(t)
  }, [user.role])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Welcome, {user.full_name}</h1>
          <div className="muted">
            Role: <strong>{user.role}</strong>
            {user.role === 'Parent' && activeChild && ` · Viewing: ${activeChild.full_name} (${activeChild.standard_label}-${activeChild.division_name})`}
            {isTeacher && ` · ${user.assigned_divisions?.length || 0} assigned subject-classes`}
          </div>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 20 }}>
        {stats.map((s) => (
          <div className="card" key={s.label}>
            <div className="muted">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Automatic Day-Wise Timetable right on the Teacher / Admin Dashboard */}
      {(isTeacher || user.role === 'Admin') && dayPlan && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="page-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 style={{ margin: 0 }}>📅 {isTeacher ? 'My' : 'School'} Day-Wise Timetable — {selectedDay}</h3>
              <div className="muted">Automatically opens today ({dayPlan.today}). Switch day below.</div>
            </div>
            <div className="row-gap">
              {dayPlan.days.map((d) => (
                <button key={d} className={`btn btn-sm ${selectedDay === d ? 'btn-primary' : ''}`} onClick={() => loadDayTimetable(d)}>
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <table>
            <thead>
              <tr><th>Time</th><th>Class</th><th>Subject</th><th>Room</th>{user.role === 'Admin' && <th>Teacher</th>}</tr>
            </thead>
            <tbody>
              {dayPlan.periods.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.start_time} – {p.end_time}</strong></td>
                  <td>{p.standard_label}-{p.division_name}</td>
                  <td>{p.subject_name}</td>
                  <td>{p.room_name}</td>
                  {user.role === 'Admin' && <td>{p.teacher_name}</td>}
                </tr>
              ))}
              {!dayPlan.periods.length && (
                <tr><td colSpan={user.role === 'Admin' ? 5 : 4} className="muted">No classes scheduled for {selectedDay}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Direct App & Browser/Phone Notifications (NO Chat ID needed — Teachers ONLY!) */}
      {isTeacher && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>🔔 Direct Class Notifications (Teachers Only)</h3>
            <div className="row-gap">
              <span className={`badge ${unreadCount > 0 ? 'badge-red' : 'badge-green'}`}>
                {unreadCount} unread
              </span>
              <span className={`badge ${browserPerm === 'granted' ? 'badge-green' : 'badge-yellow'}`}>
                {browserPerm === 'granted' ? 'Browser Alerts ON' : 'Alerts Off'}
              </span>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 0 }}>
            Automatic reminders appear here <strong>10 minutes before each class</strong> — no Telegram Chat ID or SMS needed.
          </p>
          {notifMsg && <div className="alert alert-ok">{notifMsg}</div>}
          <div className="row-gap" style={{ marginBottom: 12 }}>
            {browserPerm !== 'granted' && (
              <button className="btn btn-primary btn-sm" onClick={enableBrowserAlerts}>
                Enable Phone / Browser Alerts
              </button>
            )}
            <button className="btn btn-sm" onClick={testDirectNotification}>Send Test Notification</button>
            {unreadCount > 0 && (
              <button className="btn btn-sm" onClick={markAllRead}>Mark All Read</button>
            )}
          </div>

          {notifs.length > 0 ? (
            <div>
              {notifs.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className="row-gap"
                  style={{
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderBottom: '1px solid var(--border)',
                    background: n.is_read ? 'transparent' : '#F5E6D8',
                    borderRadius: 6,
                    marginBottom: 4,
                  }}
                >
                  <div>
                    <strong>{n.title}</strong>: {n.body}
                    <div className="muted" style={{ fontSize: '0.78rem' }}>{n.created_at}</div>
                  </div>
                  {!n.is_read && <button className="btn btn-sm" onClick={() => markRead(n.id)}>Mark Read</button>}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>No class notifications yet. Click <strong>Send Test Notification</strong> to try it.</p>
          )}
        </div>
      )}

      <div className="card">
        <h3>Quick Access</h3>
        <div className="row-gap">
          {user.role === 'Parent' && (
            <button className="btn btn-primary" onClick={() => onNavigate('today')}>▶️ Today’s Lesson</button>
          )}
          <button className="btn btn-primary" onClick={() => onNavigate('abacus')}>🧮 Abacus Academy</button>
          <button className="btn btn-primary" onClick={() => onNavigate('academy')}>📚 GK Academy</button>
          <button className="btn" onClick={() => onNavigate('homework')}>📖 Homework</button>
          <button className="btn" onClick={() => onNavigate('marks')}>🎓 Results</button>
          {(isTeacher || user.role === 'Admin') && (
            <button className="btn" onClick={() => onNavigate('content-hub')}>🗂️ Content Hub</button>
          )}
          {user.role === 'Admin' && (
            <button className="btn" onClick={() => onNavigate('audit')}>🛡️ Audit Logs</button>
          )}
        </div>
      </div>
    </div>
  )
}
