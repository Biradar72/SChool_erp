import React, { useEffect, useState } from 'react'
import { Award, BookOpen, CheckCircle2, Sparkles } from 'lucide-react'
import { api } from '../api.js'

export function ChildMySubjectsView({ activeChild, onNavigate }) {
  const [chapters, setChapters] = useState([])

  useEffect(() => {
    api('/api/teacher-portal/syllabus')
      .then((d) => setChapters(d.chapters || []))
      .catch(() => {})
  }, [activeChild?.id])

  const stdLabel = activeChild ? `Standard ${activeChild.std_number}` : ''
  const myChapters = stdLabel ? chapters.filter((c) => !c.standard_label || c.standard_label === stdLabel) : chapters
  const bySubject = {}
  for (const ch of myChapters) {
    const key = ch.subject_name || 'General'
    if (!bySubject[key]) bySubject[key] = []
    bySubject[key].push(ch)
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={24} /> My Subjects
          </h1>
          <div className="muted">
            {activeChild ? `${activeChild.full_name} · Standard ${activeChild.std_number}-${activeChild.division_name} · Approved Maharashtra Board curriculum` : 'Select a child'}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
        {Object.entries(bySubject).map(([subject, list]) => (
          <div key={subject} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>{subject}</h3>
              <span className="badge badge-blue">{list.length} chapter(s)</span>
            </div>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13, display: 'grid', gap: 4 }}>
              {list.map((ch) => (
                <li key={ch.id}>
                  {ch.title}{' '}
                  {ch.status === 'Completed' && <span className="badge badge-green" style={{ fontSize: 10 }}>Done</span>}
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('ai-teacher')}>
              <Sparkles size={13} /> Ask AI About {subject}
            </button>
          </div>
        ))}
        {Object.keys(bySubject).length === 0 && (
          <div className="card muted">Approved curriculum chapters will appear here once uploaded by your teacher and approved by the school.</div>
        )}
      </div>
    </div>
  )
}

export function ChildMyProgressView({ activeChild }) {
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    if (!activeChild?.id) return
    api(`/api/student-mgmt/students/${activeChild.id}/profile`)
      .then(setProfile)
      .catch(() => {})
  }, [activeChild?.id])

  const lp = profile?.learning_progress || {}
  const att = profile?.attendance_summary || {}

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Award size={24} /> My Learning Progress
          </h1>
          <div className="muted">
            {activeChild ? `${activeChild.full_name} · Standard ${activeChild.std_number}-${activeChild.division_name}` : 'Select a child'}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <Kpi label="Attendance %" value={`${att.attendance_pct || 0}%`} color="#1b5e20" />
        <Kpi label="Abacus Attempts" value={lp.abacus?.attempts || 0} color="#1d4ed8" />
        <Kpi label="Vedic Maths" value={lp.vedic?.methods || 0} color="#c2410c" />
        <Kpi label="Brain Gym" value={lp.brain_gym?.sessions || 0} color="#702C32" />
        <Kpi label="Quizzes Completed" value={lp.quizzes?.attempts || 0} color="#1b5e20" />
        <Kpi label="Reading & Writing" value={lp.writing?.submissions || 0} color="#8a6d00" />
        <Kpi label="AI Teacher Sessions" value={lp.ai_teacher?.sessions || 0} color="#1d4ed8" />
      </div>

      {profile?.certificates?.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle2 size={17} /> Achievements &amp; Certificates</h3>
          <table>
            <thead><tr><th>Certificate</th><th>Cert No</th><th>Issued</th></tr></thead>
            <tbody>
              {profile.certificates.map((c) => <tr key={c.id}><td><strong>{c.cert_type}</strong></td><td>{c.cert_no}</td><td>{c.issued_at}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, color = '#60402F' }) {
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
      <div className="muted" style={{ fontSize: 11.5 }}>{label}</div>
    </div>
  )
}
