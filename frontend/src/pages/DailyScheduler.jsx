import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function DailyScheduler({ activeChild }) {
  const [plan, setPlan] = useState(null)

  function load() {
    if (!activeChild) return
    api(`/api/plus/scheduler?student_id=${activeChild.id}`).then(setPlan).catch(() => {})
  }
  useEffect(load, [activeChild?.id])

  async function toggleDone(item) {
    await api(`/api/plus/scheduler/${item.id}`, { method: 'PUT', body: JSON.stringify({ completed: !item.completed }) })
    load()
  }

  async function updateMinutes(item, mins) {
    await api(`/api/plus/scheduler/${item.id}`, { method: 'PUT', body: JSON.stringify({ suggested_minutes: Number(mins) }) })
    load()
  }

  if (!activeChild) return <div className="card muted">Select a linked child to view their suggested daily learning plan.</div>
  if (!plan) return <div className="card muted">Loading schedule…</div>

  const totalMins = plan.items.reduce((s, i) => s + i.suggested_minutes, 0)
  const doneCount = plan.items.filter((i) => i.completed).length

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🗓️ Daily Learning Scheduler — {activeChild.full_name}</h1>
          <div className="muted">
            Standard {plan.standard} · {plan.plan_date} · Suggested plan (adjustable — not compulsory limits)
          </div>
        </div>
        <span className="badge badge-blue">{doneCount} / {plan.items.length} done · {totalMins} mins total</span>
      </div>

      <div className="card">
        <table>
          <thead><tr><th>Done</th><th>Activity</th><th>Suggested Minutes (Adjustable)</th></tr></thead>
          <tbody>
            {plan.items.map((item) => (
              <tr key={item.id}>
                <td style={{ width: 60 }}>
                  <input type="checkbox" checked={Boolean(item.completed)} onChange={() => toggleDone(item)} style={{ width: 18, height: 18 }} />
                </td>
                <td style={{ textDecoration: item.completed ? 'line-through' : 'none' }}><strong>{item.activity_name}</strong></td>
                <td style={{ width: 180 }}>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={item.suggested_minutes}
                    onChange={(e) => updateMinutes(item, e.target.value)}
                    style={{ width: 90 }}
                  /> mins
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
