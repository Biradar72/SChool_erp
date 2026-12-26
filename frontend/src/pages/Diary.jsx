import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Diary({ activeChild }) {
  const [diary, setDiary] = useState(null)
  useEffect(() => {
    if (!activeChild) return
    api(`/api/erp/diary?student_id=${activeChild.id}`).then(setDiary).catch(() => setDiary(null))
  }, [activeChild?.id])

  if (!activeChild) return <div className="card muted">No linked student found.</div>
  if (!diary) return <div className="card muted">Loading diary…</div>

  return (
    <div>
      <div className="page-header">
        <h1>📔 Digital School Diary — {activeChild.full_name}</h1>
        <span className="badge badge-blue">{activeChild.standard_label}-{activeChild.division_name}</span>
      </div>

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Recent Attendance</h3>
          {diary.attendance.map((a) => (
            <div key={a.date} className="row-gap" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>{a.date}</span>
              <span className={`badge ${a.status === 'Present' ? 'badge-green' : a.status === 'Late' ? 'badge-yellow' : 'badge-red'}`}>{a.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Homework</h3>
          {diary.homework.map((h, i) => (
            <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <strong>{h.title}</strong>
              <div className="muted">{h.subject_name} · Due {h.due_date}</div>
            </div>
          ))}
          {!diary.homework.length && <p className="muted">No homework posted yet.</p>}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Teacher Remarks</h3>
          {diary.remarks.map((r, i) => (
            <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div>{r.remark}</div>
              <div className="muted">{r.teacher_name} · {r.remark_date}</div>
            </div>
          ))}
          {!diary.remarks.length && <p className="muted">No remarks yet.</p>}
        </div>

        <div className="card">
          <h3>Upcoming Events &amp; Notices</h3>
          {diary.events.map((e, i) => (
            <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <strong>{e.title}</strong> <span className="badge badge-blue">{e.event_type}</span>
              <div className="muted">{e.event_date}</div>
            </div>
          ))}
          {diary.notices.map((n, i) => (
            <div key={`n-${i}`} style={{ padding: '6px 0' }}>
              <strong>{n.title}</strong>
              <div className="muted">{n.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
