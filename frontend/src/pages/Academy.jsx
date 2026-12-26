import React, { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'

const LANGS = { en: 'English', mr: 'Marathi', hi: 'Hindi' }
const PROMPTS = {
  en: 'Write 5 sentences about why reading every day helps us grow.',
  mr: 'दररोज वाचन का महत्त्वाचे आहे यावर ५ वाक्ये लिहा.',
  hi: 'रोज़ पढ़ना क्यों ज़रूरी है, इस पर 5 वाक्य लिखिए।',
}

export default function Academy({ activeChild }) {
  const [lang, setLang] = useState(activeChild?.preferred_lang_code || 'en')
  const [standard, setStandard] = useState(String(activeChild?.std_number || 5))
  const [tab, setTab] = useState('school')

  const [items, setItems] = useState([])
  const [gkCats, setGkCats] = useState([])
  const [results, setResults] = useState({})
  const [writing, setWriting] = useState('')
  const [msg, setMsg] = useState('')

  const [cards, setCards] = useState([])
  const [open, setOpen] = useState([])
  const [found, setFound] = useState([])
  const timerRef = useRef(null)

  function shuffle() {
    clearTimeout(timerRef.current)
    const list = ['🐘', '🦚', '🐯', '🥭']
    setCards([...list, ...list].sort(() => Math.random() - 0.5))
    setOpen([])
    setFound([])
  }

  useEffect(() => {
    shuffle()
    api('/api/plus/gk/categories').then((d) => setGkCats(d.categories || [])).catch(() => {})
    return () => { clearTimeout(timerRef.current); window.speechSynthesis?.cancel() }
  }, [])

  useEffect(() => {
    if (activeChild?.preferred_lang_code) setLang(activeChild.preferred_lang_code)
    if (activeChild?.std_number) setStandard(String(activeChild.std_number))
  }, [activeChild?.id])

  useEffect(() => {
    api(`/api/learning/items?standard=${encodeURIComponent(standard)}&language=${encodeURIComponent(lang)}`)
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
  }, [standard, lang])

  async function checkOpt(itemId, optionId) {
    const res = await api('/api/learning/check-answer', {
      method: 'POST',
      body: JSON.stringify({ item_id: itemId, option_id: optionId, student_id: activeChild?.id }),
    })
    setResults((r) => ({ ...r, [itemId]: { optionId, correct: res.correct } }))
  }

  function speak(text) {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    window.speechSynthesis.speak(u)
  }

  async function submitWriting() {
    if (!activeChild || !writing.trim()) return
    await api('/api/learning/writing', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild.id, language_code: lang, prompt: PROMPTS[lang], content: writing }),
    })
    setWriting('')
    setMsg('Writing submitted for teacher review!')
    setTimeout(() => setMsg(''), 3000)
  }

  function flip(i) {
    const c = cards[i]
    if (open.length === 2 || open.includes(i) || found.includes(c)) return
    const next = [...open, i]
    setOpen(next)
    if (next.length < 2) return
    if (cards[next[0]] === c) {
      setFound((f) => [...f, c])
      setOpen([])
    } else {
      timerRef.current = setTimeout(() => setOpen([]), 750)
    }
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="page-header">
        <h1>📚 Smart Learning Academy</h1>
        <div className="row-gap">
          {Object.entries(LANGS).map(([code, name]) => (
            <button key={code} className={`btn btn-sm ${lang === code ? 'btn-primary' : ''}`} onClick={() => setLang(code)}>
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="row-gap" style={{ marginBottom: 16 }}>
        <button className={`btn ${tab === 'school' ? 'btn-primary' : ''}`} onClick={() => setTab('school')}>GK &amp; Daily News</button>
        <button className={`btn ${tab === 'writing' ? 'btn-primary' : ''}`} onClick={() => setTab('writing')}>Reading &amp; Writing</button>
        <button className={`btn ${tab === 'memory' ? 'btn-primary' : ''}`} onClick={() => setTab('memory')}>Brain Gym (Memory)</button>
      </div>

      {tab === 'school' && (
        <div className="card">
          <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Approved Lessons ({LANGS[lang]})</h3>
            <select value={standard} onChange={(e) => setStandard(e.target.value)} style={{ width: 140 }}>
              {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>Standard {n}</option>)}
            </select>
          </div>
          {gkCats.length > 0 && (
            <div className="row-gap" style={{ marginBottom: 12 }}>
              {gkCats.map((c) => <span key={c.id} className="badge badge-blue">{c.name}</span>)}
            </div>
          )}
          {!items.length && <p className="muted">No approved items for Standard {standard} in {LANGS[lang]} yet.</p>}
          {items.map((item) => (
            <div key={item.id} className="card" style={{ marginBottom: 10 }}>
              <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                <strong>{item.title}</strong>
                <span className="badge badge-blue">{item.item_type}</span>
              </div>
              {item.item_type === 'News' ? (
                <>
                  <p>{item.body}</p>
                  <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                    <span className="muted">{item.source} · {item.news_date}</span>
                    <button className="btn btn-sm" onClick={() => speak(item.body)}>🔊 Read Aloud</button>
                  </div>
                </>
              ) : (
                <div style={{ marginTop: 10 }}>
                  <div className="row-gap">
                    {item.options.map((opt) => (
                      <button
                        key={opt.id}
                        className={`btn btn-sm ${results[item.id]?.optionId === opt.id ? 'btn-primary' : ''}`}
                        onClick={() => checkOpt(item.id, opt.id)}
                      >
                        {opt.option_text}
                      </button>
                    ))}
                  </div>
                  {results[item.id] && (
                    <p style={{ marginBottom: 0, marginTop: 8, fontWeight: 600 }}>
                      {results[item.id].correct ? '✅ Correct! (verified on server)' : '🔁 Nice try — try again!'}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'writing' && (
        <div className="card">
          <h3>Reading &amp; Writing Corner</h3>
          {msg && <div className="alert alert-ok">{msg}</div>}
          <p><strong>{PROMPTS[lang]}</strong></p>
          <textarea rows="6" value={writing} onChange={(e) => setWriting(e.target.value)} placeholder="Write your answer here…" />
          <div className="row-gap" style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <span className="muted">{writing.trim().split(/\s+/).filter(Boolean).length} words</span>
            <button className="btn btn-primary btn-sm" onClick={submitWriting} disabled={!activeChild}>
              Submit for Review
            </button>
          </div>
        </div>
      )}

      {tab === 'memory' && (
        <div className="card center">
          <h3>Brain Gym — Memory Pairs</h3>
          <div className="memory-grid">
            {cards.map((c, i) => (
              <button key={i} className="memory-card" onClick={() => flip(i)}>
                {open.includes(i) || found.includes(c) ? c : '❓'}
              </button>
            ))}
          </div>
          {found.length === 4 && <p style={{ fontSize: '1.3rem', fontWeight: 700 }}>🎉 All pairs matched!</p>}
          <button className="btn btn-sm" onClick={shuffle}>↻ Shuffle</button>
        </div>
      )}
    </div>
  )
}
