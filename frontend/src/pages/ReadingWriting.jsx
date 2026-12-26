import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const BANDS = {
  '1-5': {
    label: 'Standards 1–5',
    topics: ['Alphabet writing', 'Letter recognition', 'Word formation', 'Sentence construction', 'Picture descriptions', 'Short stories', 'Simple diary writing', 'Basic spelling'],
    prompt: 'Write 4 simple sentences about your favourite animal or a picture you imagine.',
  },
  '6-8': {
    label: 'Standards 6–8',
    topics: ['Paragraph writing', 'Story writing', 'Vocabulary', 'Grammar', 'Letters', 'News summaries', 'Reading comprehension'],
    prompt: 'Write a short paragraph about how students can keep their school clean and green.',
  },
  '9-10': {
    label: 'Standards 9–10',
    topics: ['Essays', 'Formal letters', 'Reports', 'Grammar exercises', 'Comprehension', 'SSC-style writing'],
    prompt: 'Write an SSC-style short report on a Science Exhibition held at your school.',
  },
  '11-12': {
    label: 'Standards 11–12',
    topics: ['Articles', 'Reports', 'Formal correspondence', 'Summaries', 'Creative writing', 'Opinion writing'],
    prompt: 'Write a concise opinion paragraph on how AI tools should support — not replace — learning.',
  },
}

export default function ReadingWriting({ user, activeChild }) {
  const isStaff = user.role === 'Admin' || user.role === 'Teacher'
  const std = activeChild?.std_number || 5
  const initialBand = std <= 5 ? '1-5' : std <= 8 ? '6-8' : std <= 10 ? '9-10' : '11-12'

  const [band, setBand] = useState(initialBand)
  const [lang, setLang] = useState(activeChild?.preferred_lang_code || 'en')
  const [topic, setTopic] = useState(BANDS[initialBand].topics[0])
  const [content, setContent] = useState('')
  const [assist, setAssist] = useState(null)
  const [subs, setSubs] = useState([])
  const [feedbackDraft, setFeedbackDraft] = useState({})
  const [msg, setMsg] = useState('')

  function loadSubs() {
    const q = !isStaff && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/learning/writing${q}`).then((d) => setSubs(d.submissions || [])).catch(() => {})
  }
  useEffect(loadSubs, [activeChild?.id, isStaff])

  function changeBand(b) {
    setBand(b)
    setTopic(BANDS[b].topics[0])
    setAssist(null)
  }

  async function runAssistant() {
    if (!content.trim()) return
    const res = await api('/api/plus/writing/assist', { method: 'POST', body: JSON.stringify({ content }) })
    setAssist(res)
  }

  async function submitWork() {
    if (!activeChild || !content.trim()) return
    await api('/api/learning/writing', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild.id, language_code: lang, prompt: `[${topic}] ${BANDS[band].prompt}`, content }),
    })
    setContent('')
    setAssist(null)
    setMsg('Writing submitted! Your teacher can now review and add feedback.')
    loadSubs()
  }

  async function saveTeacherFeedback(id) {
    const text = feedbackDraft[id]
    if (!text?.trim()) return
    await api(`/api/plus/writing/${id}/feedback`, { method: 'PATCH', body: JSON.stringify({ teacher_feedback: text }) })
    setMsg('Teacher feedback saved.')
    setFeedbackDraft((d) => ({ ...d, [id]: '' }))
    loadSubs()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>✍️ Reading &amp; Writing Corner</h1>
          <div className="muted">AI explains mistakes so students learn — teacher review stays always available.</div>
        </div>
        <div className="row-gap">
          {Object.keys(BANDS).map((b) => (
            <button key={b} className={`btn btn-sm ${band === b ? 'btn-primary' : ''}`} onClick={() => changeBand(b)}>
              {BANDS[b].label}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>{BANDS[band].label} Topics</h3>
        <div className="row-gap" style={{ marginBottom: 12 }}>
          {BANDS[band].topics.map((t) => (
            <button key={t} className={`btn btn-sm ${topic === t ? 'btn-primary' : ''}`} onClick={() => setTopic(t)}>{t}</button>
          ))}
        </div>
        <p><strong>{topic}:</strong> {BANDS[band].prompt}</p>
        <div className="row-gap" style={{ marginBottom: 8 }}>
          <select value={lang} onChange={(e) => setLang(e.target.value)} style={{ width: 150 }}>
            <option value="en">English</option>
            <option value="mr">Marathi</option>
            <option value="hi">Hindi</option>
          </select>
        </div>
        <textarea rows="6" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your draft here (your original text is never overwritten)…" />
        <div className="row-gap" style={{ justifyContent: 'space-between', marginTop: 10 }}>
          <span className="muted">{content.trim().split(/\s+/).filter(Boolean).length} words</span>
          <div className="row-gap">
            <button className="btn" onClick={runAssistant}>🤖 Check with AI Writing Assistant</button>
            {activeChild && <button className="btn btn-primary" onClick={submitWork}>Submit to Teacher</button>}
          </div>
        </div>
      </div>

      {assist && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>🤖 AI Writing Assistant Feedback</h3>
          <p style={{ fontWeight: 600 }}>{assist.encouragement}</p>

          {assist.spelling.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <strong>Spelling Corrections:</strong>
              <ul>{assist.spelling.map((s, i) => <li key={i}><code>{s.word}</code> → <strong>{s.suggestion}</strong> — {s.explanation}</li>)}</ul>
            </div>
          )}

          {assist.grammar.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <strong>Grammar &amp; Punctuation:</strong>
              <ul>{assist.grammar.map((g, i) => <li key={i}><strong>{g.issue}:</strong> {g.explanation}</li>)}</ul>
            </div>
          )}

          {assist.vocabulary.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <strong>Vocabulary Suggestions:</strong>
              <ul>{assist.vocabulary.map((v, i) => <li key={i}>Instead of <em>{v.word}</em>, try: <strong>{v.suggestions.join(', ')}</strong> — {v.explanation}</li>)}</ul>
            </div>
          )}

          {assist.sentence_tips.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <strong>Sentence Improvements:</strong>
              <ul>{assist.sentence_tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </div>
          )}

          <div className="alert" style={{ background: '#F5E6D8', color: '#60402F', marginBottom: 0 }}>
            <strong>Improved Example (compare with your draft above):</strong>
            <div style={{ marginTop: 4 }}>{assist.improved_example}</div>
          </div>
        </div>
      )}

      <div className="card">
        <h3>{isStaff ? 'Student Writing Submissions (Teacher Review)' : 'My Submitted Writing'}</h3>
        {subs.map((s) => (
          <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
            <div className="row-gap" style={{ justifyContent: 'space-between' }}>
              <strong>{s.student_name ? `${s.student_name} · ` : ''}{s.language_name} ({s.word_count} words)</strong>
              <span className="muted">{s.created_at}</span>
            </div>
            <div className="muted">{s.prompt}</div>
            <p style={{ margin: '6px 0' }}>{s.content}</p>
            {s.teacher_feedback && <div className="alert alert-ok" style={{ marginBottom: 6 }}><strong>Teacher feedback:</strong> {s.teacher_feedback}</div>}
            {isStaff && (
              <div className="row-gap">
                <input
                  placeholder="Add encouraging teacher feedback…"
                  value={feedbackDraft[s.id] || ''}
                  onChange={(e) => setFeedbackDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                  style={{ flex: 1 }}
                />
                <button className="btn btn-primary btn-sm" onClick={() => saveTeacherFeedback(s.id)}>Save Feedback</button>
              </div>
            )}
          </div>
        ))}
        {!subs.length && <p className="muted">No writing submissions yet.</p>}
      </div>
    </div>
  )
}
