import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Championship({ activeChild }) {
  const [data, setData] = useState(null)
  const [msg, setMsg] = useState('')

  function load() {
    const q = activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/plus/championship${q}`).then(setData).catch(() => {})
  }
  useEffect(load, [activeChild?.id])

  async function complete(cadence, name) {
    if (!activeChild) return
    await api('/api/plus/championship/attempt', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild.id, cadence, activity_name: name, score: 4, max_score: 5 }),
    })
    setMsg(`Logged "${name}" (4/5) — personal milestone checked!`)
    load()
  }

  if (!data) return <div className="card muted">Loading…</div>

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🏆 Quiz &amp; Championship</h1>
          <div className="muted">Personal improvement awards &amp; milestones — no public rankings or pressure for younger children.</div>
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Daily Activities</h3>
          {data.daily.map((a) => (
            <div key={a} className="row-gap" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>{a}</span>
              {activeChild && <button className="btn btn-sm" onClick={() => complete('Daily', a)}>Log Done</button>}
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Weekly Challenges</h3>
          {data.weekly.map((a) => (
            <div key={a} className="row-gap" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>{a}</span>
              {activeChild && <button className="btn btn-sm" onClick={() => complete('Weekly', a)}>Log Done</button>}
            </div>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Monthly Assessments</h3>
          {data.monthly.map((a) => (
            <div key={a} className="row-gap" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>{a}</span>
              {activeChild && <button className="btn btn-sm" onClick={() => complete('Monthly', a)}>Log Done</button>}
            </div>
          ))}
        </div>
        <div className="card">
          <h3>My Personal Rewards &amp; Badges</h3>
          {data.achievements.map((r) => (
            <div key={r.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span className="badge badge-green">{r.reward_type}</span> <strong>{r.title}</strong>
              <div className="muted">{r.description}</div>
            </div>
          ))}
          {!data.achievements.length && <p className="muted">Complete activities to earn badges &amp; milestones!</p>}
        </div>
      </div>
    </div>
  )
}
