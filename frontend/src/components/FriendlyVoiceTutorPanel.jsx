import React, { useEffect, useRef, useState } from 'react'
import { HelpCircle, Lightbulb, Mic, Pause, Play, RefreshCw, Square, Volume2 } from 'lucide-react'
import { api } from '../api.js'

const SPEEDS = [
  { id: 'slow', label: 'Slow (0.72×)', rate: 0.72 },
  { id: 'normal', label: 'Normal (1.0×)', rate: 1.0 },
  { id: 'fast', label: 'Fast (1.25×)', rate: 1.25 },
]

export default function FriendlyVoiceTutorPanel({ activeChild, lang, onLangChange, onMood }) {
  const std = activeChild?.std_number || 5
  const [question, setQuestion] = useState('')
  const [speed, setSpeed] = useState('slow')
  const [autoRead, setAutoRead] = useState(true)
  const [result, setResult] = useState(null)
  const [activeSentence, setActiveSentence] = useState(-1)
  const [isPaused, setIsPaused] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState('')
  const [loading, setLoading] = useState(false)
  const stopFlag = useRef(false)

  useEffect(() => () => { stopFlag.current = true; window.speechSynthesis?.cancel() }, [])

  function stopSpeech() {
    stopFlag.current = true
    window.speechSynthesis?.cancel()
    setActiveSentence(-1)
    setIsPaused(false)
  }

  function speakSentences(sentences) {
    if (!window.speechSynthesis) {
      setVoiceNote('Audio playback is unavailable in this browser — reading text mode is active.')
      return
    }
    stopSpeech()
    stopFlag.current = false
    const rate = SPEEDS.find((s) => s.id === speed)?.rate || 0.72
    const speechLang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    let idx = 0

    const next = () => {
      if (stopFlag.current || idx >= sentences.length) {
        setActiveSentence(-1)
        return
      }
      setActiveSentence(idx)
      const u = new SpeechSynthesisUtterance(sentences[idx])
      u.lang = speechLang
      u.rate = rate
      u.onend = () => { idx += 1; next() }
      u.onerror = () => {
        setVoiceNote('Voice synthesis encountered an error — text learning remains available.')
        setActiveSentence(-1)
      }
      window.speechSynthesis.speak(u)
    }
    next()
  }

  function pauseSpeech() {
    if (window.speechSynthesis?.speaking && !isPaused) {
      window.speechSynthesis.pause()
      setIsPaused(true)
    }
  }

  function resumeSpeech() {
    if (window.speechSynthesis && isPaused) {
      window.speechSynthesis.resume()
      setIsPaused(false)
    }
  }

  async function runAction(action) {
    if (action === 'teach' && !question.trim()) return
    setLoading(true); setVoiceNote('')
    onMood?.('thinking')
    try {
      const r = await api('/api/ai/friendly-teacher', {
        method: 'POST',
        body: JSON.stringify({
          student_id: activeChild?.id || null,
          standard: std,
          lang,
          action,
          question: question.trim() || result?.citation || 'chapter',
        }),
      })
      setResult(r)
      onMood?.(r.safe_redirect ? 'encouraging' : 'explaining')
      if (autoRead && Array.isArray(r.sentences) && r.sentences.length > 0) {
        speakSentences(r.sentences)
      }
    } catch (e) {
      setVoiceNote(e.message)
    } finally {
      setLoading(false)
    }
  }

  function startMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      setVoiceNote('Microphone speech-to-text is not supported in this browser. Please type your question.')
      return
    }
    const rec = new SR()
    rec.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    rec.onstart = () => setListening(true)
    rec.onend = () => setListening(false)
    rec.onerror = () => { setListening(false); setVoiceNote('Could not capture voice — please try typing.') }
    rec.onresult = (ev) => setQuestion(ev.results[0][0].transcript)
    rec.start()
  }

  return (
    <div className="card" style={{ marginBottom: 16, borderLeft: '4px solid #702C32' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0 }}>Friendly, Slow, Voice-Based AI Teacher (Std {std})</h3>
          <div className="muted" style={{ fontSize: 12 }}>Step-by-step guided learning grounded in approved Maharashtra Board chapters — never invents citations.</div>
        </div>
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          {[['en', 'English'], ['mr', 'मराठी'], ['hi', 'हिन्दी']].map(([code, name]) => (
            <button key={code} type="button" className={`btn btn-sm ${lang === code ? 'btn-primary' : ''}`} onClick={() => onLangChange?.(code)}>{name}</button>
          ))}
        </div>
      </div>

      {/* Speed & Auto-Read Controls */}
      <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 10, fontSize: 12 }}>
        <span className="muted">Speech Speed:</span>
        {SPEEDS.map((s) => (
          <button key={s.id} type="button" className={`btn btn-sm ${speed === s.id ? 'btn-primary' : ''}`} onClick={() => setSpeed(s.id)}>{s.label}</button>
        ))}
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 8 }}>
          <input type="checkbox" checked={autoRead} onChange={(e) => setAutoRead(e.target.checked)} />
          Auto-read explanations
        </label>
      </div>

      {/* Ask Row */}
      <form onSubmit={(e) => { e.preventDefault(); runAction('teach') }} className="row-gap" style={{ marginBottom: 10 }}>
        <input
          style={{ flex: 1 }}
          placeholder="Ask one question about your chapter (e.g. Fractions, Algebra, Motion)…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button type="button" className="btn btn-sm" onClick={startMic}>
          <Mic size={14} /> {listening ? 'Listening…' : 'Speak'}
        </button>
        <button className="btn btn-primary btn-sm" disabled={loading}>
          {loading ? 'Thinking…' : 'Teach Me Slowly'}
        </button>
      </form>

      {/* Guided Buttons */}
      <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        <button type="button" className="btn btn-sm" onClick={() => runAction('explain_again')}><RefreshCw size={13} /> Explain Again</button>
        <button type="button" className="btn btn-sm" onClick={() => runAction('hint')}><Lightbulb size={13} /> Give Me a Hint</button>
        <button type="button" className="btn btn-sm" onClick={() => runAction('example')}><HelpCircle size={13} /> Show an Example</button>
        <button type="button" className="btn btn-sm" onClick={() => runAction('check')}>Check My Understanding</button>
        <button type="button" className="btn btn-sm" onClick={() => runAction('next_step')}>Next Step</button>
        <button type="button" className="btn btn-danger btn-sm" onClick={stopSpeech}><Square size={12} /> Stop Teaching</button>
      </div>

      {voiceNote && <div className="alert alert-error" style={{ fontSize: 12, marginBottom: 10 }}>{voiceNote}</div>}

      {/* Explanation with Sentence Highlighting + Playback Controls */}
      {result && (
        <div style={{ padding: 12, borderRadius: 10, background: 'rgba(112,44,50,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {(result.pipeline || []).map((step) => (
                <span key={step} className="badge badge-blue" style={{ fontSize: 10 }}>{step}</span>
              ))}
            </div>
            <div className="row-gap">
              <button type="button" className="btn btn-sm" onClick={() => speakSentences(result.sentences || [])}><Play size={12} /> Play</button>
              <button type="button" className="btn btn-sm" onClick={pauseSpeech}><Pause size={12} /> Pause</button>
              <button type="button" className="btn btn-sm" onClick={resumeSpeech}><Volume2 size={12} /> Resume</button>
              <button type="button" className="btn btn-sm" onClick={() => speakSentences(result.sentences || [])}><RefreshCw size={12} /> Repeat</button>
              <button type="button" className="btn btn-danger btn-sm" onClick={stopSpeech}><Square size={12} /> Stop</button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            {(result.sentences || []).map((s, i) => (
              <div
                key={i}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 14,
                  background: activeSentence === i ? '#fff3b0' : 'transparent',
                  fontWeight: activeSentence === i ? 600 : 400,
                }}
              >
                {s}
              </div>
            ))}
          </div>

          {result.follow_up_question && (
            <div style={{ fontWeight: 600, color: '#702C32', fontSize: 13.5, marginBottom: 6 }}>
              Your turn: {result.follow_up_question}
            </div>
          )}

          {result.citation ? (
            <span className="badge badge-green">{result.citation}</span>
          ) : (
            <span className="badge badge-gold">No approved textbook match found (no citation invented)</span>
          )}
        </div>
      )}
    </div>
  )
}
