import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Clock, ClipboardList, Send } from 'lucide-react'
import confetti from 'canvas-confetti'
import { api } from '../api.js'

export default function StudentMyQuizzesPage({ activeChild }) {
  const [quizzes, setQuizzes] = useState([])
  const [tab, setTab] = useState('available')
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({})
  const [remainingSec, setRemainingSec] = useState(null)
  const [startedAt, setStartedAt] = useState(null)
  const [result, setResult] = useState(null)
  const [msg, setMsg] = useState('')
  const timerRef = useRef(null)

  function load() {
    if (!activeChild?.id) return
    api(`/api/quiz-mgmt/student/my-quizzes?student_id=${activeChild.id}`)
      .then((d) => setQuizzes(d.quizzes || []))
      .catch(() => {})
  }
  useEffect(load, [activeChild?.id])

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current) }, [])

  // Auto-save answers in localStorage for disconnect resilience
  useEffect(() => {
    if (activeQuiz && activeChild?.id) {
      try { localStorage.setItem(`quiz_${activeQuiz.id}_${activeChild.id}`, JSON.stringify(answers)) } catch {}
    }
  }, [answers, activeQuiz?.id, activeChild?.id])

  async function startQuiz(q) {
    setMsg(''); setResult(null)
    const d = await api(`/api/quiz-mgmt/student/quizzes/${q.id}?student_id=${activeChild.id}`)
    setActiveQuiz(d.quiz)
    setQuestions(d.questions || [])
    try {
      const saved = JSON.parse(localStorage.getItem(`quiz_${q.id}_${activeChild.id}`) || '{}')
      setAnswers(saved)
    } catch { setAnswers({}) }
    const startIso = new Date().toISOString()
    setStartedAt(startIso)

    if (d.quiz.timer_enabled && d.quiz.duration_minutes > 0) {
      let left = d.quiz.duration_minutes * 60
      setRemainingSec(left)
      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = setInterval(() => {
        left -= 1
        setRemainingSec(left)
        if (left <= 0) {
          clearInterval(timerRef.current)
          submitQuiz(d.quiz.id, startIso, d.quiz.duration_minutes * 60)
        }
      }, 1000)
    } else {
      setRemainingSec(null)
    }
  }

  async function submitQuiz(quizId = activeQuiz?.id, startIso = startedAt, forcedSeconds = null) {
    if (timerRef.current) clearInterval(timerRef.current)
    const taken = forcedSeconds !== null ? forcedSeconds : Math.round((Date.now() - new Date(startIso || Date.now()).getTime()) / 1000)
    const r = await api(`/api/quiz-mgmt/student/quizzes/${quizId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild.id, answers, started_at: startIso, time_taken_seconds: taken }),
    })
    try { localStorage.removeItem(`quiz_${quizId}_${activeChild.id}`) } catch {}
    setResult(r)
    setActiveQuiz(null)
    setRemainingSec(null)
    if (r.percentage >= 50) {
      try { confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } }) } catch {}
    }
    setMsg(`Quiz submitted! Auto-score: ${r.auto_marks}/${r.total_marks} (${r.percentage}%).`)
    load()
  }

  if (activeQuiz) {
    const mins = remainingSec !== null ? Math.floor(Math.max(0, remainingSec) / 60) : null
    const secs = remainingSec !== null ? String(Math.max(0, remainingSec) % 60).padStart(2, '0') : null
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>{activeQuiz.title}</h2>
            <div className="muted">{activeQuiz.description || 'Answer all questions carefully. Answers auto-save automatically.'}</div>
          </div>
          {remainingSec !== null && (
            <span className={`badge ${remainingSec < 60 ? 'badge-red' : 'badge-blue'}`} style={{ fontSize: 15, padding: '6px 12px' }}>
              <Clock size={14} /> {mins}:{secs}
            </span>
          )}
        </div>

        {questions.map((q, idx) => (
          <div key={q.id} className="card">
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Q{idx + 1}. {q.question_text} <span className="muted" style={{ fontSize: 12 }}>({q.marks} marks)</span></div>
            {q.question_type === 'MCQ' && (
              <div style={{ display: 'grid', gap: 6 }}>
                {(q.options || []).map((opt) => (
                  <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 8, background: answers[q.id] === opt ? 'rgba(112,44,50,0.1)' : 'transparent' }}>
                    <input type="radio" name={`q-${q.id}`} checked={answers[q.id] === opt} onChange={() => setAnswers((a) => ({ ...a, [q.id]: opt }))} />
                    {opt}
                  </label>
                ))}
              </div>
            )}
            {q.question_type === 'True/False' && (
              <div className="row-gap">
                {['True', 'False'].map((opt) => (
                  <button key={opt} type="button" className={`btn btn-sm ${answers[q.id] === opt ? 'btn-primary' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}>{opt}</button>
                ))}
              </div>
            )}
            {['Fill in the Blank', 'Short Answer', 'Long Answer', 'Match the Following'].includes(q.question_type) && (
              <textarea rows={q.question_type === 'Long Answer' ? 4 : 2} style={{ width: '100%' }} value={answers[q.id] || ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} placeholder="Type your answer…" />
            )}
          </div>
        ))}

        <div className="row-gap">
          <button type="button" className="btn btn-primary" onClick={() => submitQuiz()}><Send size={14} /> Submit Quiz</button>
          <button type="button" className="btn" onClick={() => { if (timerRef.current) clearInterval(timerRef.current); setActiveQuiz(null); setRemainingSec(null) }}>Exit Without Submitting</button>
        </div>
      </div>
    )
  }

  const available = quizzes.filter((q) => q.status === 'Published' && !q.submission)
  const upcoming = quizzes.filter((q) => q.status === 'Scheduled')
  const completed = quizzes.filter((q) => Boolean(q.submission))
  const list = tab === 'available' ? available : tab === 'upcoming' ? upcoming : completed

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}><ClipboardList size={24} /> My Quizzes</h1>
          <div className="muted">{activeChild ? `${activeChild.full_name} — assigned quizzes only` : 'Select a child to view quizzes'}</div>
        </div>
      </div>
      {msg && <div className="alert alert-ok"><CheckCircle2 size={14} /> {msg}</div>}
      <div className="row-gap">
        <button type="button" className={`btn btn-sm ${tab === 'available' ? 'btn-primary' : ''}`} onClick={() => setTab('available')}>Available ({available.length})</button>
        <button type="button" className={`btn btn-sm ${tab === 'upcoming' ? 'btn-primary' : ''}`} onClick={() => setTab('upcoming')}>Upcoming ({upcoming.length})</button>
        <button type="button" className={`btn btn-sm ${tab === 'completed' ? 'btn-primary' : ''}`} onClick={() => setTab('completed')}>Completed &amp; Results ({completed.length})</button>
      </div>

      <div className="card">
        <table>
          <thead><tr><th>Quiz Title</th><th>Subject</th><th>Questions / Marks</th><th>Timer</th><th>Result / Action</th></tr></thead>
          <tbody>
            {list.map((q) => (
              <tr key={q.id}>
                <td><strong>{q.title}</strong></td>
                <td>{q.subject_name || '—'}</td>
                <td>{q.question_count} Qs · {q.total_marks} marks</td>
                <td>{q.timer_enabled ? `${q.duration_minutes} mins` : 'No timer'}</td>
                <td>
                  {q.submission ? (
                    <span className="badge badge-green">{(q.submission.auto_marks || 0) + (q.submission.manual_marks || 0)}/{q.submission.total_marks} ({q.submission.percentage}%)</span>
                  ) : (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => startQuiz(q)}>Start Quiz</button>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={5} className="muted">No quizzes in this tab yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
