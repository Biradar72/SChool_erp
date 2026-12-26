import React, { useEffect, useState } from 'react'
import { api } from '../api.js'
import CartoonTeacherAvatar from '../components/CartoonTeacherAvatar.jsx'
import FriendlyVoiceTutorPanel from '../components/FriendlyVoiceTutorPanel.jsx'

const AGE_LEVELS = {
  '1-2': { teacher: 'Meera Didi', label: 'Level 1 (Std 1–2)', style: 'Play-based · Short lessons, counting, rhymes & colours' },
  '3-5': { teacher: 'Rohan Sir', label: 'Level 2 (Std 3–5)', style: 'Interactive · Visual maths games & small challenges' },
  '6-8': { teacher: 'Ananya Ma’am', label: 'Level 3 (Std 6–8)', style: 'Concept-based · Visual diagrams, logic & quizzes' },
  '9-12': { teacher: 'Prof. Kulkarni', label: 'Level 4 (Std 9–12)', style: 'SSC & HSC · Exam preparation & structured concepts' },
}

const GREETINGS = {
  en: 'Hello, my little friend! Today we’re going to learn multiplication. Count the apples in each basket!',
  mr: 'नमस्कार, माझ्या छोट्या मित्रा! आज आपण गुणाकार शिकूया. प्रत्येक टोपलीतील सफरचंद मोजा!',
  hi: 'नमस्ते, मेरे छोटे दोस्त! आज हम गुणा सीखेंगे। हर टोकरी में सेब गिनिए!',
}

const EXPRESSIONS = ['happy', 'explaining', 'thinking', 'celebrating', 'encouraging', 'surprised']

export default function CartoonTeacher({ activeChild }) {
  const std = activeChild?.std_number || 3
  const defaultLvl = std <= 2 ? '1-2' : std <= 5 ? '3-5' : std <= 8 ? '6-8' : '9-12'

  const [ageLvl, setAgeLvl] = useState(defaultLvl)
  const [lang, setLang] = useState(activeChild?.preferred_lang_code || 'en')
  const [expression, setExpression] = useState('happy')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [bubbleText, setBubbleText] = useState(GREETINGS[activeChild?.preferred_lang_code || 'en'])

  const [chars, setChars] = useState([])
  const [selected, setSelected] = useState('maths_buddy')
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState(null)
  const [listening, setListening] = useState(false)

  // Visual Apple-Basket Multiplication Game
  const [groups, setGroups] = useState(2)
  const [perBasket, setPerBasket] = useState(3)
  const [basketAns, setBasketAns] = useState('')
  const [basketFeedback, setBasketFeedback] = useState('')
  const [stars, setStars] = useState(0)

  useEffect(() => {
    api('/api/plus/cartoon-teacher/characters').then((d) => setChars(d.characters || [])).catch(() => {})
    if (activeChild) {
      api(`/api/learning/progress?student_id=${activeChild.id}`).then((d) => setStars(d.progress?.maths_stars || 0)).catch(() => {})
    }
    return () => window.speechSynthesis?.cancel()
  }, [activeChild?.id])

  function changeLang(code) {
    setLang(code)
    setExpression('happy')
    setBubbleText(GREETINGS[code])
  }

  function speak(text, moodAfter = null) {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    u.onstart = () => setIsSpeaking(true)
    u.onend = () => {
      setIsSpeaking(false)
      if (moodAfter) setExpression(moodAfter)
    }
    u.onerror = () => setIsSpeaking(false)
    window.speechSynthesis.speak(u)
  }

  function nextBasket() {
    const g = 2 + Math.floor(Math.random() * 3)
    const p = 2 + Math.floor(Math.random() * 4)
    setGroups(g)
    setPerBasket(p)
    setBasketAns('')
    setBasketFeedback('')
    setExpression('explaining')
    setBubbleText(`New challenge! There are ${g} baskets with ${p} apples in each. How many apples altogether?`)
  }

  async function checkBasket(e) {
    e.preventDefault()
    if (!String(basketAns).trim()) return
    const correct = groups * perBasket
    if (Number(basketAns) === correct) {
      const msg = `Yay! ${groups} baskets × ${perBasket} apples = ${correct}! You earned a star!`
      setExpression('celebrating')
      setBubbleText(msg)
      setBasketFeedback(`🎉 ${msg} ⭐`)
      speak(msg, 'happy')
      if (activeChild) {
        const res = await api('/api/learning/progress', {
          method: 'PUT',
          body: JSON.stringify({ student_id: activeChild.id, add_stars: 1 }),
        }).catch(() => null)
        if (res?.progress) setStars(res.progress.maths_stars)
      }
    } else {
      const msg = `Good try! Let’s count gently together: ${Array(groups).fill(perBasket).join(' + ')} = ${correct}. Try the next basket!`
      setExpression('encouraging')
      setBubbleText(msg)
      setBasketFeedback(`💛 ${msg}`)
      speak(msg, 'encouraging')
    }
  }

  async function ask(e) {
    e.preventDefault()
    if (!question.trim()) return
    setExpression('thinking')
    setBubbleText('Let me check your approved school lessons…')
    const res = await api('/api/plus/cartoon-teacher/ask', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild?.id, character_key: selected, question }),
    })
    setReply(res)
    setExpression(res.safe_redirect ? 'encouraging' : 'explaining')
    setBubbleText(res.reply.split('\n')[0])
  }

  function voiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { alert('Voice input is not supported in this browser.'); return }
    const rec = new SR()
    rec.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    rec.onstart = () => { setListening(true); setExpression('surprised'); setBubbleText('I’m listening carefully… speak your question!') }
    rec.onend = () => setListening(false)
    rec.onresult = (ev) => {
      setQuestion(ev.results[0][0].transcript)
      setExpression('thinking')
    }
    rec.start()
  }

  const info = AGE_LEVELS[ageLvl]
  const current = chars.find((c) => c.key === selected)

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{info.teacher} — Animated AI Classroom</h1>
          <div className="muted">{info.style} · Approved Maharashtra Board content only</div>
        </div>
        <div className="row-gap">
          {[['en', 'English'], ['mr', 'मराठी'], ['hi', 'हिन्दी']].map(([code, name]) => (
            <button key={code} className={`btn btn-sm ${lang === code ? 'btn-primary' : ''}`} onClick={() => changeLang(code)}>
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Age-Group Selector */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row-gap" style={{ justifyContent: 'space-between' }}>
          <div className="row-gap">
            {Object.entries(AGE_LEVELS).map(([k, v]) => (
              <button key={k} className={`btn btn-sm ${ageLvl === k ? 'btn-primary' : ''}`} onClick={() => { setAgeLvl(k); setExpression('happy') }}>
                {v.label} ({v.teacher})
              </button>
            ))}
          </div>
          <span className="badge badge-green">⭐ {stars} stars</span>
        </div>
      </div>

      {/* Friendly, Slow, Voice-Based Multi-Agent RAG Tutor */}
      <FriendlyVoiceTutorPanel
        activeChild={activeChild}
        lang={lang}
        onLangChange={changeLang}
        onMood={setExpression}
      />

      {/* Animated Human-Like Cartoon Teacher Stage */}
      <div className="card" style={{ marginBottom: 16 }}>
        <CartoonTeacherAvatar
          ageLevel={ageLvl}
          expression={expression}
          isSpeaking={isSpeaking}
          message={bubbleText}
        />

        <div className="row-gap" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button className="btn btn-primary btn-sm" onClick={() => speak(bubbleText)}>🔊 Speak Aloud (Lip-Sync)</button>
          {EXPRESSIONS.map((m) => (
            <button key={m} className={`btn btn-sm ${expression === m ? 'btn-primary' : ''}`} onClick={() => setExpression(m)}>
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Apple-Basket Multiplication Game */}
      <div className="card center" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 8 }}>Visual Maths Game: {groups} × {perBasket} = ?</h3>
        <div className="row-gap" style={{ justifyContent: 'center', marginBottom: 14 }}>
          {Array.from({ length: groups }).map((_, g) => (
            <div key={g} style={{ border: '2px solid #702C32', borderRadius: 12, padding: '10px 14px', background: '#FFFFFF', minWidth: 96 }}>
              <div style={{ fontSize: '0.78rem', color: '#7C5C4B', marginBottom: 4 }}>🧺 Basket {g + 1}</div>
              <div style={{ fontSize: '1.5rem' }}>{'🍎'.repeat(perBasket)}</div>
            </div>
          ))}
        </div>

        <form onSubmit={checkBasket} className="row-gap" style={{ justifyContent: 'center' }}>
          <input value={basketAns} onChange={(e) => setBasketAns(e.target.value)} inputMode="numeric" placeholder="Count apples" style={{ width: 130, textAlign: 'center' }} />
          <button className="btn btn-primary">Check Answer</button>
          <button type="button" className="btn" onClick={nextBasket}>Next Game</button>
        </form>
        {basketFeedback && <p style={{ fontWeight: 600, marginTop: 10, marginBottom: 0 }}>{basketFeedback}</p>}
      </div>

      {/* RAG-Grounded Safe Q&A */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Ask Your Approved Syllabus Character</h3>
        <div className="row-gap" style={{ marginBottom: 10 }}>
          {chars.map((c) => (
            <button key={c.key} className={`btn btn-sm ${selected === c.key ? 'btn-primary' : ''}`} onClick={() => { setSelected(c.key); setReply(null); setExpression('happy') }}>
              {c.emoji} {c.name}
            </button>
          ))}
        </div>
        <form onSubmit={ask} className="row-gap">
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={`Ask ${current?.name || 'teacher'} about Fractions, Chandrayaan-3, or Maharashtra…`} style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={voiceInput}>{listening ? '🎙️ Listening…' : '🎙️ Speak'}</button>
          <button className="btn btn-primary">Ask</button>
        </form>
      </div>

      {reply && (
        <div className="card">
          <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>{reply.emoji} {reply.character}</h3>
            <button className="btn btn-sm" onClick={() => speak(reply.reply, 'happy')}>🔊 Listen</button>
          </div>
          <p style={{ whiteSpace: 'pre-line' }}>{reply.reply}</p>
          {reply.sources?.length > 0 && (
            <div className="row-gap" style={{ marginTop: 8 }}>
              {reply.sources.map((s, i) => <span key={i} className="badge badge-green">{s.type}: {s.title}</span>)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
