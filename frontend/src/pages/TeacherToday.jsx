import React, { useEffect, useState } from 'react'
import { Bot, CheckSquare, Clock, FileText, GraduationCap, HelpCircle, MapPin } from 'lucide-react'
import { api } from '../api.js'

export default function TeacherToday({ user, onNavigate }) {
  const [dayPlan, setDayPlan] = useState(null)
  const [selectedDay, setSelectedDay] = useState('')
  const [loading, setLoading] = useState(true)
  const [resp, setResp] = useState(null)

  function load(day = '') {
    setLoading(true)
    const q = day ? `?day=${encodeURIComponent(day)}` : ''
    api(`/api/teacher/timetable/day${q}`)
      .then((d) => {
        setDayPlan(d)
        setSelectedDay(d.selected_day)
      })
      .catch(() => setDayPlan(null))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    api('/api/teacher-assignments/my-dashboard').then(setResp).catch(() => {})
  }, [])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Today’s Teaching Schedule</h1>
          <div className="muted">
            {user.full_name} · {dayPlan ? `Today is ${dayPlan.today} — showing ${selectedDay}` : 'Loading schedule…'}
          </div>
        </div>
        {dayPlan && (
          <div className="row-gap">
            {dayPlan.days.map((d) => (
              <button
                key={d}
                type="button"
                className={`btn btn-sm ${selectedDay === d ? 'btn-primary' : ''}`}
                onClick={() => load(d)}
              >
                {d.slice(0, 3)}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && <div className="card muted center">Loading today’s classes…</div>}

      {/* ROLE-AWARE RESPONSIBILITIES (Class Teacher + Subject Teacher in one login) */}
      {resp && (
        <div style={{ display: 'grid', gap: 16, marginBottom: 18 }}>
          {resp.is_class_teacher && (
            <div className="card" style={{ borderLeft: '4px solid #702C32' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0 }}>My Class Dashboard (Class Teacher / In-charge)</h3>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {resp.class_teacher_of.map((c) => c.class_label).join(', ')}
                  </div>
                </div>
                <span className="badge badge-green">Class Teacher</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 12 }}>
                {resp.class_teacher_of.map((c) => (
                  <React.Fragment key={c.id}>
                    <div style={{ padding: 10, borderRadius: 10, background: 'rgba(112,44,50,0.06)', textAlign: 'center' }}>
                      <div style={{ fontSize: 22, fontWeight: 800, color: '#60402F' }}>{c.student_count}</div>
                      <div className="muted" style={{ fontSize: 11 }}>{c.class_label} Students</div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: 'rgba(27,94,32,0.08)', textAlign: 'center' }}>
                      <div style={{ fontSize: 22, fontWeight: 800, color: '#1b5e20' }}>{c.present_today}/{c.marked_today}</div>
                      <div className="muted" style={{ fontSize: 11 }}>Present / Marked Today</div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: 'rgba(138,109,0,0.1)', textAlign: 'center' }}>
                      <div style={{ fontSize: 22, fontWeight: 800, color: '#8a6d00' }}>{c.pending_leaves}</div>
                      <div className="muted" style={{ fontSize: 11 }}>Pending Leaves</div>
                    </div>
                  </React.Fragment>
                ))}
              </div>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('students')}>My Class Students</button>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('attendance')}>Daily Class Attendance</button>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('marks')}>Overall Performance</button>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('comms')}>Parent Communication</button>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('comms')}>Class Announcements</button>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('reports')}>Class Reports</button>
              </div>
            </div>
          )}

          {resp.is_subject_teacher && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <h3 style={{ margin: 0 }}>My Assigned Classes &amp; Subjects</h3>
                <span className="badge badge-blue">Subject Teacher</span>
              </div>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                {resp.subject_assignments.map((sa) => (
                  <span key={sa.id} style={{ padding: '5px 10px', borderRadius: 8, background: 'rgba(112,44,50,0.08)', fontSize: 12.5 }}>
                    <strong>{sa.class_label}</strong> · {sa.subject_name} ({sa.student_count} students)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!loading && dayPlan && dayPlan.periods.length === 0 && (
        <div className="card center">
          <h3>No classes scheduled for {selectedDay}</h3>
          <p className="muted">Select another day above (e.g. Mon, Tue, Wed) to view classes and jump straight to posting homework.</p>
          <div className="row-gap" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => load('Monday')}>View Monday</button>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('homework')}>Open Homework</button>
          </div>
        </div>
      )}

      {!loading && dayPlan && dayPlan.periods.length > 0 && (
        <div className="grid-2">
          {dayPlan.periods.map((p) => (
            <div key={p.id} className="card">
              <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="badge badge-blue">
                  <Clock size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  {p.start_time} – {p.end_time}
                </span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  <MapPin size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                  {p.room_name}
                </span>
              </div>

              <h2 style={{ margin: '4px 0' }}>{p.subject_name}</h2>
              <div className="muted" style={{ marginBottom: 14 }}>
                {p.standard_label}-{p.division_name}
              </div>

              <div className="row-gap">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('homework', { division_id: String(p.division_id), subject_id: String(p.subject_id), label: `${p.standard_label}-${p.division_name} · ${p.subject_name}` })}
                >
                  <FileText size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Post Homework
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('manage-learning', { standard: String(p.standard_label).replace(/\D/g, '') || '5', item_type: 'GK Question', label: `${p.standard_label}-${p.division_name} · ${p.subject_name}` })}
                >
                  <HelpCircle size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Post Quiz
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate('attendance')}
                >
                  <CheckSquare size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Attendance
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate('marks')}
                >
                  <GraduationCap size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Marks
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate('ai-suite')}
                >
                  <Bot size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Lesson Plan
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
