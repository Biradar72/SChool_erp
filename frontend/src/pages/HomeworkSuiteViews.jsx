import React, { useEffect, useState } from 'react'
import { Bell, Copy, Download, Printer, RefreshCw, Send, Sparkles, XCircle } from 'lucide-react'
import { api } from '../api.js'

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function MyHomeworkSuiteView() {
  const [rows, setRows] = useState([])
  const [statusFilter, setStatusFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('')
  const [search, setSearch] = useState('')
  const [detailItem, setDetailItem] = useState(null)
  const [editItem, setEditItem] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/teacher-portal/homework').then((d) => setRows(d.homework || [])).catch(() => {})
  }
  useEffect(load, [])

  async function doAction(url, method, okMsg) {
    setMsg(''); setErr('')
    try {
      const r = await api(url, { method })
      setMsg(typeof okMsg === 'function' ? okMsg(r) : okMsg)
      load()
    } catch (e) { setErr(e.message) }
  }

  async function saveEdit(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api(`/api/teacher-portal/homework/${editItem.id}`, {
        method: 'PUT',
        body: JSON.stringify(editItem),
      })
      setMsg('Homework updated successfully.')
      setEditItem(null)
      load()
    } catch (e2) { setErr(e2.message) }
  }

  const today = new Date().toISOString().slice(0, 10)
  const filtered = rows.filter((h) => {
    const st = h.status || 'Published'
    const isScheduled = st === 'Scheduled' || (st === 'Published' && h.assigned_date && h.assigned_date > today)
    const isOverdue = st === 'Published' && h.due_date < today
    const isCompleted = st === 'Published' && (h.enrolled_count > 0 && h.evaluated_count >= h.enrolled_count)
    const isActive = st === 'Published' && !isOverdue && !isScheduled && !isCompleted

    if (statusFilter === 'Draft' && st !== 'Draft') return false
    if (statusFilter === 'Published' && st !== 'Published') return false
    if (statusFilter === 'Scheduled' && !isScheduled) return false
    if (statusFilter === 'Active' && !isActive) return false
    if (statusFilter === 'Completed' && !isCompleted) return false
    if (statusFilter === 'Overdue' && !isOverdue) return false
    if (statusFilter === 'Cancelled' && st !== 'Cancelled') return false
    if (dateFilter && h.due_date !== dateFilter && h.assigned_date !== dateFilter) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      return `${h.title} ${h.class_label} ${h.subject_name} ${h.chapter_title || ''}`.toLowerCase().includes(q)
    }
    return true
  })

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>My Homework &amp; Assignment Manager</h1>
          <div className="muted">All, Draft, Published, Scheduled, Active, Completed, Overdue &amp; Cancelled — edit, duplicate, inspect stats &amp; download worksheets.</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {editItem && (
        <div className="card" style={{ border: '2px solid #702C32' }}>
          <h3 style={{ marginTop: 0 }}>Edit Homework — {editItem.title}</h3>
          <form onSubmit={saveEdit} style={{ display: 'grid', gap: 10 }}>
            <div className="form-row">
              <input value={editItem.title} onChange={(e) => setEditItem({ ...editItem, title: e.target.value })} required placeholder="Title" />
              <input type="date" value={editItem.due_date} onChange={(e) => setEditItem({ ...editItem, due_date: e.target.value })} required />
              <input type="number" value={editItem.max_marks || 0} onChange={(e) => setEditItem({ ...editItem, max_marks: e.target.value })} placeholder="Max Marks" />
              <select value={editItem.difficulty || 'Medium'} onChange={(e) => setEditItem({ ...editItem, difficulty: e.target.value })}>
                <option>Easy</option><option>Medium</option><option>Hard</option>
              </select>
              <select value={editItem.status || 'Published'} onChange={(e) => setEditItem({ ...editItem, status: e.target.value })}>
                <option>Draft</option><option>Published</option><option>Scheduled</option><option>Cancelled</option>
              </select>
            </div>
            <textarea rows={3} value={editItem.instructions || ''} onChange={(e) => setEditItem({ ...editItem, instructions: e.target.value })} placeholder="Instructions" style={{ width: '100%' }} />
            <div className="row-gap">
              <button className="btn btn-primary btn-sm">Save Changes</button>
              <button type="button" className="btn btn-sm" onClick={() => setEditItem(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {detailItem && (
        <div className="card" style={{ borderLeft: '4px solid #1d4ed8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Assignment Details: {detailItem.title}</h3>
            <button type="button" className="btn btn-sm" onClick={() => setDetailItem(null)}>Close</button>
          </div>
          <div style={{ fontSize: 13, display: 'grid', gap: 6 }}>
            <div><strong>Class:</strong> {detailItem.class_label} · <strong>Subject:</strong> {detailItem.subject_name} · <strong>Chapter:</strong> {detailItem.chapter_title || '—'}</div>
            <div><strong>Type:</strong> {detailItem.homework_type} · <strong>Difficulty:</strong> {detailItem.difficulty} · <strong>Marks:</strong> {detailItem.max_marks || 0}</div>
            <div><strong>Assigned:</strong> {detailItem.assigned_date || '—'} · <strong>Due:</strong> {detailItem.due_date}</div>
            <div><strong>Instructions:</strong> {detailItem.instructions || '—'}</div>
            <div><strong>Submissions:</strong> {detailItem.submitted_count || 0}/{detailItem.enrolled_count || 0} submitted · {detailItem.evaluated_count || 0} evaluated</div>
            {detailItem.questions?.length > 0 && (
              <div>
                <strong>Inline Questions ({detailItem.questions.length}):</strong>
                <ol style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                  {detailItem.questions.map((q) => <li key={q.id}>{q.question_text} ({q.marks} marks)</li>)}
                </ol>
              </div>
            )}
            {detailItem.file_id && (
              <div>
                <a className="btn btn-sm" href={`/api/files/${detailItem.file_id}`} target="_blank" rel="noreferrer">
                  <Download size={12} /> Download Worksheet ({detailItem.file_name || 'file'})
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
          <input placeholder="Search title, class, subject, chapter…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} title="Filter by assigned or due date" />
          {dateFilter && <button type="button" className="btn btn-sm" onClick={() => setDateFilter('')}>Clear Date</button>}
        </div>
        <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
          {['All', 'Draft', 'Published', 'Scheduled', 'Active', 'Completed', 'Overdue', 'Cancelled'].map((s) => (
            <button key={s} type="button" className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : ''}`} onClick={() => setStatusFilter(s)}>{s}</button>
          ))}
        </div>
        <table>
          <thead><tr><th>Title / Chapter</th><th>Class / Subject</th><th>Deadline</th><th>Submissions</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {filtered.map((h) => {
              const pct = h.enrolled_count > 0 ? Math.round(((h.submitted_count || 0) / h.enrolled_count) * 100) : 0
              return (
                <tr key={h.id}>
                  <td><strong>{h.title}</strong><div className="muted" style={{ fontSize: 11 }}>{h.chapter_title || h.homework_type || 'Written work'}</div></td>
                  <td>{h.class_label} · {h.subject_name}</td>
                  <td>{h.due_date}</td>
                  <td style={{ fontSize: 12 }}><strong>{h.submitted_count || 0}/{h.enrolled_count || 0}</strong> ({pct}%)<div className="muted" style={{ fontSize: 10 }}>{h.evaluated_count || 0} evaluated</div></td>
                  <td><span className={`badge ${h.status === 'Published' ? 'badge-green' : h.status === 'Cancelled' ? 'badge-red' : 'badge-gold'}`}>{h.status || 'Published'}</span></td>
                  <td className="row-gap" style={{ flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm" onClick={() => setDetailItem(h)}>Details</button>
                    <button type="button" className="btn btn-sm" onClick={() => setEditItem({ ...h })}>Edit</button>
                    {h.file_id && (
                      <a className="btn btn-sm" href={`/api/files/${h.file_id}`} target="_blank" rel="noreferrer"><Download size={12} /></a>
                    )}
                    {h.status === 'Draft' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => doAction(`/api/teacher-portal/homework/${h.id}/publish`, 'PATCH', 'Homework published!')}>Publish</button>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => doAction(`/api/teacher-portal/homework/${h.id}/duplicate`, 'POST', 'Duplicated as Draft.')}><Copy size={12} /></button>
                    {h.status === 'Published' && (
                      <>
                        <button type="button" className="btn btn-sm" onClick={() => doAction(`/api/teacher-portal/homework/${h.id}/notify`, 'POST', (r) => `Notified ${r.notified} parent(s).`)}><Bell size={12} /></button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => doAction(`/api/teacher-portal/homework/${h.id}/cancel`, 'PATCH', 'Homework cancelled.')}><XCircle size={12} /></button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && <tr><td colSpan={6} className="muted">No homework matches this filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PendingAndFeedbackView({ mode = 'pending' }) {
  const [items, setItems] = useState([])
  const [statusFilter, setStatusFilter] = useState('All')
  const [classFilter, setClassFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [positiveComment, setPositiveComment] = useState('')
  const [improveArea, setImproveArea] = useState('')
  const [practiceQs, setPracticeQs] = useState('')
  const [extensionDate, setExtensionDate] = useState('')
  const [nonSubReason, setNonSubReason] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/teacher-portal/homework/pending').then((d) => setItems(d.items || [])).catch(() => {})
  }
  useEffect(load, [])

  function suggestEncouraging(item) {
    setPositiveComment(`Good work on "${item.title}"! You showed steady effort in ${item.subject_name}.`)
    setImproveArea('Practise the key steps carefully on the remaining questions.')
    setPracticeQs('Try 2 short practice questions from the chapter summary before the next class.')
  }

  async function saveFeedback(e) {
    e.preventDefault(); setMsg(''); setErr('')
    const combined = [
      positiveComment && `Strengths: ${positiveComment}`,
      improveArea && `To improve: ${improveArea}`,
      practiceQs && `Practice: ${practiceQs}`,
      extensionDate && `Authorised extension until: ${extensionDate}`,
      nonSubReason && `Reason noted: ${nonSubReason}`,
    ].filter(Boolean).join(' | ')
    if (!combined) {
      setErr('Please enter feedback or use AI Encouraging Suggestion.')
      return
    }
    try {
      await api('/api/teacher-portal/homework/feedback', {
        method: 'POST',
        body: JSON.stringify({ homework_id: selected.homework_id, student_id: selected.student_id, feedback: combined }),
      })
      setMsg(`Feedback saved & shared with ${selected.student_name}'s parent!`)
      setSelected(null)
      setPositiveComment(''); setImproveArea(''); setPracticeQs(''); setExtensionDate(''); setNonSubReason('')
      load()
    } catch (e2) { setErr(e2.message) }
  }

  async function sendReminder(item) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/teacher-portal/homework/${item.homework_id}/notify`, { method: 'POST' })
      setMsg(`Reminder sent to ${r.notified} parent(s) for "${item.title}".`)
    } catch (e2) { setErr(e2.message) }
  }

  const classOptions = [...new Set(items.map((it) => it.class_label))]
  const filtered = items.filter((it) => {
    if (statusFilter !== 'All' && !it.status.toLowerCase().includes(statusFilter.toLowerCase())) return false
    if (classFilter && it.class_label !== classFilter) return false
    return true
  })

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>{mode === 'feedback' ? 'Homework Feedback' : 'Pending Submissions'}</h1>
          <div className="muted">Track not-submitted, late &amp; awaiting-evaluation work — grant extensions, record reasons, send reminders &amp; share AI-assisted feedback.</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {selected && (
        <div className="card" style={{ border: '2px solid #702C32' }}>
          <h3 style={{ marginTop: 0 }}>Feedback &amp; Extension for {selected.student_name} — {selected.title}</h3>
          <form onSubmit={saveFeedback} style={{ display: 'grid', gap: 10 }}>
            <input placeholder="Positive comment (what the student did well)" value={positiveComment} onChange={(e) => setPositiveComment(e.target.value)} />
            <input placeholder="Areas needing improvement" value={improveArea} onChange={(e) => setImproveArea(e.target.value)} />
            <input placeholder="Suggested practice questions" value={practiceQs} onChange={(e) => setPracticeQs(e.target.value)} />
            <div className="form-row">
              <label style={{ display: 'grid', gap: 3 }}>
                <span className="muted" style={{ fontSize: 11 }}>Authorised Extension Date (optional)</span>
                <input type="date" value={extensionDate} onChange={(e) => setExtensionDate(e.target.value)} />
              </label>
              <label style={{ flex: 2, display: 'grid', gap: 3 }}>
                <span className="muted" style={{ fontSize: 11 }}>Reason for Non-Submission (optional)</span>
                <input placeholder="e.g. Medical leave, family event" value={nonSubReason} onChange={(e) => setNonSubReason(e.target.value)} />
              </label>
            </div>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => suggestEncouraging(selected)}><Sparkles size={13} /> AI Encouraging Suggestion</button>
              <button className="btn btn-primary btn-sm"><Send size={13} /> Approve &amp; Notify Parent</button>
              <button type="button" className="btn btn-sm" onClick={() => setSelected(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">All Classes</option>
            {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {['All', 'Not Submitted', 'Late', 'Awaiting'].map((s) => (
            <button key={s} type="button" className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : ''}`} onClick={() => setStatusFilter(s)}>{s}</button>
          ))}
        </div>
        <table>
          <thead><tr><th>Student</th><th>Homework</th><th>Due Date</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {filtered.map((it, i) => (
              <tr key={i}>
                <td><strong>{it.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{it.class_label}</div></td>
                <td>{it.title}<div className="muted" style={{ fontSize: 11 }}>{it.subject_name}</div></td>
                <td>{it.due_date}</td>
                <td><span className={`badge ${it.status.includes('Late') ? 'badge-red' : 'badge-gold'}`}>{it.status}</span></td>
                <td className="row-gap">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSelected(it); setPositiveComment(it.teacher_feedback || '') }}>Give Feedback</button>
                  <button type="button" className="btn btn-sm" onClick={() => sendReminder(it)}><Bell size={12} /> Remind</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={5} className="muted">All homework submissions match completed criteria!</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function HomeworkReportsView() {
  const [data, setData] = useState({ kpis: {}, by_class: [], by_subject: [] })
  useEffect(() => {
    api('/api/teacher-portal/homework/reports').then(setData).catch(() => {})
  }, [])
  const k = data.kpis || {}
  const subRate = k.published > 0 ? Math.min(100, Math.round(((k.submitted || 0) / Math.max(1, k.published)) * 100)) : 0
  const pendRate = Math.max(0, 100 - subRate)

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Homework Reports</h1>
          <div className="muted">{data.school_name} · Academic Year: {data.academic_year} · Generated: {data.generated_at}</div>
        </div>
        <div className="row-gap">
          <button type="button" className="btn btn-sm" onClick={() => downloadCsv('homework_report', ['Class', 'Homework Count', 'Submissions'], (data.by_class || []).map((c) => [c.class_label, c.homework_count, c.submissions]))}>
            <Download size={14} /> Export Excel (CSV)
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Export PDF / Print
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <Kpi label="Total Assigned" value={k.total_assigned || 0} />
        <Kpi label="Submission Rate" value={`${subRate}%`} color="#1b5e20" />
        <Kpi label="Submitted" value={k.submitted || 0} color="#1d4ed8" />
        <Kpi label="Evaluated" value={k.evaluated || 0} color="#1b5e20" />
        <Kpi label="Drafts" value={k.drafts || 0} color="#8a6d00" />
        <Kpi label="Cancelled" value={k.cancelled || 0} color="#b71c1c" />
      </div>

      {/* Visual Submission Breakdown */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
          <strong>Submission Breakdown</strong>
          <span><strong style={{ color: '#1b5e20' }}>Submitted {subRate}%</strong> · <strong style={{ color: '#b71c1c' }}>Pending {pendRate}%</strong></span>
        </div>
        <div style={{ height: 12, borderRadius: 99, background: '#fde2e4', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${subRate}%`, background: '#1b5e20', borderRadius: 99 }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Class-wise Homework Report</h3>
          <table><thead><tr><th>Class</th><th>Homework</th><th>Submissions</th></tr></thead>
            <tbody>{(data.by_class || []).map((c) => <tr key={c.class_label}><td><strong>{c.class_label}</strong></td><td>{c.homework_count}</td><td>{c.submissions}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Subject-wise Homework Report</h3>
          <table><thead><tr><th>Subject</th><th>Homework</th></tr></thead>
            <tbody>{(data.by_subject || []).map((s) => <tr key={s.subject_name}><td><strong>{s.subject_name}</strong></td><td>{s.homework_count}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Kpi({ label, value, color = '#60402F' }) {
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
      <div className="muted" style={{ fontSize: 11.5 }}>{label}</div>
    </div>
  )
}
