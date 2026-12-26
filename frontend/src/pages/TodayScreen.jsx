import React, { useEffect, useState } from 'react'
import { api } from '../api.js'
import CartoonTeacherAvatar from '../components/CartoonTeacherAvatar.jsx'

export default function TodayScreen({ user, activeChild }) {
  const [standard, setStandard] = useState((activeChild?.std_number || 3) <= 5 ? 3 : 7)
  const [lang, setLang] = useState(activeChild?.preferred_lang_code || 'en')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)

  // Quiz & hint-before-answer state
  const [qIdx, setQIdx] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)

  // Report a mistake state
  const [showReport, setShowReport] = useState(false)
  const [reportText, setReportText] = useState('')
  const [reportMsg, setReportMsg] = useState('')

  function load() {
    setLoading(true)
    setError('')
    const q = activeChild ? `?student_id=${activeChild.id}&standard=${standard}` : `?standard=${standard}`
    api(`/api/plan/today${q}`)
      .then((d) => {
        setData(d)
        setQIdx(0)
        setScore(0)
        setDone(false)
        setFeedback(null)
        setShowHint(false)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setStarted(false)
    load()
    return () => window.speechSynthesis?.cancel()
  }, [activeChild?.id, standard])

  function speak(text) {
    if (!window.speechSynthesis || !text) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
    u.onstart = () => setIsSpeaking(true)
    u.onend = () => setIsSpeaking(false)
    u.onerror = () => setIsSpeaking(false)
    window.speechSynthesis.speak(u)
  }

  async function chooseAnswer(choice) {
    const q = data.questions[qIdx]
    if (!q) return
    const res = await api('/api/plan/check', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild?.id, question_id: q.id, choice }),
    })
    setFeedback(res)
    if (res.correct) setScore((s) => s + 1)
    speak(res.correct ? `Great job! ${res.explanation}` : `Good try! ${res.explanation}`)
  }

  async function nextQuestion() {
    setFeedback(null)
    setShowHint(false)
    if (qIdx + 1 < data.questions.length) {
      setQIdx(qIdx + 1)
    } else {
      setDone(true)
      if (activeChild && data.lesson) {
        await api('/api/plan/complete-lesson', {
          method: 'POST',
          body: JSON.stringify({ student_id: activeChild.id, lesson_id: data.lesson.id, score, max_score: data.questions.length }),
        }).catch(() => {})
      }
    }
  }

  async function submitMistake(e) {
    e.preventDefault()
    if (!reportText.trim() || !data?.lesson) return
    await api('/api/plan/report-mistake', {
      method: 'POST',
      body: JSON.stringify({ lesson_id: data.lesson.id, reason: reportText }),
    })
    setReportText('')
    setShowReport(false)
    setReportMsg('Thank you! Mistake reported for teacher review.')
  }

  if (loading) return <div className="card muted center">Loading today’s lesson…</div>
  if (error) return <div className="alert alert-error">Could not load Today screen: {error}</div>
  if (!data?.lesson) return <div className="card muted center">No approved daily lesson available yet for Standard {standard}.</div>

  const lesson = data.lesson
  const story = lang === 'mr' ? lesson.story_mr : lang === 'hi' ? lesson.story_hi : lesson.story_en
  const curQ = data.questions[qIdx]
  const mood = done ? 'celebrating' : feedback ? (feedback.correct ? 'celebrating' : 'encouraging') : showHint ? 'thinking' : started ? 'explaining' : 'happy'

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1>Today’s Daily Lesson</h1>
          <div className="muted">
            Day {lesson.day_number} · {lesson.subject} · {lesson.chapter_title} · ~{lesson.duration_minutes} mins
          </div>
        </div>
        <div className="row-gap">
          {[3, 7].map((s) => (
            <button key={s} className={`btn btn-sm ${standard === s ? 'btn-primary' : ''}`} onClick={() => setStandard(s)}>
              Std {s}
            </button>
          ))}
          {[['en', 'EN'], ['mr', 'मराठी'], ['hi', 'हिन्दी']].map(([code, lbl]) => (
            <button key={code} className={`btn btn-sm ${lang === code ? 'btn-primary' : ''}`} onClick={() => setLang(code)}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {reportMsg && <div className="alert alert-ok">{reportMsg}</div>}

      {/* Main Today card — ONE clear Start button before starting */}
      <div className="card" style={{ marginBottom: 16 }}>
        <CartoonTeacherAvatar
          ageLevel={standard <= 5 ? '3-5' : '6-8'}
          expression={mood}
          isSpeaking={isSpeaking}
          message={
            !started
              ? `Ready for today’s 5-minute lesson: "${lesson.title}"? Press Start when you’re ready!`
              : done
                ? `Wonderful work! You finished "${lesson.title}" (${score}/${data.questions.length}).`
                : story
          }
        />

        {!started ? (
          <div className="center" style={{ marginTop: 14 }}>
            <button
              className="btn btn-primary"
              style={{ fontSize: '1.15rem', padding: '12px 36px', borderRadius: 12 }}
              onClick={() => { setStarted(true); speak(story) }}
            >
              ▶ Start
            </button>
            <div className="muted" style={{ marginTop: 12 }}>
              Smart Revision due: <strong>{data.revision_due.length}</strong> · Strong topics: <strong>{data.strong_topics_count}</strong>
            </div>
          </div>
        ) : (
          <div className="row-gap" style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <button className="btn btn-sm" onClick={() => speak(story)}>🔊 Read Aloud</button>
            {lesson.vedic_tip && <span className="badge badge-blue">💡 Tip: {lesson.vedic_tip}</span>}
            <button className="btn btn-sm" onClick={() => setShowReport((v) => !v)}>🚩 Report a mistake</button>
          </div>
        )}
      </div>

      {showReport && (
        <div className="card" style={{ marginBottom: 16 }}>
          <form onSubmit={submitMistake} className="row-gap">
            <input value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder="Describe the mistake in this lesson or translation…" style={{ flex: 1 }} required />
            <button className="btn btn-primary btn-sm">Send Report</button>
          </form>
        </div>
      )}

      {/* Interactive Quiz with Hint-Before-Answer & 1-3-7 Smart Revision */}
      {started && !done && curQ && (
        <div className="card center" style={{ marginBottom: 16 }}>
          <div className="muted">Question {qIdx + 1} of {data.questions.length}</div>
          <h2 style={{ marginBottom: 6 }}>{curQ.prompt}</h2>
          {curQ.visual_hint && <div style={{ fontSize: '1.75rem', marginBottom: 10 }}>{curQ.visual_hint}</div>}

          {!feedback && (
            <div style={{ marginBottom: 10 }}>
              <button className="btn btn-sm" onClick={() => setShowHint(true)}>💡 Need a Hint?</button>
              {showHint && <div className="alert" style={{ background: '#F5E6D8', color: '#60402F', marginTop: 8 }}>{curQ.hint_text}</div>}
            </div>
          )}

          <div className="row-gap" style={{ justifyContent: 'center' }}>
            {[['A', curQ.option_a], ['B', curQ.option_b], ['C', curQ.option_c]].map(([key, label]) => (
              <button key={key} className="btn" style={{ minWidth: 110, fontWeight: 600 }} disabled={Boolean(feedback)} onClick={() => chooseAnswer(key)}>
                {key}. {label}
              </button>
            ))}
          </div>

          {feedback && (
            <div style={{ marginTop: 14 }}>
              <div className={`alert ${feedback.correct ? 'alert-ok' : 'alert-error'}`}>
                <strong>{feedback.correct ? '✅ Correct!' : '💛 Gentle tip:'}</strong> {feedback.explanation}
                {feedback.revision_status && <div style={{ marginTop: 4, fontSize: '0.85rem' }}>{feedback.revision_status}</div>}
              </div>
              <button className="btn btn-primary btn-sm" onClick={nextQuestion}>
                {qIdx + 1 < data.questions.length ? 'Next Question →' : 'Finish Lesson 🎉'}
              </button>
            </div>
          )}
        </div>
      )}

      {started && done && (
        <div className="card center" style={{ marginBottom: 16 }}>
          <h2>🎉 Lesson Complete! ({score} / {data.questions.length})</h2>
          {lesson.writing_prompt && <p><strong>Optional Writing Task:</strong> {lesson.writing_prompt}</p>}
          <button className="btn btn-primary" onClick={load}>Load Next Day’s Lesson</button>
        </div>
      )}

      {/* Progress Track for the 5 Standard 3 / Standard 7 Trial Lessons */}
      <div className="card">
        <h3>Standard {standard} Trial Plan (5 Syllabus-Linked Maths Lessons)</h3>
        <div className="row-gap">
          {data.all_lessons.map((l) => (
            <span key={l.id} className={`badge ${l.completed ? 'badge-green' : 'badge-blue'}`}>
              {l.completed ? '✅' : '○'} Day {l.day_number}: {l.title}
            </span>
          ))}
        </div>
        <div className="muted" style={{ marginTop: 10 }}>
          Smart Revision rule: wrong answers return after <strong>1, 3, and 7 days</strong>. A topic is marked strong only after solving it on separate days.
        </div>
      </div>
    </div>
  )
}
