import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const badgeClass = (s) => (s === 'Present' ? 'badge-green' : s === 'Late' ? 'badge-yellow' : 'badge-red')

export default function Attendance({ user }) {
  const [rows, setRows] = useState([])
  const [students, setStudents] = useState([])
  const [form, setForm] = useState({ student_id: '', date: new Date().toISOString().slice(0, 10), status: 'Present' })
  const [msg, setMsg] = useState('')
  const canEdit = user.role === 'Admin' || user.role === 'Teacher'

  async function load() {
    const d = await api('/api/erp/attendance')
    setRows(d.attendance || [])
    if (canEdit) {
      const s = await api('/api/erp/students')
      setStudents(s.students || [])
      if (!form.student_id && s.students?.[0]) {
        setForm((f) => ({ ...f, student_id: String(s.students[0].id) }))
      }
    }
  }

  useEffect(() => { load() }, [])

  async function mark(e) {
    e.preventDefault()
    setMsg('')
    await api('/api/erp/attendance', {
      method: 'POST',
      body: JSON.stringify({ ...form, student_id: Number(form.student_id) }),
    })
    setMsg('Attendance saved.')
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>Attendance</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      {canEdit && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Mark Attendance</h3>
          <form onSubmit={mark} className="form-row">
            <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} (Std {s.standard})</option>)}
            </select>
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option>Present</option><option>Late</option><option>Absent</option>
            </select>
            <button className="btn btn-primary">Save</button>
          </form>
        </div>
      )}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              {canEdit && <th>Student</th>}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.date}</td>
                {canEdit && <td>{r.student_name}</td>}
                <td><span className={`badge ${badgeClass(r.status)}`}>{r.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
