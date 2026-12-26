import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Grades({ user }) {
  const [rows, setRows] = useState([])
  const [students, setStudents] = useState([])
  const [form, setForm] = useState({ student_id: '', subject: '', exam_name: 'Unit Test 2', score: '', max_score: '50' })
  const [msg, setMsg] = useState('')
  const canEdit = user.role === 'Admin' || user.role === 'Teacher'

  async function load() {
    const d = await api('/api/erp/grades')
    setRows(d.grades || [])
    if (canEdit) {
      const s = await api('/api/erp/students')
      setStudents(s.students || [])
      if (!form.student_id && s.students?.[0]) {
        setForm((f) => ({ ...f, student_id: String(s.students[0].id) }))
      }
    }
  }

  useEffect(() => { load() }, [])

  async function addGrade(e) {
    e.preventDefault()
    setMsg('')
    await api('/api/erp/grades', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        student_id: Number(form.student_id),
        score: Number(form.score),
        max_score: Number(form.max_score),
      }),
    })
    setForm((f) => ({ ...f, subject: '', score: '' }))
    setMsg('Grade recorded.')
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>Grades &amp; Results</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      {canEdit && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Record Grade</h3>
          <form onSubmit={addGrade} className="form-row">
            <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <input placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
            <input placeholder="Exam" value={form.exam_name} onChange={(e) => setForm({ ...form, exam_name: e.target.value })} required />
            <input type="number" placeholder="Score" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} required />
            <input type="number" placeholder="Max" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} required />
            <button className="btn btn-primary">Add</button>
          </form>
        </div>
      )}

      <div className="card">
        <table>
          <thead>
            <tr>
              {canEdit && <th>Student</th>}
              <th>Subject</th><th>Exam</th><th>Score</th><th>Grade</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {canEdit && <td>{r.student_name}</td>}
                <td><strong>{r.subject}</strong></td>
                <td>{r.exam_name}</td>
                <td>{r.score} / {r.max_score}</td>
                <td><span className="badge badge-blue">{r.grade}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
