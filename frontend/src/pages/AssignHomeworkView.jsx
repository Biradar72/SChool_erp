import React, { useEffect, useState } from 'react'
import { RefreshCw, Send, XCircle } from 'lucide-react'
import { api } from '../api.js'

export default function AssignHomeworkView() {
  const [hwList, setHwList] = useState([])
  const [meta, setMeta] = useState({ divisions: [] })
  const [students, setStudents] = useState([])
  const [assignments, setAssignments] = useState([])

  const [homeworkId, setHomeworkId] = useState('')
  const [selectedDivs, setSelectedDivs] = useState([])
  const [selectedStudents, setSelectedStudents] = useState([])
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10))
  const [publishAt, setPublishAt] = useState('')
  const [notifyParents, setNotifyParents] = useState(true)
  const [preview, setPreview] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/teacher-portal/homework').then((d) => {
      setHwList(d.homework || [])
      if (!homeworkId && d.homework?.[0]) {
        setHomeworkId(String(d.homework[0].id))
        setDueDate(d.homework[0].due_date)
      }
    }).catch(() => {})
    api('/api/teacher-portal/homework/meta').then(setMeta).catch(() => {})
    api('/api/student-mgmt/students').then((d) => setStudents(d.students || [])).catch(() => {})
    api('/api/teacher-portal/homework-assignments').then((d) => setAssignments(d.assignments || [])).catch(() => {})
  }

  useEffect(load, [])

  const selectedHw = hwList.find((h) => String(h.id) === String(homeworkId))

  async function doAssign() {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/teacher-portal/homework/${homeworkId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          division_ids: selectedDivs,
          student_ids: selectedStudents,
          due_date: dueDate,
          publish_at: publishAt,
          notify_parents: notifyParents,
        }),
      })
      setMsg(`Assigned to ${r.recipients} student(s) (${r.status}). Parent notifications sent: ${r.notified}.`)
      setSelectedDivs([])
      setSelectedStudents([])
      setPreview(false)
      load()
    } catch (e) { setErr(e.message) }
  }

  async function cancelAssignment(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/teacher-portal/homework-assignments/${id}/cancel`, { method: 'PATCH' })
      setMsg('Assignment cancelled.')
      load()
    } catch (e) { setErr(e.message) }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Assign Homework</h1>
          <div className="muted">Distribute to allocated classes/divisions or selected students, schedule future publication &amp; track recipients.</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div className="form-row">
          <label style={{ flex: 2, display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Select Homework to Distribute *</span>
            <select value={homeworkId} onChange={(e) => {
              setHomeworkId(e.target.value)
              const h = hwList.find((x) => String(x.id) === e.target.value)
              if (h?.due_date) setDueDate(h.due_date)
            }}>
              {hwList.map((h) => <option key={h.id} value={h.id}>{h.title} ({h.class_label} · {h.subject_name})</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Deadline for this group</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Schedule Publication (optional)</span>
            <input type="date" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
          </label>
        </div>

        <div>
          <strong style={{ fontSize: 13 }}>Assign to Allocated Class(es) / Division(s):</strong>
          <div className="row-gap" style={{ flexWrap: 'wrap', marginTop: 6 }}>
            {(meta.divisions || []).map((d) => (
              <label key={d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, background: 'rgba(112,44,50,0.06)', fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={selectedDivs.includes(d.id)}
                  onChange={(e) => setSelectedDivs((prev) => e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id))}
                />
                {d.class_label}
              </label>
            ))}
          </div>
        </div>

        <div>
          <strong style={{ fontSize: 13 }}>Or Select Individual Student(s):</strong>
          <div className="row-gap" style={{ flexWrap: 'wrap', marginTop: 6 }}>
            {students.map((s) => (
              <label key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, background: 'rgba(29,78,216,0.07)', fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={selectedStudents.includes(s.id)}
                  onChange={(e) => setSelectedStudents((prev) => e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id))}
                />
                {s.full_name} ({s.class_label})
              </label>
            ))}
          </div>
        </div>

        <div className="row-gap" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={notifyParents} onChange={(e) => setNotifyParents(e.target.checked)} />
            Send in-app notifications to parents &amp; students
          </label>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" disabled={!homeworkId || (selectedDivs.length === 0 && selectedStudents.length === 0)} onClick={() => setPreview(true)}>
              Preview Before Assigning
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={!homeworkId || (selectedDivs.length === 0 && selectedStudents.length === 0)} onClick={doAssign}>
              <Send size={13} /> Assign Homework
            </button>
          </div>
        </div>

        {preview && selectedHw && (
          <div className="alert alert-ok">
            <strong>Preview:</strong> Assigning <em>{selectedHw.title}</em> ({selectedHw.subject_name}) due <strong>{dueDate}</strong> to {selectedDivs.length} division(s) and {selectedStudents.length} selected student(s).
            {publishAt ? ` Scheduled for publication on ${publishAt}.` : ' Publishing immediately.'}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Assignment Distribution History ({assignments.length})</h3>
        <table>
          <thead><tr><th>Homework</th><th>Target</th><th>Deadline</th><th>Notified</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {assignments.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.homework_title}</strong><div className="muted" style={{ fontSize: 11 }}>{a.subject_name}</div></td>
                <td>{a.class_label || a.student_name || '—'}</td>
                <td>{a.due_date}</td>
                <td>{a.notified_count} parent(s)</td>
                <td><span className={`badge ${a.status === 'Assigned' ? 'badge-green' : a.status === 'Scheduled' ? 'badge-blue' : 'badge-red'}`}>{a.status}</span></td>
                <td>
                  {a.status !== 'Cancelled' && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => cancelAssignment(a.id)}><XCircle size={12} /> Cancel</button>
                  )}
                </td>
              </tr>
            ))}
            {assignments.length === 0 && <tr><td colSpan={6} className="muted">No distributions recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
