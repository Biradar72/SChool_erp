import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function AiSuite({ user, activeChild }) {
  const isAdmin = user.role === 'Admin'
  const isStaff = isAdmin || user.role === 'Teacher'
  const [tab, setTab] = useState(isAdmin ? 'assistant' : isStaff ? 'lesson' : 'analysis')

  const [q, setQ] = useState('How many students are absent today?')
  const [assistantOut, setAssistantOut] = useState(null)

  const [lpForm, setLpForm] = useState({ standard: '5', subject: 'Mathematics', chapter: 'Fractions & Decimals', duration_minutes: 40 })
  const [lpOut, setLpOut] = useState(null)

  const [qpForm, setQpForm] = useState({ standard: '10', subject: 'Science', chapters: 'Chapter 1–2', difficulty: 'Balanced', total_marks: 20 })
  const [qpOut, setQpOut] = useState(null)

  const [commForm, setCommForm] = useState({ type: 'Fee reminder', details: 'Term 2 tuition fee is due on 15 January 2027.' })
  const [commOut, setCommOut] = useState(null)

  const [analysis, setAnalysis] = useState(null)

  useEffect(() => {
    if (tab !== 'analysis') return
    const qStr = activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/ai/performance-analysis${qStr}`).then(setAnalysis).catch(() => {})
  }, [tab, activeChild?.id])

  async function askAssistant(e) {
    e.preventDefault()
    setAssistantOut(await api('/api/ai/school-assistant', { method: 'POST', body: JSON.stringify({ question: q }) }))
  }
  async function genLesson(e) {
    e.preventDefault()
    setLpOut((await api('/api/ai/lesson-plan', { method: 'POST', body: JSON.stringify(lpForm) })).plan)
  }
  async function genPaper(e) {
    e.preventDefault()
    setQpOut((await api('/api/ai/question-paper', { method: 'POST', body: JSON.stringify(qpForm) })).paper)
  }
  async function genComm(e) {
    e.preventDefault()
    setCommOut(await api('/api/ai/communication-draft', { method: 'POST', body: JSON.stringify(commForm) }))
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🤖 AI Automation Suite</h1>
          <div className="muted">Permission-checked, data-grounded AI tools with human review &amp; approval workflows.</div>
        </div>
      </div>

      <div className="row-gap" style={{ marginBottom: 16 }}>
        {isAdmin && <button className={`btn btn-sm ${tab === 'assistant' ? 'btn-primary' : ''}`} onClick={() => setTab('assistant')}>AI School Assistant</button>}
        {isStaff && <button className={`btn btn-sm ${tab === 'lesson' ? 'btn-primary' : ''}`} onClick={() => setTab('lesson')}>Lesson Plan Generator</button>}
        {isStaff && <button className={`btn btn-sm ${tab === 'paper' ? 'btn-primary' : ''}`} onClick={() => setTab('paper')}>Question Paper Generator</button>}
        <button className={`btn btn-sm ${tab === 'analysis' ? 'btn-primary' : ''}`} onClick={() => setTab('analysis')}>Performance Analysis</button>
        {isStaff && <button className={`btn btn-sm ${tab === 'comm' ? 'btn-primary' : ''}`} onClick={() => setTab('comm')}>Communication Drafts</button>}
      </div>

      {tab === 'assistant' && isAdmin && (
        <div className="card">
          <h3>AI School Assistant (Admin Data-Grounded)</h3>
          <div className="row-gap" style={{ marginBottom: 10 }}>
            {[
              'How many students are absent today?',
              'Which classes have pending fee collections?',
              "Show teachers who haven't submitted marks.",
              "Generate this month's school report.",
            ].map((p) => <button key={p} className="btn btn-sm" onClick={() => setQ(p)}>{p}</button>)}
          </div>
          <form onSubmit={askAssistant} className="row-gap" style={{ marginBottom: 12 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
            <button className="btn btn-primary">Ask</button>
          </form>
          {assistantOut && (
            <div className="alert alert-ok"><strong>{assistantOut.topic}:</strong> {assistantOut.answer}</div>
          )}
        </div>
      )}

      {tab === 'lesson' && isStaff && (
        <div className="card">
          <h3>AI Lesson Plan Generator</h3>
          <form onSubmit={genLesson} className="form-row">
            <input placeholder="Std" value={lpForm.standard} onChange={(e) => setLpForm({ ...lpForm, standard: e.target.value })} />
            <input placeholder="Subject" value={lpForm.subject} onChange={(e) => setLpForm({ ...lpForm, subject: e.target.value })} />
            <input placeholder="Chapter" value={lpForm.chapter} onChange={(e) => setLpForm({ ...lpForm, chapter: e.target.value })} />
            <input type="number" placeholder="Minutes" value={lpForm.duration_minutes} onChange={(e) => setLpForm({ ...lpForm, duration_minutes: Number(e.target.value) })} />
            <button className="btn btn-primary">Generate Plan</button>
          </form>
          {lpOut && (
            <div style={{ marginTop: 12 }}>
              <h4>{lpOut.title}</h4>
              <ul>{lpOut.timeline.map((t, i) => <li key={i}><strong>{t.phase} ({t.minutes}m):</strong> {t.activity}</li>)}</ul>
              <strong>Sample Questions:</strong>
              <ul>{lpOut.sample_questions.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {tab === 'paper' && isStaff && (
        <div className="card">
          <h3>AI Question Paper Generator</h3>
          <form onSubmit={genPaper} className="form-row">
            <input placeholder="Std" value={qpForm.standard} onChange={(e) => setQpForm({ ...qpForm, standard: e.target.value })} />
            <input placeholder="Subject" value={qpForm.subject} onChange={(e) => setQpForm({ ...qpForm, subject: e.target.value })} />
            <input placeholder="Chapters" value={qpForm.chapters} onChange={(e) => setQpForm({ ...qpForm, chapters: e.target.value })} />
            <select value={qpForm.difficulty} onChange={(e) => setQpForm({ ...qpForm, difficulty: e.target.value })}>
              <option>Easy</option><option>Balanced</option><option>Challenging</option>
            </select>
            <input type="number" value={qpForm.total_marks} onChange={(e) => setQpForm({ ...qpForm, total_marks: Number(e.target.value) })} />
            <button className="btn btn-primary">Generate Draft</button>
          </form>
          {qpOut && (
            <div style={{ marginTop: 12 }}>
              <span className="badge badge-yellow">{qpOut.status}</span>
              <h4>{qpOut.header}</h4>
              {qpOut.sections.map((s, i) => (
                <div key={i} style={{ marginBottom: 8 }}>
                  <strong>{s.name}</strong>
                  <ul>{s.questions.map((qq, j) => <li key={j}>{qq}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'analysis' && analysis && (
        <div className="card">
          <h3>AI Student Performance Analysis — {analysis.student}</h3>
          <div className="alert" style={{ background: '#F5E6D8', color: '#60402F' }}>{analysis.note}</div>
          <p><strong>Strengths:</strong> {analysis.strengths.join(', ') || 'Keep practising!'}</p>
          <p><strong>Needs Support:</strong> {analysis.needs_support.join(', ') || 'None flagged'}</p>
          <strong>Recommended Revision Activities:</strong>
          <ul>{analysis.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}

      {tab === 'comm' && isStaff && (
        <div className="card">
          <h3>AI Communication Assistant</h3>
          <form onSubmit={genComm} className="form-row">
            <select value={commForm.type} onChange={(e) => setCommForm({ ...commForm, type: e.target.value })}>
              <option>Parent announcement</option>
              <option>Fee reminder</option>
              <option>Absence notification</option>
              <option>Examination notice</option>
              <option>Holiday notice</option>
              <option>Meeting invitation</option>
            </select>
            <input placeholder="Details" value={commForm.details} onChange={(e) => setCommForm({ ...commForm, details: e.target.value })} />
            <button className="btn btn-primary">Draft Message</button>
          </form>
          {commOut && (
            <div style={{ marginTop: 12 }}>
              <span className="badge badge-yellow">{commOut.status}</span>
              <h4>{commOut.subject}</h4>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: '#F5E6D8', padding: 12, borderRadius: 8 }}>{commOut.body}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
