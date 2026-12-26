import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const METHODS = [
  {
    key: 'fast_add', title: 'Fast Addition (Make 10s / Left-to-Right)',
    explanation: 'Split numbers into tens and ones, add the tens first, then add the ones. Grouping to the nearest 10 makes mental addition effortless.',
    example: '47 + 38 = ?',
    steps: ['Split: 47 = 40 + 7, 38 = 30 + 8', 'Add tens: 40 + 30 = 70', 'Add ones: 7 + 8 = 15', 'Combine: 70 + 15 = 85'],
    makeQ: () => { const a = 20 + Math.floor(Math.random() * 60), b = 15 + Math.floor(Math.random() * 50); return { q: `${a} + ${b}`, a: a + b } },
  },
  {
    key: 'fast_sub', title: 'Fast Subtraction (All from 9, Last from 10)',
    explanation: 'When subtracting from 100 or 1000, subtract every digit except the last from 9, and the last digit from 10 (Nikhilam Sutra).',
    example: '1000 − 436 = ?',
    steps: ['9 − 4 = 5', '9 − 3 = 6', '10 − 6 = 4', 'Answer: 564'],
    makeQ: () => { const b = 111 + Math.floor(Math.random() * 780); return { q: `1000 − ${b}`, a: 1000 - b } },
  },
  {
    key: 'mul_near_100', title: 'Multiplication Shortcut (Near 100)',
    explanation: 'Find how far each number is below 100. Cross-subtract for the left part and multiply the two deficits for the right 2 digits.',
    example: '98 × 97 = ?',
    steps: ['Deficits: 100 − 98 = 2, 100 − 97 = 3', 'Left part: 98 − 3 = 95', 'Right part: 2 × 3 = 06', 'Answer: 9506'],
    makeQ: () => { const a = 91 + Math.floor(Math.random() * 9), b = 91 + Math.floor(Math.random() * 9); return { q: `${a} × ${b}`, a: a * b } },
  },
  {
    key: 'div_5', title: 'Division Technique (Divide by 5)',
    explanation: 'Instead of dividing by 5 directly, double the number and shift the decimal point one place to the left.',
    example: '140 ÷ 5 = ?',
    steps: ['Double 140 → 280', 'Shift decimal 1 place left → 28.0', 'Answer: 28'],
    makeQ: () => { const k = 5 + Math.floor(Math.random() * 30); return { q: `${k * 5} ÷ 5`, a: k } },
  },
  {
    key: 'sq_end_5', title: 'Squares Ending in 5 (Ekadhikena Purvena)',
    explanation: 'Multiply the tens digit by the next counting number, then write 25 at the end.',
    example: '65² = ?',
    steps: ['Tens digit is 6; next number is 7', '6 × 7 = 42', 'Append 25 → 4225'],
    makeQ: () => { const d = 1 + Math.floor(Math.random() * 9); const n = d * 10 + 5; return { q: `${n}²`, a: n * n } },
  },
  {
    key: 'patterns', title: 'Number Patterns (Multiply by 11)',
    explanation: 'For a 2-digit number, place the sum of its two digits between the first and last digit.',
    example: '43 × 11 = ?',
    steps: ['Digits: 4 and 3', 'Middle sum: 4 + 3 = 7', 'Put together: 473'],
    makeQ: () => { const n = 11 + Math.floor(Math.random() * 44); return { q: `${n} × 11`, a: n * 11 } },
  },
  {
    key: 'mental_calc', title: 'Mental Calculation (Double & Halve)',
    explanation: 'Halve one factor and double the other to turn a tricky product into an easy mental sum.',
    example: '16 × 25 = ?',
    steps: ['Halve 16 → 8, double 25 → 50', 'Halve 8 → 4, double 50 → 100', '4 × 100 = 400'],
    makeQ: () => { const a = (2 + Math.floor(Math.random() * 6)) * 4; return { q: `${a} × 25`, a: a * 25 } },
  },
]

export default function VedicMaths({ activeChild }) {
  const [idx, setIdx] = useState(0)
  const [stepCount, setStepCount] = useState(1)
  const [q, setQ] = useState(() => METHODS[0].makeQ())
  const [ans, setAns] = useState('')
  const [feedback, setFeedback] = useState('')
  const [progress, setProgress] = useState([])

  const m = METHODS[idx]

  function loadProgress() {
    if (!activeChild) return
    api(`/api/plus/vedic/progress?student_id=${activeChild.id}`).then((d) => setProgress(d.progress || [])).catch(() => {})
  }
  useEffect(loadProgress, [activeChild?.id])

  function pickMethod(i) {
    setIdx(i)
    setStepCount(1)
    setQ(METHODS[i].makeQ())
    setAns('')
    setFeedback('')
  }

  async function check(e) {
    e.preventDefault()
    if (!String(ans).trim()) return
    const ok = Number(ans) === q.a
    setFeedback(ok ? '✅ Exact! Great mental shortcut!' : `🔁 Answer is ${q.a}. Review the steps and try another!`)
    if (activeChild) {
      await api('/api/plus/vedic/progress', {
        method: 'POST',
        body: JSON.stringify({ student_id: activeChild.id, method_key: m.key, correct: ok }),
      }).catch(() => {})
      loadProgress()
    }
    setAns('')
    setQ(m.makeQ())
  }

  const stat = progress.find((p) => p.method_key === m.key)

  return (
    <div>
      <div className="page-header"><h1>✨ Vedic Maths Academy</h1></div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row-gap">
          {METHODS.map((x, i) => (
            <button key={x.key} className={`btn btn-sm ${idx === i ? 'btn-primary' : ''}`} onClick={() => pickMethod(i)}>
              {x.title.split('(')[0].trim()}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>{m.title}</h3>
          <p>{m.explanation}</p>
          <p><strong>Worked Example:</strong> {m.example}</p>
          <div style={{ margin: '10px 0' }}>
            {m.steps.slice(0, stepCount).map((s, i) => (
              <div key={i} className="alert" style={{ background: '#F5E6D8', color: '#60402F', marginBottom: 6 }}>
                <strong>Step {i + 1}:</strong> {s}
              </div>
            ))}
          </div>
          {stepCount < m.steps.length ? (
            <button className="btn btn-sm" onClick={() => setStepCount((c) => c + 1)}>Show Next Step</button>
          ) : (
            <button className="btn btn-sm" onClick={() => setStepCount(1)}>Replay Steps</button>
          )}
        </div>

        <div className="card center">
          <h3>Interactive Practice &amp; Quiz</h3>
          <div style={{ fontSize: '2rem', fontWeight: 700, margin: '16px 0' }}>{q.q} = ?</div>
          <form onSubmit={check} className="row-gap" style={{ justifyContent: 'center' }}>
            <input value={ans} onChange={(e) => setAns(e.target.value)} inputMode="numeric" style={{ width: 130, textAlign: 'center' }} placeholder="Answer" />
            <button className="btn btn-primary">Check</button>
          </form>
          {feedback && <p style={{ fontWeight: 600, marginTop: 12 }}>{feedback}</p>}
          {stat && (
            <div className="muted" style={{ marginTop: 14 }}>
              Saved Progress: {stat.correct} / {stat.attempted} correct ({Math.round((stat.correct / stat.attempted) * 100)}%)
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
