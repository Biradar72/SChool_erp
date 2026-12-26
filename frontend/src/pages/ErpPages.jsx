import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const badgeStatus = (s) =>
  s === 'Present' || s === 'Paid' ? 'badge-green' :
  s === 'Late' || s === 'Pending' || s === 'Half-day' ? 'badge-yellow' :
  s === 'Approved Leave' ? 'badge-blue' : 'badge-red'

export function StudentsPage({ user }) {
  const [students, setStudents] = useState([])
  const [certs, setCerts] = useState([])
  const [csv, setCsv] = useState('reg_no,full_name,dob,std,div\nSSA-2026-101,Meera Joshi,2016-05-14,5,A')
  const [msg, setMsg] = useState('')
  const load = () => {
    api('/api/erp/students').then((d) => setStudents(d.students || [])).catch(() => {})
    api('/api/erp/certificates').then((d) => setCerts(d.certificates || [])).catch(() => {})
  }
  useEffect(load, [])

  async function issue(studentId, certType) {
    const r = await api('/api/erp/certificates', { method: 'POST', body: JSON.stringify({ student_id: studentId, cert_type: certType }) })
    setMsg(`Issued ${certType}: ${r.cert_no}`)
    load()
  }

  async function promote(studentId) {
    const r = await api(`/api/extras/students/${studentId}/promote`, { method: 'POST' })
    setMsg(`Promoted to ${r.new_standard}-${r.division}`)
    load()
  }

  async function transferCert(studentId) {
    const r = await api(`/api/extras/students/${studentId}/transfer-certificate`, { method: 'POST' })
    setMsg(`Transfer Certificate issued: ${r.cert_no} (${r.student})`)
    load()
  }

  async function importCsv() {
    const r = await api('/api/erp/students/import-csv', { method: 'POST', body: JSON.stringify({ csv }) })
    setMsg(`Imported ${r.imported} student(s).${r.errors?.length ? ` Errors: ${r.errors.join('; ')}` : ''}`)
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>{user.role === 'Parent' ? 'My Children' : 'Students & Certificates'}</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <table>
          <thead><tr><th>Reg No</th><th>Name</th><th>Class</th><th>Medium</th><th>Language</th>{user.role === 'Admin' && <th>Certificates</th>}</tr></thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.reg_no}</td>
                <td><strong>{s.full_name}</strong></td>
                <td>{s.standard_label}-{s.division_name}</td>
                <td>{s.medium}</td>
                <td>{s.preferred_language}</td>
                {user.role === 'Admin' && (
                  <td className="row-gap">
                    <button className="btn btn-sm" onClick={() => promote(s.id)}>Promote</button>
                    <button className="btn btn-sm" onClick={() => issue(s.id, 'Bonafide')}>Bonafide</button>
                    <button className="btn btn-sm" onClick={() => issue(s.id, 'ID Card')}>ID Card</button>
                    <button className="btn btn-danger btn-sm" onClick={() => transferCert(s.id)}>TC</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {user.role === 'Admin' && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Bulk Student Import (CSV)</h3>
          <textarea rows="3" value={csv} onChange={(e) => setCsv(e.target.value)} />
          <button className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={importCsv}>Import CSV</button>
        </div>
      )}
      {certs.length > 0 && (
        <div className="card">
          <h3>Issued Certificates</h3>
          <table>
            <thead><tr><th>Cert No</th><th>Student</th><th>Type</th><th>Issued</th></tr></thead>
            <tbody>{certs.map((c) => <tr key={c.id}><td>{c.cert_no}</td><td>{c.student_name}</td><td>{c.cert_type}</td><td>{c.issued_at}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function TimetablePage({ user, activeChild }) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    const q = user.role === 'Parent' && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/timetable${q}`).then((d) => setRows(d.timetable || [])).catch(() => {})
  }, [user.role, activeChild?.id])
  return (
    <div>
      <div className="page-header"><h1>📅 Timetable</h1></div>
      <div className="card">
        <table>
          <thead><tr><th>Class</th><th>Day</th><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.standard_label}-{r.division_name}</td><td><strong>{r.day_of_week}</strong></td>
                <td>{r.start_time}–{r.end_time}</td><td>{r.subject_name}</td><td>{r.teacher_name}</td><td>{r.room_name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AttendancePage({ user, activeChild }) {
  const [rows, setRows] = useState([])
  const [students, setStudents] = useState([])
  const [parentLeaves, setParentLeaves] = useState([])
  const [parentWarnings, setParentWarnings] = useState([])
  const [leaveForm, setLeaveForm] = useState({
    student_id: activeChild?.id ? String(activeChild.id) : '',
    leave_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: '',
    attachment_file_id: null,
    attachment_name: '',
  })
  const [form, setForm] = useState({ student_id: '', date: new Date().toISOString().slice(0, 10), status: 'Present' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const canEdit = user.role === 'Admin' || user.role === 'Teacher'
  const isParent = user.role === 'Parent'

  function load() {
    const q = isParent && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/attendance${q}`).then((d) => setRows(d.attendance || [])).catch(() => {})
    if (canEdit) {
      api('/api/erp/students').then((d) => {
        setStudents(d.students || [])
        if (!form.student_id && d.students?.[0]) setForm((f) => ({ ...f, student_id: String(d.students[0].id) }))
      }).catch(() => {})
    }
    if (isParent) {
      api('/api/attendance-mgmt/parent-leaves').then((d) => setParentLeaves(d.leaves || [])).catch(() => {})
      api('/api/attendance-mgmt/parent-warnings').then((d) => setParentWarnings(d.warnings || [])).catch(() => {})
    }
  }
  useEffect(() => {
    if (isParent && activeChild?.id) setLeaveForm((f) => ({ ...f, student_id: String(activeChild.id) }))
    load()
  }, [user.role, activeChild?.id])

  async function save(e) {
    e.preventDefault()
    await api('/api/erp/attendance', { method: 'POST', body: JSON.stringify({ ...form, student_id: Number(form.student_id) }) })
    setMsg('Attendance recorded.')
    load()
  }

  async function onLeaveFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const b64 = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] || '')
      r.readAsDataURL(file)
    })
    const up = await api('/api/files/upload', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, mime_type: file.type, entity_type: 'leave', content_base64: b64 }),
    })
    setLeaveForm((f) => ({ ...f, attachment_file_id: up.file_id, attachment_name: up.original_name || file.name }))
    setMsg(`Document attached: ${up.original_name || file.name}`)
  }

  async function submitParentLeave(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/attendance-mgmt/parent-leaves', {
        method: 'POST',
        body: JSON.stringify({ ...leaveForm, student_id: Number(leaveForm.student_id) }),
      })
      setMsg('Leave request submitted for approval.')
      setLeaveForm((f) => ({ ...f, reason: '', attachment_file_id: null, attachment_name: '' }))
      load()
    } catch (e2) { setErr(e2.message) }
  }

  async function acknowledgeWarning(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/attendance-mgmt/warnings/${id}/acknowledge`, { method: 'POST' })
      setMsg('Thank you! You have acknowledged the attendance support notice.')
      load()
    } catch (e2) { setErr(e2.message) }
  }

  const colorMap = {
    Present: { bg: '#d8f3dc', fg: '#1b5e20' },
    Absent: { bg: '#fde2e4', fg: '#b71c1c' },
    Late: { bg: '#fff3b0', fg: '#8a6d00' },
    'Half-day': { bg: '#ffedd5', fg: '#c2410c' },
    'Approved Leave': { bg: '#dbeafe', fg: '#1d4ed8' },
  }

  return (
    <div>
      <div className="page-header"><h1>✅ Attendance</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {isParent && parentWarnings.length > 0 && (
        <div className="card" style={{ marginBottom: 16, border: '2px solid #702C32' }}>
          <h3 style={{ marginTop: 0 }}>Attendance Support Notices</h3>
          {parentWarnings.map((w) => (
            <div key={w.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <strong>{w.student_name} ({w.attendance_pct}%)</strong>
                <div className="muted" style={{ fontSize: 12.5 }}>{w.message}</div>
              </div>
              {w.acknowledged
                ? <span className="badge badge-green">Acknowledged ({w.acknowledged_at})</span>
                : <button type="button" className="btn btn-primary btn-sm" onClick={() => acknowledgeWarning(w.id)}>Acknowledge Notice</button>}
            </div>
          ))}
        </div>
      )}

      {isParent && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>Submit Leave Request</h3>
          <form onSubmit={submitParentLeave}>
            <div className="form-row">
              <select value={leaveForm.student_id} onChange={(e) => setLeaveForm({ ...leaveForm, student_id: e.target.value })} required>
                {(user.children || []).map((c) => <option key={c.id} value={c.id}>{c.full_name} (Std {c.std_number}-{c.division_name})</option>)}
              </select>
              <input type="date" value={leaveForm.leave_date} onChange={(e) => setLeaveForm({ ...leaveForm, leave_date: e.target.value })} required />
              <input type="date" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} required />
              <input placeholder="Reason for leave *" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} required />
            </div>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={onLeaveFile} />
              <button className="btn btn-primary btn-sm">Submit Leave Request</button>
            </div>
          </form>
          {parentLeaves.length > 0 && (
            <table style={{ marginTop: 12 }}>
              <thead><tr><th>Child</th><th>Dates</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {parentLeaves.map((l) => (
                  <tr key={l.id}>
                    <td>{l.student_name}</td>
                    <td>{l.leave_date}{l.end_date && l.end_date !== l.leave_date ? ` → ${l.end_date}` : ''}</td>
                    <td>{l.reason}{l.attachment_name ? ` (${l.attachment_name})` : ''}</td>
                    <td><span className={`badge ${l.status === 'Approved' ? 'badge-blue' : l.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{l.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {canEdit && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Record Attendance</h3>
          <form onSubmit={save} className="form-row">
            <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.standard_label}-{s.division_name})</option>)}
            </select>
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {['Present', 'Absent', 'Late', 'Half-day', 'Approved Leave'].map((st) => <option key={st}>{st}</option>)}
            </select>
            <button className="btn btn-primary">Save</button>
          </form>
        </div>
      )}
      <div className="card">
        <table>
          <thead><tr><th>Date</th><th>Student</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const c = colorMap[r.status] || { bg: '#f3f4f6', fg: '#374151' }
              return (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  <td>{r.student_name}</td>
                  <td><span style={{ padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: c.bg, color: c.fg }}>{r.status}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function HomeworkPage({ user, activeChild, prefill }) {
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ divisions: [], subjects: [] })
  const [form, setForm] = useState({ division_id: '', subject_id: '', title: '', instructions: '', due_date: '2027-01-05', file_id: null })
  const [msg, setMsg] = useState('')
  const canEdit = user.role === 'Admin' || user.role === 'Teacher'

  function load() {
    const q = user.role === 'Parent' && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/homework${q}`).then((d) => setRows(d.homework || [])).catch(() => {})
  }
  useEffect(() => {
    load()
    if (canEdit) api('/api/erp/meta').then((m) => {
      setMeta(m)
      setForm((f) => ({
        ...f,
        division_id: prefill?.division_id || f.division_id || String(m.divisions?.[4]?.id || m.divisions?.[0]?.id || ''),
        subject_id: prefill?.subject_id || f.subject_id || String(m.subjects?.[0]?.id || ''),
      }))
    })
  }, [activeChild?.id, prefill?.division_id, prefill?.subject_id])

  async function onFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const b64 = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] || '')
      r.readAsDataURL(file)
    })
    const uploaded = await api('/api/files/upload', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, mime_type: file.type, entity_type: 'homework', content_base64: b64 }),
    })
    setForm((f) => ({ ...f, file_id: uploaded.file_id }))
    setMsg(`Attached securely: ${uploaded.original_name}`)
  }

  async function create(e) {
    e.preventDefault()
    await api('/api/erp/homework', { method: 'POST', body: JSON.stringify(form) })
    setForm((f) => ({ ...f, title: '', instructions: '', file_id: null }))
    setMsg('Homework posted.')
    load()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>📖 Homework</h1>
          {prefill?.label && <div className="muted">Pre-selected from timetable: <strong>{prefill.label}</strong></div>}
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {canEdit && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Post Homework (with optional secure PDF/Image/TXT attachment)</h3>
          <form onSubmit={create}>
            <div className="form-row">
              <select value={form.division_id} onChange={(e) => setForm({ ...form, division_id: e.target.value })}>
                {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.standard_label}-{d.name}</option>)}
              </select>
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
                {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
            </div>
            <div className="form-row">
              <input placeholder="Instructions" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} required />
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={onFile} />
            </div>
            <button className="btn btn-primary">Post Homework</button>
          </form>
        </div>
      )}
      <div className="card">
        {rows.map((h) => (
          <div key={h.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
            <div className="row-gap" style={{ justifyContent: 'space-between' }}>
              <strong>{h.title}</strong>
              <span className="badge badge-blue">Due {h.due_date}</span>
            </div>
            <div className="muted">{h.subject_name} · {h.teacher_name}</div>
            <p style={{ margin: '6px 0' }}>{h.instructions}</p>
            {h.file_id && <a className="btn btn-sm" href={`/api/files/${h.file_id}`}>📎 Download {h.file_name}</a>}
          </div>
        ))}
        {!rows.length && <p className="muted">No homework found.</p>}
      </div>
    </div>
  )
}

export function MarksPage({ user, activeChild }) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    const q = user.role === 'Parent' && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/marks${q}`).then((d) => setRows(d.marks || [])).catch(() => {})
  }, [user.role, activeChild?.id])
  return (
    <div>
      <div className="page-header"><h1>🎓 Examinations &amp; Results</h1></div>
      <div className="card">
        <table>
          <thead><tr><th>Student</th><th>Exam</th><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.student_name}</td><td>{r.exam_name} ({r.exam_type_name})</td><td>{r.subject_name}</td>
                <td>{r.marks_obtained} / {r.max_marks}</td><td>{r.percentage}%</td>
                <td><span className="badge badge-blue">{r.grade}</span></td>
                <td><span className={`badge ${r.passed ? 'badge-green' : 'badge-yellow'}`}>{r.passed ? 'Meets School Cutoff' : 'Review (Verify Board Rules)'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function FeesPage({ user, activeChild }) {
  const [rows, setRows] = useState([])
  const [msg, setMsg] = useState('')
  const load = () => {
    const q = user.role === 'Parent' && activeChild ? `?student_id=${activeChild.id}` : ''
    api(`/api/erp/fees${q}`).then((d) => setRows(d.fees || [])).catch(() => {})
  }
  useEffect(load, [user.role, activeChild?.id])

  async function pay(id) {
    const r = await api(`/api/erp/fees/${id}/pay`, { method: 'POST' })
    setMsg(`Paid! Receipt generated: ${r.receipt_no} (No card details stored.)`)
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>💳 Fees &amp; Receipts</h1></div>
      {msg && <div className="alert alert-ok">{msg}</div>}
      <div className="card">
        <table>
          <thead><tr><th>Student</th><th>Invoice</th><th>Category</th><th>Net Due</th><th>Due</th><th>Status</th><th>Receipt / Action</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.student_name}</td><td><strong>{r.title}</strong></td><td>{r.category_name}</td>
                <td>₹{(r.amount - r.concession).toLocaleString('en-IN')}</td><td>{r.due_date}</td>
                <td><span className={`badge ${badgeStatus(r.status)}`}>{r.status}</span></td>
                <td>
                  {r.status !== 'Paid'
                    ? <button className="btn btn-primary btn-sm" onClick={() => pay(r.id)}>Record Payment</button>
                    : <span className="badge badge-green">{r.receipt_no}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function StaffPage() {
  const [rows, setRows] = useState([])
  useEffect(() => { api('/api/erp/staff').then((d) => setRows(d.staff || [])).catch(() => {}) }, [])
  return (
    <div>
      <div className="page-header"><h1>👩‍🏫 Teacher &amp; Staff Management</h1></div>
      <div className="card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Designation</th><th>Qualification</th><th>Joining</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td><strong>{r.full_name}</strong></td><td>{r.email}</td><td>{r.role_name}</td><td>{r.designation || '—'}</td><td>{r.qualification || '—'}</td><td>{r.joining_date || '—'}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function CommunicationPage({ user, activeChild }) {
  const [notices, setNotices] = useState([])
  const [messages, setMessages] = useState([])
  const [contacts, setContacts] = useState([])
  const [noticeForm, setNoticeForm] = useState({ title: '', body: '' })
  const [msgForm, setMsgForm] = useState({ recipient_id: '', body: '' })
  const load = () => {
    api('/api/erp/notices').then((d) => setNotices(d.notices || [])).catch(() => {})
    api('/api/erp/messages').then((d) => setMessages(d.messages || [])).catch(() => {})
    api('/api/erp/messages/contacts').then((d) => {
      setContacts(d.contacts || [])
      if (!msgForm.recipient_id && d.contacts?.[0]) setMsgForm((f) => ({ ...f, recipient_id: String(d.contacts[0].id) }))
    }).catch(() => {})
  }
  useEffect(load, [])

  async function postNotice(e) {
    e.preventDefault()
    await api('/api/erp/notices', { method: 'POST', body: JSON.stringify(noticeForm) })
    setNoticeForm({ title: '', body: '' })
    load()
  }
  async function sendMsg(e) {
    e.preventDefault()
    await api('/api/erp/messages', { method: 'POST', body: JSON.stringify({ ...msgForm, student_id: activeChild?.id }) })
    setMsgForm((f) => ({ ...f, body: '' }))
    load()
  }

  return (
    <div>
      <div className="page-header"><h1>💬 Notices &amp; Parent Communication</h1></div>
      <div className="grid-2">
        <div className="card">
          <h3>School Notices</h3>
          {(user.role === 'Admin' || user.role === 'Teacher') && (
            <form onSubmit={postNotice} style={{ marginBottom: 14 }}>
              <input placeholder="Notice title" value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} required style={{ marginBottom: 6 }} />
              <textarea rows="2" placeholder="Message" value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} required style={{ marginBottom: 6 }} />
              <button className="btn btn-primary btn-sm">Publish Notice</button>
            </form>
          )}
          {notices.map((n) => (
            <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <strong>{n.title}</strong> <span className="badge badge-blue">{n.scope}</span>
              <div>{n.body}</div>
              <div className="muted">{n.author_name}</div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Direct Messages</h3>
          <form onSubmit={sendMsg} style={{ marginBottom: 14 }}>
            <select value={msgForm.recipient_id} onChange={(e) => setMsgForm({ ...msgForm, recipient_id: e.target.value })} style={{ marginBottom: 6 }}>
              {contacts.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.role_name})</option>)}
            </select>
            <textarea rows="2" placeholder="Write a message…" value={msgForm.body} onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })} required style={{ marginBottom: 6 }} />
            <button className="btn btn-primary btn-sm">Send</button>
          </form>
          {messages.map((m) => (
            <div key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div className="muted">{m.sender_name} → {m.recipient_name}</div>
              <div>{m.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AuditPage() {
  const [logs, setLogs] = useState([])
  useEffect(() => { api('/api/erp/audit-logs').then((d) => setLogs(d.logs || [])).catch(() => {}) }, [])
  return (
    <div>
      <div className="page-header"><h1>🛡️ System Audit Logs (Admin Only)</h1></div>
      <div className="card">
        <table>
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td>{l.created_at}</td><td>{l.actor_name || 'System'}</td>
                <td><span className="badge badge-blue">{l.action}</span></td><td>{l.entity_type}</td><td>{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
