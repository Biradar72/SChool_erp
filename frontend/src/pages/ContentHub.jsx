import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const statusBadge = (s) =>
  s === 'Published' || s === 'Approved' ? 'badge-green' :
  s === 'Awaiting approval' ? 'badge-yellow' :
  s === 'Rejected' ? 'badge-red' : 'badge-blue'

export default function ContentHub({ user }) {
  const [data, setData] = useState({ content_types: [], items: [] })
  const [form, setForm] = useState({ content_type: 'Educational stories', title: '', summary: '', source: 'School Curriculum', original_language: 'English', translation_status: 'Not Started', submit_now: true })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/plus/content-hub').then(setData).catch(() => {})
  }
  useEffect(load, [])

  async function create(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      const r = await api('/api/plus/content-hub', { method: 'POST', body: JSON.stringify(form) })
      setMsg(`Created with status: ${r.status}`)
      setForm((f) => ({ ...f, title: '', summary: '' }))
      load()
    } catch (error) { setErr(error.message) }
  }

  async function move(id, status) {
    setMsg(''); setErr('')
    try {
      await api(`/api/plus/content-hub/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMsg(`Status updated to ${status}.`)
      load()
    } catch (error) { setErr(error.message) }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🗂️ Central Content Approval Dashboard</h1>
          <div className="muted">Workflow: Draft → Awaiting approval → Approved → Published (with full revision history)</div>
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Submit Content Item</h3>
        <form onSubmit={create}>
          <div className="form-row">
            <select value={form.content_type} onChange={(e) => setForm({ ...form, content_type: e.target.value })}>
              {data.content_types.map((t) => <option key={t}>{t}</option>)}
            </select>
            <input placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <input placeholder="Source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} required />
            <select value={form.original_language} onChange={(e) => setForm({ ...form, original_language: e.target.value })}>
              <option>English</option><option>Marathi</option><option>Hindi</option>
            </select>
            <select value={form.translation_status} onChange={(e) => setForm({ ...form, translation_status: e.target.value })}>
              <option>Not Started</option><option>In Progress</option><option>Completed</option>
            </select>
          </div>
          <textarea rows="2" placeholder="Summary / content overview" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required style={{ marginBottom: 8 }} />
          <button className="btn btn-primary btn-sm">Submit for Approval</button>
        </form>
      </div>

      {data.items.map((it) => (
        <div key={it.id} className="card" style={{ marginBottom: 12 }}>
          <div className="row-gap" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{it.title}</strong> <span className="badge badge-blue">{it.content_type}</span>
            </div>
            <span className={`badge ${statusBadge(it.status)}`}>{it.status}</span>
          </div>
          <p style={{ margin: '6px 0' }}>{it.summary}</p>
          <div className="muted">
            Creator: {it.creator_name} · Source: {it.source} · Lang: {it.original_language} · Translation: {it.translation_status}
            {it.reviewer_name ? ` · Reviewer: ${it.reviewer_name}` : ''}
            {it.approved_at ? ` · Approved: ${it.approved_at}` : ''}
            {it.published_at ? ` · Published: ${it.published_at}` : ''}
          </div>
          {user.role === 'Admin' && (
            <div className="row-gap" style={{ marginTop: 8 }}>
              {it.status === 'Awaiting approval' && <button className="btn btn-primary btn-sm" onClick={() => move(it.id, 'Approved')}>Approve</button>}
              {it.status === 'Approved' && <button className="btn btn-primary btn-sm" onClick={() => move(it.id, 'Published')}>Publish</button>}
              {it.status === 'Awaiting approval' && <button className="btn btn-danger btn-sm" onClick={() => move(it.id, 'Rejected')}>Reject</button>}
              {it.status === 'Published' && <button className="btn btn-sm" onClick={() => move(it.id, 'Archived')}>Archive</button>}
            </div>
          )}
          {it.revisions?.length > 0 && (
            <div className="muted" style={{ marginTop: 8, fontSize: '0.8rem' }}>
              Revisions: {it.revisions.map((r) => `v${r.version_no} (${r.status_change} by ${r.actor_name})`).join(' · ')}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
