import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const EMPTY = {
  title: '', item_type: 'GK Question', standard: '5', language: 'English',
  body: '', source: 'School Desk', news_date: new Date().toISOString().slice(0, 10),
  opt1: '', opt2: '', opt3: '', correct_index: '0',
}

export default function ManageLearning({ user, prefill }) {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    standard: prefill?.standard || EMPTY.standard,
    item_type: prefill?.item_type || EMPTY.item_type,
  }))
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (prefill?.standard || prefill?.item_type) {
      setForm((f) => ({
        ...f,
        standard: prefill.standard || f.standard,
        item_type: prefill.item_type || f.item_type,
      }))
    }
  }, [prefill?.standard, prefill?.item_type])

  async function load() {
    const d = await api('/api/learning/manage')
    setItems(d.items || [])
  }
  useEffect(() => { load() }, [])

  async function create(e) {
    e.preventDefault()
    const payload = {
      ...form,
      standard: Number(form.standard),
      options: [form.opt1, form.opt2, form.opt3],
      correct_index: Number(form.correct_index),
    }
    const res = await api('/api/learning/manage', { method: 'POST', body: JSON.stringify(payload) })
    setMsg(res.is_approved ? 'Created & published.' : 'Submitted as draft (awaiting Admin approval).')
    setForm(EMPTY)
    load()
  }

  async function approve(id) {
    await api(`/api/learning/manage/${id}/approve`, { method: 'PATCH' })
    load()
  }

  async function del(id) {
    await api(`/api/learning/manage/${id}`, { method: 'DELETE' })
    load()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quiz &amp; Content Management</h1>
          {prefill?.label && <div className="muted">Pre-selected from timetable: <strong>{prefill.label}</strong></div>}
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Create News or GK Question</h3>
        {user.role === 'Teacher' && (
          <div className="alert" style={{ background: '#F0DCD9', color: '#702C32' }}>
            Note: Teacher submissions require <strong>Admin approval</strong> before appearing to parents/students.
          </div>
        )}
        <form onSubmit={create}>
          <div className="form-row">
            <input placeholder="Title / Question" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <select value={form.item_type} onChange={(e) => setForm({ ...form, item_type: e.target.value })}>
              <option>GK Question</option><option>News</option>
            </select>
            <select value={form.standard} onChange={(e) => setForm({ ...form, standard: e.target.value })}>
              {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>Std {n}</option>)}
            </select>
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              <option>English</option><option>Marathi</option><option>Hindi</option>
            </select>
          </div>
          {form.item_type === 'News' ? (
            <div className="form-row">
              <textarea placeholder="News text" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required />
              <input placeholder="Source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} required />
              <input type="date" value={form.news_date} onChange={(e) => setForm({ ...form, news_date: e.target.value })} required />
            </div>
          ) : (
            <div className="form-row">
              <input placeholder="Option 1" value={form.opt1} onChange={(e) => setForm({ ...form, opt1: e.target.value })} required />
              <input placeholder="Option 2" value={form.opt2} onChange={(e) => setForm({ ...form, opt2: e.target.value })} required />
              <input placeholder="Option 3" value={form.opt3} onChange={(e) => setForm({ ...form, opt3: e.target.value })} required />
              <select value={form.correct_index} onChange={(e) => setForm({ ...form, correct_index: e.target.value })}>
                <option value="0">Correct: Option 1</option>
                <option value="1">Correct: Option 2</option>
                <option value="2">Correct: Option 3</option>
              </select>
            </div>
          )}
          <button className="btn btn-primary">{user.role === 'Admin' ? 'Create & Publish' : 'Submit for Approval'}</button>
        </form>
      </div>

      <div className="card">
        <table>
          <thead><tr><th>Title</th><th>Type</th><th>Std</th><th>Lang</th><th>Author</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td><strong>{it.title}</strong></td>
                <td>{it.item_type}</td>
                <td>{it.std_number}</td>
                <td>{it.language_name}</td>
                <td>{it.author_name}</td>
                <td><span className={`badge ${it.is_approved ? 'badge-green' : 'badge-yellow'}`}>{it.is_approved ? 'Approved' : 'Pending'}</span></td>
                <td>
                  {user.role === 'Admin' && (
                    <div className="row-gap">
                      {!it.is_approved && <button className="btn btn-primary btn-sm" onClick={() => approve(it.id)}>Approve</button>}
                      <button className="btn btn-danger btn-sm" onClick={() => del(it.id)}>Delete</button>
                    </div>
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
