import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const badgeClass = (s) => (s === 'Paid' ? 'badge-green' : s === 'Pending' ? 'badge-yellow' : 'badge-red')

export default function Fees({ user }) {
  const [rows, setRows] = useState([])
  const [msg, setMsg] = useState('')

  async function load() {
    const d = await api('/api/erp/fees')
    setRows(d.fees || [])
  }
  useEffect(() => { load() }, [])

  async function pay(id) {
    await api(`/api/erp/fees/${id}/pay`, { method: 'POST' })
    setMsg('Invoice marked as Paid (demo payment).')
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>Fees &amp; Invoices</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      <div className="card">
        <table>
          <thead>
            <tr>
              {user.role === 'Admin' && <th>Student</th>}
              <th>Invoice</th><th>Amount</th><th>Due Date</th><th>Status</th><th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {user.role === 'Admin' && <td>{r.student_name}</td>}
                <td><strong>{r.title}</strong></td>
                <td>₹{Number(r.amount).toLocaleString('en-IN')}</td>
                <td>{r.due_date}</td>
                <td><span className={`badge ${badgeClass(r.status)}`}>{r.status}</span></td>
                <td>
                  {r.status !== 'Paid' && user.role !== 'Teacher' ? (
                    <button className="btn btn-primary btn-sm" onClick={() => pay(r.id)}>Mark Paid</button>
                  ) : (
                    <span className="muted">{r.paid_at || '—'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
