import React, { useEffect, useState } from 'react'
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { api } from '../api.js'

export default function TeacherTodaysOverview({ user, onNavigate }) {
  const todayIso = new Date().toISOString().slice(0, 10)
  const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10)

  const [date, setDate] = useState(todayIso)
  const [divisionId, setDivisionId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [responsibility, setResponsibility] = useState('all')
  const [taskFilter, setTaskFilter] = useState('all')
  const [data, setData] = useState(null)

  function load() {
    const q = new URLSearchParams({ date, responsibility })
    if (divisionId) q.set('division_id', divisionId)
    if (subjectId) q.set('subject_id', subjectId)
    api(`/api/teacher-portal/todays-overview?${q.toString()}`).then(setData).catch(() => {})
  }

  useEffect(() => {
    load()
    const timer = setInterval(load, 30000)
    return () => clearInterval(timer)
  }, [date, divisionId, subjectId, responsibility])

  if (!data) return <div className="card muted center">Loading Today&apos;s Overview…</div>
  const k = data.kpis || {}
  const filteredTasks = (data.tasks || []).filter((t) => {
    if (taskFilter === 'pending') return t.status === 'Pending' || t.status === 'Upcoming'
    if (taskFilter === 'completed') return t.status === 'Completed'
    return true
  })

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            Today&apos;s Overview
            <span className="badge badge-green">Daily summary</span>
          </h1>
          <div className="muted">
            {user.full_name} · {data.day_name}, {data.date} — live school data (auto-refreshes every 30s)
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>

      {/* Filter Bar */}
      <div className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className={`btn btn-sm ${date === todayIso ? 'btn-primary' : ''}`} onClick={() => setDate(todayIso)}>Today</button>
        <button type="button" className={`btn btn-sm ${date === tomorrowIso ? 'btn-primary' : ''}`} onClick={() => setDate(tomorrowIso)}>Tomorrow</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
          <option value="">All Classes</option>
          {(data.filters?.classes || []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">All Subjects</option>
          {(data.filters?.subjects || []).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={responsibility} onChange={(e) => setResponsibility(e.target.value)}>
          <option value="all">My Responsibilities (All)</option>
          <option value="class">Class Teacher Only</option>
          <option value="subject">Subject Teacher Only</option>
        </select>
        <select value={taskFilter} onChange={(e) => setTaskFilter(e.target.value)}>
          <option value="all">All Tasks</option>
          <option value="pending">Pending Tasks</option>
          <option value="completed">Completed Tasks</option>
        </select>
      </div>

      {/* 4 Live KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <KpiCard label="Today's Classes" value={k.todays_classes || 0} sub={`${k.completed_classes || 0} completed · ${k.remaining_classes || 0} remaining`} color="#1d4ed8" />
        <KpiCard label="Attendance" value={`${k.attendance_present || 0}/${k.attendance_total || 0}`} sub={`${k.attendance_unrecorded || 0} absent or not recorded`} color="#1b5e20" />
        <KpiCard label="Homework to Review" value={k.homework_to_review || 0} sub="Pending submissions" color="#c2410c" />
        <KpiCard label="Parent Messages" value={k.parent_messages || 0} sub={`${k.unread_notifications || 0} unread alerts`} color="#702C32" />
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('tp-att-mark')}><CheckSquare size={14} /> Mark Attendance</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('tp-hw-create')}><FileText size={14} /> Create Homework</button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-ex-enter')}><GraduationCap size={14} /> Enter Marks</button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-com-parents')}><MessageSquare size={14} /> Message Parents</button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-tt-my')}><Calendar size={14} /> Full Timetable</button>
        </div>
      </div>

      {/* Role-Specific Panels: Class Teacher + Subject Teacher */}
      {((responsibility !== 'subject' && (data.class_teacher_of || []).length > 0) ||
        (responsibility !== 'class' && (data.subject_assignments || []).length > 0)) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {responsibility !== 'subject' && (data.class_teacher_of || []).length > 0 && (
            <div className="card" style={{ borderLeft: '4px solid #702C32' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ margin: 0 }}>Class Teacher — {data.class_teacher_of.map((c) => c.class_label).join(', ')}</h3>
                <span className="badge badge-green">Class In-charge</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, display: 'grid', gap: 4 }}>
                <li>Attendance: <strong>{k.attendance_present || 0}/{k.attendance_total || 0}</strong> present today</li>
                <li>Student Updates: <strong>{(data.student_updates || []).length}</strong> absence/late alert(s)</li>
                <li>Parent Messages: <strong>{(data.parent_messages || []).length}</strong> message(s)</li>
                <li>Overall Homework &amp; Announcements ready below</li>
              </ul>
            </div>
          )}
          {responsibility !== 'class' && (data.subject_assignments || []).length > 0 && (
            <div className="card" style={{ borderLeft: '4px solid #1d4ed8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ margin: 0 }}>Subject Teacher — {[...new Set(data.subject_assignments.map((s) => s.subject_name))].join(', ')}</h3>
                <span className="badge badge-blue">Subject Role</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, display: 'grid', gap: 4 }}>
                <li>Today&apos;s Periods: <strong>{k.todays_classes || 0}</strong> across assigned divisions</li>
                <li>Homework Reviews Pending: <strong>{k.homework_to_review || 0}</strong></li>
                <li>Assigned Divisions: <strong>{[...new Set(data.subject_assignments.map((s) => s.class_label))].join(', ')}</strong></li>
                <li>Upcoming Exams/Tests: <strong>{(data.upcoming_exams || []).length}</strong></li>
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Today's Timetable */}
      <div className="card">
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Clock size={17} /> Today&apos;s Timetable ({data.day_name})</h3>
        <table>
          <thead><tr><th>Period</th><th>Time</th><th>Class</th><th>Subject</th><th>Room</th><th>Status</th></tr></thead>
          <tbody>
            {data.timetable.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.period_no}</strong></td>
                <td>{p.start_time}–{p.end_time}</td>
                <td><strong>{p.class_label}</strong></td>
                <td>{p.subject_name}</td>
                <td>{p.room_name}</td>
                <td><span className={`badge ${p.status === 'Completed' ? 'badge-green' : 'badge-blue'}`}>{p.status}</span></td>
              </tr>
            ))}
            {data.timetable.length === 0 && <tr><td colSpan={6} className="muted">No classes scheduled for {data.day_name} with the selected filters.</td></tr>}
          </tbody>
        </table>
      </div>

      {/* Remaining Sections Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {/* Today's Tasks */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Today&apos;s Tasks ({filteredTasks.length})</h3>
          {filteredTasks.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No tasks match this filter.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: 'grid', gap: 6 }}>
              {filteredTasks.map((t) => (
                <li key={t.id}>
                  <span className={`badge ${t.status === 'Completed' ? 'badge-green' : t.status === 'Upcoming' ? 'badge-blue' : 'badge-red'}`} style={{ marginRight: 6 }}>{t.status}</span>
                  {t.label}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Class Attendance */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Class Attendance ({data.date})</h3>
          {data.attendance_by_class.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span><strong>{a.class_label}</strong></span>
              <span>{a.present}/{a.total} present · {a.absent} absent ({a.marked} marked)</span>
            </div>
          ))}
          {data.attendance_by_class.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No classes match the filter.</div>}
        </div>

        {/* Student Updates */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Student Updates (Absences / Late)</h3>
          {data.student_updates.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No absences or late arrivals on {data.date}.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.student_updates.map((u) => (
                <li key={u.id}><strong>{u.student_name}</strong> ({u.class_label}) — <span className="badge badge-gold">{u.status}</span></li>
              ))}
            </ul>
          )}
        </div>

        {/* Homework Overview */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Homework Overview</h3>
          {data.homework_list.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No homework posted yet.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.homework_list.map((h) => (
                <li key={h.id}><strong>{h.title}</strong> ({h.class_label} · {h.subject_name}) — {h.submitted_count} submitted, {h.pending_review} pending</li>
              ))}
            </ul>
          )}
        </div>

        {/* Examination Updates */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Examination Updates</h3>
          {data.upcoming_exams.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No upcoming examinations.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.upcoming_exams.map((e) => <li key={e.id}><strong>{e.name}</strong> ({e.exam_type}) — {e.start_date}</li>)}
            </ul>
          )}
        </div>

        {/* Smart Learning Updates */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles size={16} /> Smart Learning Updates</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center', fontSize: 12 }}>
            <div><strong>{data.smart_learning.abacus}</strong><div className="muted">Abacus</div></div>
            <div><strong>{data.smart_learning.vedic}</strong><div className="muted">Vedic</div></div>
            <div><strong>{data.smart_learning.brain_gym}</strong><div className="muted">Brain Gym</div></div>
            <div><strong>{data.smart_learning.quizzes}</strong><div className="muted">Quizzes</div></div>
            <div><strong>{data.smart_learning.ai_teacher}</strong><div className="muted">AI Teacher</div></div>
          </div>
        </div>

        {/* Parent Communication */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Parent Communication</h3>
          {data.parent_messages.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No recent messages.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.parent_messages.map((m) => <li key={m.id}><strong>{m.sender_name}:</strong> {String(m.body).slice(0, 60)}</li>)}
            </ul>
          )}
        </div>

        {/* Upcoming Events */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upcoming Events</h3>
          {data.upcoming_events.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No upcoming school events.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.upcoming_events.map((ev) => <li key={ev.id}><strong>{ev.title}</strong> — {ev.event_date} ({ev.event_type})</li>)}
            </ul>
          )}
        </div>

        {/* Announcements */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Megaphone size={16} /> Announcements</h3>
          {data.announcements.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No announcements.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.announcements.map((a) => <li key={a.id}><strong>{a.title}</strong></li>)}
            </ul>
          )}
        </div>

        {/* Today's Notifications */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Bell size={16} /> Today&apos;s Notifications</h3>
          {data.notifications.length === 0 ? <div className="muted" style={{ fontSize: 13 }}>No new notifications.</div> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.notifications.map((n) => <li key={n.id}><strong>{n.title}</strong> {!n.is_read && <span className="badge badge-gold">New</span>}</li>)}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function KpiCard({ label, value, sub, color }) {
  return (
    <div className="card">
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color, lineHeight: 1.1 }}>{value}</div>
      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{sub}</div>
    </div>
  )
}
