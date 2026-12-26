import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Admissions({ user }) {
  const isStaff = user.role === 'Admin' || user.role === 'Teacher'
  const [rows, setRows] = useState([])
  const [form, setForm] = useState({ applicant_name: '', email: '', target_standard: '1', guardian_name: '', notes: '' })
  const [msg, setMsg] = useState('')

  async function load() {
    if (!isStaff) return
    const d = await api('/api/erp/admissions')
    setRows(d.admissions || [])
  }
  useEffect(() => { load() }, [])

  async function submit(e) {
    e.preventDefault()
    await api('/api/erp/admissions', { method: 'POST', body: JSON.stringify(form) })
    setForm({ applicant_name: '', email: '', target_standard: '1', guardian_name: '', notes: '' })
    setMsg('Admission application submitted.')
    load()
  }

  async function updateStatus(id, status) {
    await api(`/api/erp/admissions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>Admissions</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Submit Application</h3>
        <form onSubmit={submit} className="form-row">
          <input placeholder="Applicant Name" value={form.applicant_name} onChange={(e) => setForm({ ...form, applicant_name: e.target.value })} required />
          <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <select value={form.target_standard} onChange={(e) => setForm({ ...form, target_standard: e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>Standard {n}</option>)}
          </select>
          <input placeholder="Guardian Name" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} required />
          <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <button className="btn btn-primary">Submit</button>
        </form>
      </div>

      {isStaff && (
        <div className="card">
          <h3>Applications</h3>
          <table>
            <thead>
              <tr><th>Applicant</th><th>Email</th><th>Std</th><th>Guardian</th><th>Status</th><th>Review</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.applicant_name}</strong></td>
                  <td>{r.email}</td>
                  <td>{r.target_standard}</td>
                  <td>{r.guardian_name}</td>
                  <td><span className="badge badge-blue">{r.status}</span></td>
                  <td>
                    {user.role === 'Admin' && (
                      <div className="row-gap">
                        <button className="btn btn-sm" onClick={() => updateStatus(r.id, 'Approved')}>Approve</button>
                        <button className="btn btn-danger btn-sm" onClick={() => updateStatus(r.id, 'Rejected')}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
