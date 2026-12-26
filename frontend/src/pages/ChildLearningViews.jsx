import React, { useEffect, useState } from 'react'
import { Award, BookOpen, CheckCircle2, FileText, Sparkles } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api.js'

export function ChildMySubjectsView({ activeChild, onNavigate }) {
  const [chapters, setChapters] = useState([])
  const [summaryModal, setSummaryModal] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)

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

  async function openAiSummary(subject, chapterTitle) {
    setLoadingSummary(true)
    setSummaryModal({ subject, chapter: chapterTitle, text: 'Generating friendly summary…' })
    try {
      const r = await api('/api/ai/chapter-summary', {
        method: 'POST',
        body: JSON.stringify({ subject, chapter: chapterTitle, standard: activeChild?.std_number || 5 }),
      })
      setSummaryModal({ subject, chapter: chapterTitle, text: r.summary, source: r.source })
    } catch (e) {
      setSummaryModal({ subject, chapter: chapterTitle, text: e.message })
    } finally {
      setLoadingSummary(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={24} /> My Subjects &amp; Digital Library
          </h1>
          <div className="muted">
            {activeChild ? `${activeChild.full_name} · Standard ${activeChild.std_number}-${activeChild.division_name} · B.T. Shahani Navin Hind English Primary School` : 'Select a child'}
          </div>
        </div>
      </div>

      {summaryModal && (
        <div className="card" style={{ border: '2px solid #702C32' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>{summaryModal.subject} — {summaryModal.chapter}</h3>
            <button type="button" className="btn btn-sm" onClick={() => setSummaryModal(null)}>Close</button>
          </div>
          <div style={{ whiteSpace: 'pre-line', fontSize: 13.5, lineHeight: 1.55 }}>
            {loadingSummary ? 'Please wait…' : summaryModal.text}
          </div>
          {summaryModal.source && (
            <span className="badge badge-blue" style={{ marginTop: 8 }}>
              {summaryModal.source === 'gemini' ? 'Powered by Gemini AI' : 'Guided Template Mode'}
            </span>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {Object.entries(bySubject).map(([subject, list]) => {
          const done = list.filter((c) => c.status === 'Completed').length
          const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0
          return (
            <div key={subject} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <h3 style={{ margin: 0 }}>{subject}</h3>
                <span className="badge badge-blue">{list.length} chapters · {pct}%</span>
              </div>
              <div style={{ height: 8, borderRadius: 99, background: 'rgba(112,44,50,0.12)', overflow: 'hidden', marginBottom: 10 }}>
                <div style={{ height: '100%', width: `${pct}%`, background: '#702C32', borderRadius: 99 }} />
              </div>
              <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13, display: 'grid', gap: 6 }}>
                {list.map((ch) => (
                  <li key={ch.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span>
                      {ch.title}{' '}
                      {ch.status === 'Completed' && <span className="badge badge-green" style={{ fontSize: 10 }}>Done</span>}
                    </span>
                    <button type="button" className="btn btn-sm" onClick={() => openAiSummary(subject, ch.title)}>
                      <FileText size={12} /> Summary
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('ai-teacher')}>
                <Sparkles size={13} /> Ask AI About {subject}
              </button>
            </div>
          )
        })}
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

  const chartData = [
    { name: 'Abacus', count: lp.abacus?.attempts || 0 },
    { name: 'Vedic', count: lp.vedic?.methods || 0 },
    { name: 'Brain Gym', count: lp.brain_gym?.sessions || 0 },
    { name: 'Quizzes', count: lp.quizzes?.attempts || 0 },
    { name: 'Writing', count: lp.writing?.submissions || 0 },
    { name: 'AI Tutor', count: lp.ai_teacher?.sessions || 0 },
  ]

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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <Kpi label="Attendance %" value={`${att.attendance_pct || 0}%`} color="#1b5e20" />
        <Kpi label="Abacus Attempts" value={lp.abacus?.attempts || 0} color="#1d4ed8" />
        <Kpi label="Vedic Maths" value={lp.vedic?.methods || 0} color="#c2410c" />
        <Kpi label="Brain Gym" value={lp.brain_gym?.sessions || 0} color="#702C32" />
        <Kpi label="Quizzes Completed" value={lp.quizzes?.attempts || 0} color="#1b5e20" />
        <Kpi label="Reading & Writing" value={lp.writing?.submissions || 0} color="#8a6d00" />
        <Kpi label="AI Teacher Sessions" value={lp.ai_teacher?.sessions || 0} color="#1d4ed8" />
      </div>

      {/* Recharts Visual Activity Chart */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>My Learning Activity Chart</h3>
        <div style={{ width: '100%', height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(112,44,50,0.12)" />
              <XAxis dataKey="name" tick={{ fill: '#60402F', fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#60402F', fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#702C32" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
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
