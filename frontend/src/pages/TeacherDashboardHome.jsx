import React, { useEffect, useState } from 'react'
import {
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Users,
} from 'lucide-react'
import { api } from '../api.js'

export default function TeacherDashboardHome({ user, onNavigate }) {
  const [data, setData] = useState(null)

  function load() {
    api('/api/teacher-portal/dashboard').then(setData).catch(() => {})
  }
  useEffect(load, [])

  if (!data) return <div className="card muted center">Loading Teacher Dashboard…</div>
  const k = data.kpis || {}

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Teacher Dashboard</h1>
          <div className="muted">
            Welcome, <strong>{user.full_name}</strong> · {data.today_name}, {data.today} — live figures from database
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>

      {/* 4 Live KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <KpiCard icon={Users} label="Assigned Classes" value={k.assigned_classes || 0} color="#1d4ed8" />
        <KpiCard icon={GraduationCap} label="Assigned Students" value={k.assigned_students || 0} color="#1b5e20" />
        <KpiCard icon={BookOpen} label="Assigned Subjects" value={k.assigned_subjects || 0} color="#c2410c" />
        <KpiCard icon={ClipboardList} label="Pending Tasks" value={k.pending_tasks || 0} color="#702C32" />
      </div>

      {/* My Responsibilities */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>My Responsibilities</h3>
        <div style={{ display: 'grid', gap: 8 }}>
          {data.class_teacher_of.map((c) => (
            <div key={`ct-${c.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 10, background: 'rgba(112,44,50,0.06)' }}>
              <strong>Class Teacher – {c.class_label}</strong>
              <span className="badge badge-green">Assigned</span>
            </div>
          ))}
          {data.distinct_subjects.map((sub) => (
            <div key={`sub-${sub}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 10, background: 'rgba(112,44,50,0.06)' }}>
              <strong>Subject Teacher – {sub}</strong>
              <span className="badge badge-green">Assigned</span>
            </div>
          ))}
          {!data.is_class_teacher && !data.is_subject_teacher && (
            <div className="muted">No responsibilities assigned yet. Ask Root Admin to assign your classes or subjects.</div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Quick Actions</h3>
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('tp-att-mark')}><CheckSquare size={14} /> Mark Student Attendance</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('tp-hw-create')}><FileText size={14} /> Create Homework</button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-ex-enter')}><GraduationCap size={14} /> Enter Examination Marks</button>
          {data.is_class_teacher && (
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-cls-list')}><Users size={14} /> View My Class</button>
          )}
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-com-parents')}><MessageSquare size={14} /> Message Parents</button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('tp-tt-my')}><Calendar size={14} /> View Timetable</button>
        </div>
      </div>

      {/* 12 Live Dashboard Widgets */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {/* 4. Today's Timetable */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Clock size={17} /> Today&apos;s Timetable ({data.today_name})</h3>
          <table>
            <thead><tr><th>Time</th><th>Class</th><th>Subject</th></tr></thead>
            <tbody>
              {data.todays_timetable.map((t) => (
                <tr key={t.id}><td>{t.start_time}–{t.end_time}</td><td><strong>{t.class_label}</strong></td><td>{t.subject_name}</td></tr>
              ))}
              {data.todays_timetable.length === 0 && <tr><td colSpan={3} className="muted">No periods scheduled for {data.today_name}.</td></tr>}
            </tbody>
          </table>
        </div>

        {/* 1. My Assigned Classes & 2. My Assigned Subjects */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>My Assigned Classes &amp; Subjects</h3>
          {data.subject_assignments.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>No subject classes assigned.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.subject_assignments.map((sa) => (
                <li key={sa.id}><strong>{sa.class_label}</strong> — {sa.subject_name} ({sa.student_count} students)</li>
              ))}
            </ul>
          )}
        </div>

        {/* 5. Today's Attendance Status */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Today&apos;s Attendance Status</h3>
          {data.attendance_status.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span><strong>{a.class_label}</strong></span>
              <span>{a.present}/{a.total} present ({a.marked} marked)</span>
            </div>
          ))}
          {data.attendance_status.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No assigned classes.</div>}
        </div>

        {/* 6. Pending Homework Reviews */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Homework Reviews ({data.pending_hw_reviews.length})</h3>
          {data.pending_hw_reviews.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>All submitted homework is evaluated.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.pending_hw_reviews.map((h) => <li key={h.id}><strong>{h.student_name}</strong> — {h.title}</li>)}
            </ul>
          )}
        </div>

        {/* 7. Upcoming Examinations */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upcoming Examinations</h3>
          {data.upcoming_exams.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>No upcoming examinations scheduled.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.upcoming_exams.map((e) => <li key={e.id}><strong>{e.name}</strong> ({e.exam_type}) — {e.start_date}</li>)}
            </ul>
          )}
        </div>

        {/* 8. Student Performance Overview */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Student Performance Overview</h3>
          {data.student_performance.map((p) => (
            <div key={p.class_label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
              <span><strong>{p.class_label}</strong> ({p.marks_count} entries)</span>
              <span className="badge badge-blue">{p.avg_pct}% avg</span>
            </div>
          ))}
          {data.student_performance.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No exam marks entered yet.</div>}
        </div>

        {/* 9. Parent Messages */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Parent Messages</h3>
          {data.parent_messages.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>No recent parent messages.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.parent_messages.map((m) => <li key={m.id}><strong>{m.sender_name}:</strong> {String(m.body).slice(0, 60)}</li>)}
            </ul>
          )}
        </div>

        {/* 10. School Announcements */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Megaphone size={16} /> School Announcements</h3>
          {data.school_announcements.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>No announcements posted.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.school_announcements.map((a) => <li key={a.id}><strong>{a.title}</strong></li>)}
            </ul>
          )}
        </div>

        {/* 11. My Staff Attendance */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>My Staff Attendance</h3>
          {data.my_staff_attendance ? (
            <div style={{ fontSize: 13 }}>
              <div><strong>Last Recorded:</strong> {data.my_staff_attendance.date} — <span className="badge badge-green">{data.my_staff_attendance.status}</span></div>
              <div className="muted" style={{ marginTop: 4 }}>In: {data.my_staff_attendance.check_in_time || '—'} · Out: {data.my_staff_attendance.check_out_time || '—'}</div>
            </div>
          ) : <div className="muted" style={{ fontSize: 13 }}>No personal check-in recorded yet.</div>}
          <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => onNavigate('tp-lv-checkin')}>Check In / Check Out</button>
        </div>

        {/* 12. Upcoming School Events */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Upcoming School Events</h3>
          {data.upcoming_events.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>No upcoming school events.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.upcoming_events.map((ev) => <li key={ev.id}><strong>{ev.title}</strong> — {ev.event_date} ({ev.event_type})</li>)}
            </ul>
          )}
        </div>

        {/* My Notifications */}
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><Bell size={16} /> My Notifications</h3>
          {data.notifications.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>You are all caught up!</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {data.notifications.map((n) => <li key={n.id}><strong>{n.title}</strong> {!n.is_read && <span className="badge badge-gold">New</span>}</li>)}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, color }) {
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ width: 42, height: 42, borderRadius: 12, background: `${color}18`, color, display: 'grid', placeItems: 'center' }}>
        <Icon size={20} />
      </div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1.1 }}>{value}</div>
        <div className="muted" style={{ fontSize: 12 }}>{label}</div>
      </div>
    </div>
  )
}
