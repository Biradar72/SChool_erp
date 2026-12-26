import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const TEXT = {
  en: { name: 'English', hello: 'Let’s play with numbers!', maths: 'Mental maths', level: 'Level', check: 'Check', right: 'Well done!', wrong: 'Nice try. Try once more.', abacus: 'Abacus', reset: 'Reset', vedic: 'Vedic trick (near 100)', next: 'Next' },
  mr: { name: 'मराठी', hello: 'चला, अंकांशी खेळूया!', maths: 'तोंडी गणित', level: 'पातळी', check: 'तपासा', right: 'शाब्बास!', wrong: 'छान प्रयत्न. पुन्हा करून पाहा.', abacus: 'अबॅकस', reset: 'पुसा', vedic: 'वैदिक युक्ती (१०० जवळ)', next: 'पुढे' },
  hi: { name: 'हिन्दी', hello: 'आओ, अंकों से खेलें!', maths: 'मौखिक गणित', level: 'स्तर', check: 'जाँचें', right: 'शाबाश!', wrong: 'अच्छी कोशिश। फिर से करो।', abacus: 'अबेकस', reset: 'मिटाएँ', vedic: 'वैदिक तरीका (100 के पास)', next: 'आगे' },
}

const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1))

function makeQuestion(level) {
  const op = level === 3 ? '×' : Math.random() < 0.5 ? '+' : '−'
  const max = [9, 99, 12][level - 1]
  let a = rand(1, max)
  let b = rand(1, max)
  if (op === '−' && b > a) [a, b] = [b, a]
  return { a, b, op }
}

export default function MathsGym() {
  const [lang, setLang] = useState('en')
  const t = TEXT[lang]

  const [level, setLevel] = useState(1)
  const [q, setQ] = useState(() => makeQuestion(1))
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState('')
  const [stars, setStars] = useState(0)

  const [rods, setRods] = useState([0, 0, 0, 0])
  const [vx, setVx] = useState(98)
  const [vy, setVy] = useState(97)

  useEffect(() => {
    api('/api/learning/progress')
      .then((d) => setStars(d.progress?.maths_stars || 0))
      .catch(() => {})
  }, [])

  function changeLevel(n) {
    setLevel(n)
    setFeedback('')
    setAnswer('')
    setQ(makeQuestion(n))
  }

  async function check(e) {
    e.preventDefault()
    if (!String(answer).trim()) return
    const correct = q.op === '+' ? q.a + q.b : q.op === '−' ? q.a - q.b : q.a * q.b
    if (Number(answer) === correct) {
      setFeedback('right')
      setAnswer('')
      setQ(makeQuestion(level))
      try {
        const res = await api('/api/learning/progress', {
          method: 'PUT',
          body: JSON.stringify({ add_stars: 1 }),
        })
        setStars(res.progress.maths_stars)
      } catch {
        setStars((s) => s + 1)
      }
    } else {
      setFeedback('wrong')
    }
  }

  function toggleUpper(r) {
    setRods((prev) => prev.map((v, idx) => (idx === r ? (v >= 5 ? v - 5 : v + 5) : v)))
  }
  function slideLower(r, i) {
    setRods((prev) => prev.map((v, idx) => {
      if (idx !== r) return v
      const lower = v % 5 >= i ? i - 1 : i
      return v - (v % 5) + lower
    }))
  }

  const pad = (n) => String(n).padStart(2, '0')
  const total = Number(rods.join(''))

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div className="page-header">
        <h1>🧮 Maths Gym</h1>
        <div className="row-gap">
          {Object.entries(TEXT).map(([k, v]) => (
            <button key={k} className={`btn btn-sm ${lang === k ? 'btn-primary' : ''}`} onClick={() => setLang(k)}>
              {v.name}
            </button>
          ))}
        </div>
      </div>

      <p className="center" style={{ fontSize: '1.15rem', fontWeight: 600 }}>🐵 {t.hello}</p>

      <div className="card center" style={{ marginBottom: 16 }}>
        <h2>{t.maths}</h2>
        <div className="row-gap" style={{ justifyContent: 'center', marginBottom: 12 }}>
          {[1, 2, 3].map((n) => (
            <button key={n} className={`btn btn-sm ${level === n ? 'btn-primary' : ''}`} onClick={() => changeLevel(n)}>
              {t.level} {n}
            </button>
          ))}
        </div>
        <div style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 12 }}>
          {q.a} {q.op} {q.b} = ?
        </div>
        <form onSubmit={check} className="row-gap" style={{ justifyContent: 'center' }}>
          <input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            inputMode="numeric"
            style={{ width: 120, textAlign: 'center' }}
            placeholder="Answer"
          />
          <button className="btn btn-primary">{t.check}</button>
        </form>
        <p style={{ marginTop: 12, fontWeight: 600 }}>
          {feedback ? `${t[feedback]} · ` : ''}⭐ {stars} (saved)
        </p>
      </div>

      <div className="card center" style={{ marginBottom: 16 }}>
        <h2>{t.abacus}: {total}</h2>
        <div className="abacus-grid">
          {rods.map((v, r) => (
            <div className="abacus-rod" key={r}>
              <button className={`bead ${v >= 5 ? 'on' : ''}`} aria-label="5" onClick={() => toggleUpper(r)} />
              <div className="abacus-bar" />
              {[1, 2, 3, 4].map((i) => (
                <button key={i} className={`bead ${v % 5 >= i ? 'on' : ''}`} aria-label={String(i)} onClick={() => slideLower(r, i)} />
              ))}
            </div>
          ))}
        </div>
        <button className="btn btn-sm" onClick={() => setRods([0, 0, 0, 0])}>{t.reset}</button>
      </div>

      <div className="card center">
        <h2>{t.vedic}</h2>
        <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{vx} × {vy}</p>
        <p>100 − {vx} = {100 - vx}, &nbsp; 100 − {vy} = {100 - vy}</p>
        <p>{vx} − {100 - vy} = {vx - (100 - vy)}</p>
        <p>{100 - vx} × {100 - vy} = {pad((100 - vx) * (100 - vy))}</p>
        <p style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--primary)' }}>{vx * vy}</p>
        <button className="btn btn-sm" onClick={() => { setVx(rand(91, 99)); setVy(rand(91, 99)) }}>{t.next}</button>
      </div>
    </div>
  )
}
