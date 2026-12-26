import React, { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'

const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1))

function genQuestion(mode) {
  if (mode === 'sub1') {
    let a = rand(2, 9), b = rand(1, a)
    return { a, b, op: '−', ans: a - b }
  }
  if (mode === 'multi') {
    const op = Math.random() < 0.5 ? '+' : '−'
    let a = rand(12, 89), b = rand(10, 49)
    if (op === '−' && b > a) [a, b] = [b, a]
    return { a, b, op, ans: op === '+' ? a + b : a - b }
  }
  if (mode === 'mul') {
    const a = rand(2, 12), b = rand(2, 12)
    return { a, b, op: '×', ans: a * b }
  }
  if (mode === 'div') {
    const b = rand(2, 12), ans = rand(2, 12)
    return { a: b * ans, b, op: '÷', ans }
  }
  const a = rand(1, 9), b = rand(1, 9)
  return { a, b, op: '+', ans: a + b }
}

export default function AbacusAcademy({ activeChild }) {
  const [levels, setLevels] = useState([])
  const [selectedLevel, setSelectedLevel] = useState(1)
  const [rods, setRods] = useState([0, 0, 0, 0])
  const [history, setHistory] = useState([])

  const [q, setQ] = useState(() => genQuestion('add1'))
  const [answer, setAnswer] = useState('')
  const [session, setSession] = useState({ attempted: 0, correct: 0, startedAt: Date.now() })
  const [feedback, setFeedback] = useState('')
  const savedRef = useRef(false)

  useEffect(() => {
    api('/api/learning/abacus/levels').then((d) => setLevels(d.levels || [])).catch(() => {})
  }, [])

  function loadHistory() {
    if (!activeChild) return
    api(`/api/learning/abacus/history?student_id=${activeChild.id}`)
      .then((d) => setHistory(d.history || []))
      .catch(() => {})
  }
  useEffect(() => { loadHistory() }, [activeChild?.id])

  const currentLevel = levels.find((l) => l.level_no === selectedLevel) || { level_no: 1, title: 'Abacus Introduction', mode: 'recognize' }
  const total = Number(rods.join(''))

  function selectLvl(lvl) {
    setSelectedLevel(lvl.level_no)
    setQ(genQuestion(lvl.mode))
    setAnswer('')
    setFeedback('')
    setSession({ attempted: 0, correct: 0, startedAt: Date.now() })
    savedRef.current = false
  }

  function submit(e) {
    e.preventDefault()
    if (!String(answer).trim()) return
    const ok = Number(answer) === q.ans
    const next = { attempted: session.attempted + 1, correct: session.correct + (ok ? 1 : 0), startedAt: session.startedAt }
    setSession(next)
    setFeedback(ok ? '✅ Accurate!' : `🔁 Correct answer was ${q.ans}. Keep going — accuracy builds mastery!`)
    setAnswer('')
    setQ(genQuestion(currentLevel.mode))
  }

  async function saveSession() {
    if (!activeChild || session.attempted === 0) return
    const duration = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000))
    await api('/api/learning/abacus/attempts', {
      method: 'POST',
      body: JSON.stringify({
        student_id: activeChild.id,
        level_no: selectedLevel,
        questions_attempted: session.attempted,
        correct_answers: session.correct,
        duration_seconds: duration,
      }),
    })
    setFeedback(`⭐ Session saved! Accuracy: ${Math.round((session.correct / session.attempted) * 100)}%`)
    setSession({ attempted: 0, correct: 0, startedAt: Date.now() })
    loadHistory()
  }

  const acc = session.attempted ? Math.round((session.correct / session.attempted) * 100) : 100

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🧮 Abacus Academy (8 Levels)</h1>
          <div className="muted">Judges accuracy, consistency &amp; understanding — not just speed.</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Choose Learning Level</h3>
        <div className="row-gap">
          {levels.map((l) => (
            <button key={l.level_no} className={`btn btn-sm ${selectedLevel === l.level_no ? 'btn-primary' : ''}`} onClick={() => selectLvl(l)}>
              L{l.level_no}: {l.title}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginBottom: 0, marginTop: 10 }}>{currentLevel.description}</p>
      </div>

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card center">
          <h3>Virtual Abacus: {total}</h3>
          {currentLevel.mode === 'mental' && <p className="muted">Mental Abacus mode: try visualising the beads before answering!</p>}
          <div className="abacus-grid">
            {rods.map((v, r) => (
              <div className="abacus-rod" key={r}>
                <button className={`bead ${v >= 5 ? 'on' : ''}`} aria-label="5" onClick={() => setRods((prev) => prev.map((x, i) => (i === r ? (x >= 5 ? x - 5 : x + 5) : x)))} />
                <div className="abacus-bar" />
                {[1, 2, 3, 4].map((i) => (
                  <button key={i} className={`bead ${v % 5 >= i ? 'on' : ''}`} aria-label={String(i)} onClick={() => setRods((prev) => prev.map((x, idx) => (idx === r ? x - (x % 5) + (x % 5 >= i ? i - 1 : i) : x)))} />
                ))}
              </div>
            ))}
          </div>
          <button className="btn btn-sm" onClick={() => setRods([0, 0, 0, 0])}>Reset Rods</button>
        </div>

        <div className="card center">
          <h3>Practice Drill — L{selectedLevel}</h3>
          <div style={{ fontSize: '2.1rem', fontWeight: 700, margin: '12px 0' }}>{q.a} {q.op} {q.b} = ?</div>
          <form onSubmit={submit} className="row-gap" style={{ justifyContent: 'center' }}>
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} inputMode="numeric" style={{ width: 120, textAlign: 'center' }} placeholder="Answer" />
            <button className="btn btn-primary">Check</button>
          </form>
          {feedback && <p style={{ fontWeight: 600, marginTop: 12 }}>{feedback}</p>}
          <div className="muted" style={{ marginTop: 10 }}>
            Attempted: {session.attempted} · Correct: {session.correct} · Accuracy: {acc}%
          </div>
          {activeChild && session.attempted > 0 && (
            <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={saveSession}>Save Progress</button>
          )}
        </div>
      </div>

      {activeChild && (
        <div className="card">
          <h3>Progress History — {activeChild.full_name}</h3>
          <table>
            <thead><tr><th>Level</th><th>Attempted</th><th>Correct</th><th>Incorrect</th><th>Accuracy</th><th>Time</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>L{h.level_no} {h.level_title}</td>
                  <td>{h.questions_attempted}</td>
                  <td>{h.correct_answers}</td>
                  <td>{h.incorrect_answers}</td>
                  <td><span className="badge badge-green">{h.accuracy_pct}%</span></td>
                  <td>{h.duration_seconds}s</td>
                </tr>
              ))}
              {!history.length && <tr><td colSpan="6" className="muted">No saved sessions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
