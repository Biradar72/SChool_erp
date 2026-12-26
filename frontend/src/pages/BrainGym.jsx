import React, { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'

const STAGE_PUZZLES = {
  '1-5': { seq: [2, 4, 6, 8], ans: 10, hint: 'Add 2 each time', missing: ['3', '+', '?', '=', '9'], missingAns: 6, word: 'E L P P A', wordAns: 'APPLE', logic: 'Which does NOT belong: Mango, Banana, Chair, Apple?', logicOpts: ['Mango', 'Chair', 'Apple'], logicAns: 'Chair' },
  '6-8': { seq: [3, 6, 12, 24], ans: 48, hint: 'Multiply by 2 each time', missing: ['7', '×', '?', '=', '56'], missingAns: 8, word: 'T E N A L P', wordAns: 'PLANET', logic: 'If A=1, B=2, C=3, what is CAT?', logicOpts: ['20', '24', '26'], logicAns: '24' },
  '9-12': { seq: [2, 6, 12, 20], ans: 30, hint: 'n × (n + 1): 1×2, 2×3, 3×4, 4×5...', missing: ['?', '²', '−', '4', '=', '45'], missingAns: 7, word: 'Y R O M E M', wordAns: 'MEMORY', logic: 'All roses are flowers. Some flowers fade quickly. Must some roses fade quickly?', logicOpts: ['Yes', 'No, not guaranteed', 'Always'], logicAns: 'No, not guaranteed' },
}

const SUDOKU_SOLUTION = [
  [1, 2, 3, 4],
  [3, 4, 1, 2],
  [2, 1, 4, 3],
  [4, 3, 2, 1],
]
const SUDOKU_INITIAL = [
  [1, '', 3, ''],
  ['', 4, '', 2],
  [2, '', 4, ''],
  ['', 3, '', 1],
]

export default function BrainGym({ activeChild }) {
  const defaultStage = (activeChild?.std_number || 5) <= 5 ? '1-5' : (activeChild?.std_number || 5) <= 8 ? '6-8' : '9-12'
  const [stage, setStage] = useState(defaultStage)
  const [game, setGame] = useState('memory')
  const [scores, setScores] = useState([])

  // Memory cards
  const [cards, setCards] = useState([])
  const [open, setOpen] = useState([])
  const [found, setFound] = useState([])
  const timerRef = useRef(null)

  // Puzzles
  const [seqAns, setSeqAns] = useState('')
  const [missAns, setMissAns] = useState('')
  const [wordAns, setWordAns] = useState('')
  const [grid, setGrid] = useState(SUDOKU_INITIAL.map((r) => [...r]))
  const [msg, setMsg] = useState('')

  const p = STAGE_PUZZLES[stage]

  function shuffle() {
    clearTimeout(timerRef.current)
    const list = ['🐘', '🦚', '🐯', '🥭']
    setCards([...list, ...list].sort(() => Math.random() - 0.5))
    setOpen([])
    setFound([])
  }
  function loadScores() {
    if (!activeChild) return
    api(`/api/plus/brain-gym/scores?student_id=${activeChild.id}`).then((d) => setScores(d.scores || [])).catch(() => {})
  }
  useEffect(() => { shuffle(); loadScores(); return () => clearTimeout(timerRef.current) }, [activeChild?.id])

  async function record(activityKey, pts) {
    setMsg(`✅ Great job! +${pts} points`)
    if (activeChild) {
      await api('/api/plus/brain-gym/scores', { method: 'POST', body: JSON.stringify({ student_id: activeChild.id, activity_key: activityKey, stage_group: stage, score: pts }) }).catch(() => {})
      loadScores()
    }
  }

  function flip(i) {
    const c = cards[i]
    if (open.length === 2 || open.includes(i) || found.includes(c)) return
    const next = [...open, i]
    setOpen(next)
    if (next.length < 2) return
    if (cards[next[0]] === c) {
      const nextFound = [...found, c]
      setFound(nextFound)
      setOpen([])
      if (nextFound.length === 4) record('memory_cards', 20)
    } else timerRef.current = setTimeout(() => setOpen([]), 700)
  }

  function checkSudoku() {
    const ok = grid.every((row, r) => row.every((val, c) => Number(val) === SUDOKU_SOLUTION[r][c]))
    if (ok) record('sudoku_4x4', 30)
    else setMsg('🔁 Not quite right yet — every row and column needs 1, 2, 3, 4.')
  }

  return (
    <div>
      <div className="page-header">
        <h1>🧠 Brain Gym</h1>
        <div className="row-gap">
          {['1-5', '6-8', '9-12'].map((s) => (
            <button key={s} className={`btn btn-sm ${stage === s ? 'btn-primary' : ''}`} onClick={() => { setStage(s); setMsg('') }}>
              Std {s}
            </button>
          ))}
        </div>
      </div>

      <div className="row-gap" style={{ marginBottom: 16 }}>
        {[
          ['memory', 'Memory Cards'],
          ['sequence', 'Sequences & Missing #'],
          ['sudoku', '4×4 Sudoku'],
          ['word', 'Word Puzzle'],
          ['logic', 'Logical Reasoning'],
        ].map(([k, label]) => (
          <button key={k} className={`btn btn-sm ${game === k ? 'btn-primary' : ''}`} onClick={() => { setGame(k); setMsg('') }}>{label}</button>
        ))}
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}

      {game === 'memory' && (
        <div className="card center">
          <h3>Memory Card Matching (Std {stage})</h3>
          <div className="memory-grid">
            {cards.map((c, i) => (
              <button key={i} className="memory-card" onClick={() => flip(i)}>{open.includes(i) || found.includes(c) ? c : '❓'}</button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={shuffle}>↻ Shuffle</button>
        </div>
      )}

      {game === 'sequence' && (
        <div className="grid-2">
          <div className="card center">
            <h3>Number Sequence</h3>
            <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{p.seq.join(', ')}, ?</p>
            <p className="muted">Hint: {p.hint}</p>
            <input value={seqAns} onChange={(e) => setSeqAns(e.target.value)} style={{ width: 120, textAlign: 'center', marginBottom: 8 }} />
            <br />
            <button className="btn btn-primary btn-sm" onClick={() => (Number(seqAns) === p.ans ? record('number_sequence', 15) : setMsg('🔁 Try checking the pattern again.'))}>Check</button>
          </div>
          <div className="card center">
            <h3>Missing-Number Puzzle</h3>
            <p style={{ fontSize: '1.6rem', fontWeight: 700 }}>{p.missing.join(' ')}</p>
            <input value={missAns} onChange={(e) => setMissAns(e.target.value)} style={{ width: 120, textAlign: 'center', marginBottom: 8 }} />
            <br />
            <button className="btn btn-primary btn-sm" onClick={() => (Number(missAns) === p.missingAns ? record('missing_number', 15) : setMsg('🔁 Try solving backwards!'))}>Check</button>
          </div>
        </div>
      )}

      {game === 'sudoku' && (
        <div className="card center">
          <h3>Mini Sudoku (4×4)</h3>
          <p className="muted">Fill 1–4 so each row and column contains every digit once.</p>
          <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(4, 48px)', gap: 6, margin: '12px 0' }}>
            {grid.map((row, r) => row.map((val, c) => (
              <input
                key={`${r}-${c}`}
                value={val}
                maxLength={1}
                disabled={SUDOKU_INITIAL[r][c] !== ''}
                onChange={(e) => setGrid((g) => g.map((rr, ri) => ri === r ? rr.map((cc, ci) => ci === c ? e.target.value : cc) : rr))}
                style={{ width: 48, height: 48, textAlign: 'center', fontWeight: 700, background: SUDOKU_INITIAL[r][c] !== '' ? '#F0DCD9' : '#FFFFFF' }}
              />
            )))}
          </div>
          <br />
          <button className="btn btn-primary btn-sm" onClick={checkSudoku}>Check Sudoku</button>
        </div>
      )}

      {game === 'word' && (
        <div className="card center">
          <h3>Unscramble the Word (Std {stage})</h3>
          <p style={{ fontSize: '1.8rem', fontWeight: 700, letterSpacing: 4 }}>{p.word}</p>
          <input value={wordAns} onChange={(e) => setWordAns(e.target.value)} style={{ width: 180, textAlign: 'center', marginBottom: 8 }} />
          <br />
          <button className="btn btn-primary btn-sm" onClick={() => (wordAns.trim().toUpperCase() === p.wordAns ? record('word_puzzle', 15) : setMsg('🔁 Try rearranging the letters!'))}>Check</button>
        </div>
      )}

      {game === 'logic' && (
        <div className="card center">
          <h3>Logical Reasoning (Std {stage})</h3>
          <p style={{ fontSize: '1.15rem', fontWeight: 600 }}>{p.logic}</p>
          <div className="row-gap" style={{ justifyContent: 'center' }}>
            {p.logicOpts.map((opt) => (
              <button key={opt} className="btn btn-sm" onClick={() => (opt === p.logicAns ? record('logical_reasoning', 15) : setMsg('🔁 Think carefully and try again!'))}>{opt}</button>
            ))}
          </div>
        </div>
      )}

      {scores.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Recent Brain Gym Scores</h3>
          <div className="row-gap">
            {scores.slice(0, 6).map((s) => (
              <span key={s.id} className="badge badge-blue">{s.activity_key} (Std {s.stage_group}): +{s.score}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
