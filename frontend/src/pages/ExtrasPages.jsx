import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export function TransportPage({ user }) {
  const [data, setData] = useState({ routes: [], vehicles: [], assignments: [] })
  const [form, setForm] = useState({ route_name: '', stops: '', monthly_fee: '900' })
  const load = () => api('/api/extras/transport').then(setData).catch(() => {})
  useEffect(load, [])

  async function addRoute(e) {
    e.preventDefault()
    await api('/api/extras/transport/routes', { method: 'POST', body: JSON.stringify(form) })
    setForm({ route_name: '', stops: '', monthly_fee: '900' })
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>🚌 Transport (Routes &amp; Vehicles)</h1></div>
      {user.role === 'Admin' && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Add Transport Route</h3>
          <form onSubmit={addRoute} className="form-row">
            <input placeholder="Route Name" value={form.route_name} onChange={(e) => setForm({ ...form, route_name: e.target.value })} required />
            <input placeholder="Stops (e.g. A → B → School)" value={form.stops} onChange={(e) => setForm({ ...form, stops: e.target.value })} required />
            <input type="number" placeholder="Monthly Fee" value={form.monthly_fee} onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })} />
            <button className="btn btn-primary">Add Route</button>
          </form>
        </div>
      )}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Routes &amp; Vehicles</h3>
        <table>
          <thead><tr><th>Route</th><th>Stops</th><th>Vehicle</th><th>Driver</th><th>Fee / mo</th></tr></thead>
          <tbody>
            {data.routes.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.route_name}</strong></td><td>{r.stops}</td>
                <td>{r.vehicle_no || '—'}</td><td>{r.driver_name ? `${r.driver_name} (${r.driver_phone})` : '—'}</td>
                <td>₹{r.monthly_fee}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Student Assignments</h3>
        <table>
          <thead><tr><th>Student</th><th>Route</th><th>Vehicle</th><th>Pickup Stop</th></tr></thead>
          <tbody>
            {data.assignments.map((a) => (
              <tr key={a.student_id}><td>{a.student_name}</td><td>{a.route_name}</td><td>{a.vehicle_no || '—'}</td><td>{a.pickup_stop}</td></tr>
            ))}
            {!data.assignments.length && <tr><td colSpan="4" className="muted">No transport assignments.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function LibraryPage({ user }) {
  const [data, setData] = useState({ books: [], issues: [] })
  const [form, setForm] = useState({ isbn: '', title: '', author: '', category: 'Textbook', total_copies: '5' })
  const canEdit = user.role === 'Admin' || user.role === 'Teacher'
  const load = () => api('/api/extras/library').then(setData).catch(() => {})
  useEffect(load, [])

  async function addBook(e) {
    e.preventDefault()
    await api('/api/extras/library/books', { method: 'POST', body: JSON.stringify(form) })
    setForm({ isbn: '', title: '', author: '', category: 'Textbook', total_copies: '5' })
    load()
  }

  async function returnBook(id) {
    await api(`/api/extras/library/issues/${id}/return`, { method: 'PATCH' })
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>📖 Library (Books &amp; Issue Records)</h1></div>
      {canEdit && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Add Book</h3>
          <form onSubmit={addBook} className="form-row">
            <input placeholder="ISBN" value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
            <input placeholder="Book Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <input placeholder="Author" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} required />
            <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <input type="number" min="1" value={form.total_copies} onChange={(e) => setForm({ ...form, total_copies: e.target.value })} />
            <button className="btn btn-primary">Add Book</button>
          </form>
        </div>
      )}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Catalog</h3>
        <table>
          <thead><tr><th>Title</th><th>Author</th><th>Category</th><th>Available / Total</th></tr></thead>
          <tbody>
            {data.books.map((b) => (
              <tr key={b.id}><td><strong>{b.title}</strong></td><td>{b.author}</td><td>{b.category}</td><td>{b.available_copies} / {b.total_copies}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Issue Records</h3>
        <table>
          <thead><tr><th>Book</th><th>Student</th><th>Issued</th><th>Due</th><th>Status</th>{canEdit && <th>Action</th>}</tr></thead>
          <tbody>
            {data.issues.map((i) => (
              <tr key={i.id}>
                <td>{i.book_title}</td><td>{i.student_name}</td><td>{i.issued_at}</td><td>{i.due_date}</td>
                <td><span className={`badge ${i.status === 'Returned' ? 'badge-green' : 'badge-yellow'}`}>{i.status}</span></td>
                {canEdit && <td>{i.status === 'Issued' && <button className="btn btn-sm" onClick={() => returnBook(i.id)}>Mark Returned</button>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ReportsPage() {
  const [data, setData] = useState(null)
  useEffect(() => { api('/api/extras/reports').then(setData).catch(() => {}) }, [])
  if (!data) return <div className="card muted">Loading analytics…</div>
  const s = data.summary
  return (
    <div>
      <div className="page-header"><h1>📊 Reports &amp; Analytics</h1></div>
      <div className="grid-4" style={{ marginBottom: 16 }}>
        <div className="card"><div className="muted">Active Students</div><div className="stat-value">{s.active_students} / {s.total_students}</div></div>
        <div className="card"><div className="muted">Attendance Rate</div><div className="stat-value">{s.attendance_rate_pct}%</div></div>
        <div className="card"><div className="muted">Fee Collection</div><div className="stat-value">{s.fee_collection_pct}%</div></div>
        <div className="card"><div className="muted">Avg Exam Score</div><div className="stat-value">{s.avg_exam_pct}%</div></div>
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>Operational Snapshot</h3>
          <ul>
            <li><strong>Fees collected:</strong> ₹{Number(s.fee_collected).toLocaleString('en-IN')} / ₹{Number(s.fee_total).toLocaleString('en-IN')}</li>
            <li><strong>Books currently issued:</strong> {s.books_currently_issued}</li>
            <li><strong>Students using transport:</strong> {s.students_using_transport}</li>
          </ul>
        </div>
        <div className="card">
          <h3>Maharashtra State Board Subjects</h3>
          <div className="row-gap">
            {data.subjects.map((sub) => <span key={sub.code} className="badge badge-blue">{sub.name}</span>)}
          </div>
        </div>
      </div>
    </div>
  )
}
