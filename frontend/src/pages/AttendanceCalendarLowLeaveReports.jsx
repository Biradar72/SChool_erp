import React, { useEffect, useState } from 'react'
import { AlertCircle, Bell, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, Printer, RefreshCw, X } from 'lucide-react'
import { api } from '../api.js'

export const STATUS_COLORS = {
  Present: { code: 'P', bg: '#d8f3dc', fg: '#1b5e20', border: '#95d5b2', label: 'Present' },
  Absent: { code: 'A', bg: '#fde2e4', fg: '#b71c1c', border: '#f5b7b1', label: 'Absent' },
  Late: { code: 'L', bg: '#fff3b0', fg: '#8a6d00', border: '#f6d55c', label: 'Late' },
  'Half-day': { code: 'H', bg: '#ffedd5', fg: '#c2410c', border: '#fdba74', label: 'Half Day' },
  'Approved Leave': { code: 'LV', bg: '#dbeafe', fg: '#1d4ed8', border: '#93c5fd', label: 'Approved Leave' },
  Holiday: { code: 'HOL', bg: '#e5e7eb', fg: '#4b5563', border: '#d1d5db', label: 'Holiday' },
}

function downloadCsvWithHeader(filename, meta, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [
    [meta.school_name].map(esc).join(','),
    [`Report: ${meta.title}`, `Academic Year: ${meta.academic_year}`, `Generated: ${meta.generated_at}`].map(esc).join(','),
    '',
    headers.map(esc).join(','),
    ...rows.map((r) => r.map(esc).join(',')),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function AttendanceCalendarGridView({ meta, initialMonth }) {
  const [month, setMonth] = useState(initialMonth || new Date().toISOString().slice(0, 7))
  const [divisionId, setDivisionId] = useState('')
  const [search, setSearch] = useState('')
  const [data, setData] = useState({ days: [], rows: [], working_days_count: 0, avg_pct: 0 })
  const [selectedDay, setSelectedDay] = useState(null)
  const [dayData, setDayData] = useState(null)

  function load() {
    const q = new URLSearchParams({ month })
    if (divisionId) q.set('division_id', divisionId)
    if (search.trim()) q.set('search', search.trim())
    api(`/api/attendance-mgmt/calendar-grid?${q.toString()}`).then(setData).catch(() => {})
  }

  useEffect(load, [month, divisionId])

  function shiftMonth(delta) {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 + delta, 1))
    setMonth(d.toISOString().slice(0, 7))
    setSelectedDay(null)
    setDayData(null)
  }

  function openDay(dateStr) {
    setSelectedDay(dateStr)
    const q = new URLSearchParams({ date: dateStr })
    if (divisionId) q.set('division_id', divisionId)
    api(`/api/attendance-mgmt/calendar-day?${q.toString()}`).then(setDayData).catch(() => {})
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CalendarDays size={18} /> Monthly Attendance Register Grid
            </h3>
            <div className="muted" style={{ fontSize: 12 }}>
              {(data.rows || []).length} student(s) · {data.working_days_count || 0} working days · {data.avg_pct || 0}% avg attendance
            </div>
          </div>
          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => shiftMonth(-1)}><ChevronLeft size={14} /></button>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            <button type="button" className="btn btn-sm" onClick={() => shiftMonth(1)}><ChevronRight size={14} /></button>
            <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date().toISOString().slice(0, 7))}>Today</button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
            <option value="">All Classes &amp; Divisions</option>
            {(meta.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
          </select>
          <input placeholder="Search student name or reg no…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <button type="button" className="btn btn-primary btn-sm" onClick={load}><RefreshCw size={13} /> Filter</button>
        </div>

        {/* Legend with exact user-requested colour indicators */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, fontSize: 11.5 }}>
          {Object.entries(STATUS_COLORS).map(([key, c]) => (
            <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 99, background: c.bg, color: c.fg, border: `1px solid ${c.border}`, fontWeight: 600 }}>
              <span>{c.code}</span> <span>{c.label}</span>
            </span>
          ))}
          <span className="muted" style={{ alignSelf: 'center', marginLeft: 4 }}>Click any date to view that day&apos;s records.</span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ minWidth: 960, fontSize: 11.5, borderCollapse: 'separate', borderSpacing: 2 }}>
            <thead>
              <tr>
                <th style={{ position: 'sticky', left: 0, background: '#FFF8F0', zIndex: 2, minWidth: 180 }}>Student</th>
                {(data.days || []).map((d) => (
                  <th
                    key={d.date}
                    onClick={() => openDay(d.date)}
                    title={d.holiday_title ? `Holiday: ${d.holiday_title} (click for details)` : `Click to view ${d.date}`}
                    style={{
                      cursor: 'pointer',
                      textAlign: 'center',
                      padding: '4px 3px',
                      borderRadius: 6,
                      minWidth: 28,
                      background: selectedDay === d.date ? '#702C32' : d.is_holiday ? '#e5e7eb' : d.is_sunday ? '#f3f4f6' : '#FFF8F0',
                      color: selectedDay === d.date ? '#FFFFFF' : '#60402F',
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>{d.day}</div>
                    <div style={{ fontSize: 9, opacity: 0.75 }}>{d.dow}</div>
                  </th>
                ))}
                <th style={{ textAlign: 'center', minWidth: 64 }}>ATT %</th>
              </tr>
            </thead>
            <tbody>
              {(data.rows || []).map((s) => (
                <tr key={s.student_id}>
                  <td style={{ position: 'sticky', left: 0, background: '#FFF8F0', zIndex: 1 }}>
                    <strong>{s.full_name}</strong>
                    <div className="muted" style={{ fontSize: 10 }}>{s.class_label} · {s.reg_no}</div>
                  </td>
                  {(data.days || []).map((d) => {
                    const st = s.cells?.[d.date]
                    const info = st ? STATUS_COLORS[st] : null
                    return (
                      <td
                        key={d.date}
                        onClick={() => openDay(d.date)}
                        title={`${s.full_name} · ${d.date}: ${st || (d.is_sunday ? 'Sunday' : 'Unmarked')}`}
                        style={{
                          cursor: 'pointer',
                          textAlign: 'center',
                          fontWeight: 700,
                          fontSize: 10,
                          padding: '5px 2px',
                          borderRadius: 5,
                          background: info ? info.bg : d.is_sunday ? '#f3f4f6' : '#faf5ee',
                          color: info ? info.fg : '#9ca3af',
                          border: `1px solid ${info ? info.border : 'transparent'}`,
                        }}
                      >
                        {info ? info.code : '—'}
                      </td>
                    )
                  })}
                  <td style={{ textAlign: 'center' }}>
                    <span className={`badge ${s.pct >= 75 ? 'badge-green' : s.pct >= 60 ? 'badge-gold' : 'badge-red'}`}>{s.pct}%</span>
                  </td>
                </tr>
              ))}
              {(data.rows || []).length === 0 && (
                <tr><td colSpan={(data.days || []).length + 2} className="muted" style={{ textAlign: 'center', padding: 18 }}>No students match your filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Day Records Panel */}
      {selectedDay && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Attendance Records for {selectedDay}</h3>
            <button type="button" className="btn btn-sm" onClick={() => { setSelectedDay(null); setDayData(null) }}><X size={14} /> Close</button>
          </div>
          {dayData?.is_holiday && (
            <div className="alert" style={{ background: '#e5e7eb', color: '#374151', marginBottom: 10 }}>
              <strong>School Holiday:</strong> {dayData.holiday_title}
            </div>
          )}
          <table>
            <thead><tr><th>Student</th><th>Class</th><th>Status</th><th>Remarks</th><th>Marked By</th></tr></thead>
            <tbody>
              {(dayData?.records || []).map((r) => {
                const c = STATUS_COLORS[r.status] || { bg: '#f3f4f6', fg: '#374151', label: r.status }
                return (
                  <tr key={r.id}>
                    <td><strong>{r.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{r.reg_no}</div></td>
                    <td>{r.class_label}</td>
                    <td><span style={{ padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: c.bg, color: c.fg }}>{c.label}</span></td>
                    <td>{r.remarks || '—'}</td>
                    <td>{r.marked_by_name || '—'}</td>
                  </tr>
                )
              })}
              {(!dayData?.records || dayData.records.length === 0) && (
                <tr><td colSpan={5} className="muted">No attendance records saved for {selectedDay}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function LowAttendanceMonitorView({ meta, isAdmin }) {
  const [standardId, setStandardId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [threshold, setThreshold] = useState('75')
  const [data, setData] = useState({ threshold: 75, default_threshold: 75, students: [] })
  const [warnings, setWarnings] = useState([])
  const [draftFor, setDraftFor] = useState(null)
  const [draftMsg, setDraftMsg] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load(customThresh) {
    const t = customThresh !== undefined ? customThresh : threshold
    const q = new URLSearchParams()
    if (standardId) q.set('standard_id', standardId)
    if (divisionId) q.set('division_id', divisionId)
    if (t) q.set('threshold', t)
    api(`/api/attendance-mgmt/low-attendance?${q.toString()}`).then((d) => {
      setData(d)
      if (customThresh === undefined && !threshold) setThreshold(String(d.default_threshold || 75))
    }).catch(() => {})
    api('/api/attendance-mgmt/warnings').then((d) => setWarnings(d.warnings || [])).catch(() => {})
  }

  useEffect(() => { load() }, [standardId, divisionId])

  async function saveDefaultThreshold() {
    setMsg(''); setErr('')
    try {
      await api('/api/attendance-mgmt/settings', { method: 'PUT', body: JSON.stringify({ settings: { low_attendance_threshold: threshold } }) })
      setMsg(`Default warning threshold updated to ${threshold}%.`)
      load(threshold)
    } catch (e) { setErr(e.message) }
  }

  function openDraft(stu) {
    setDraftFor(stu)
    setDraftMsg(
      `Dear ${stu.parent_name || 'Parent'}, ${stu.full_name}'s (${stu.class_label}) current attendance is ${stu.pct}%, which is below our supportive guidance threshold of ${threshold}%. This notice is intended to help us support your child together—please reach out to the class teacher if your family needs assistance, and kindly acknowledge this notice in the Parent Portal.`
    )
  }

  async function sendNotice(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/attendance-mgmt/warnings', {
        method: 'POST',
        body: JSON.stringify({ student_id: draftFor.id, threshold_pct: Number(threshold), message: draftMsg }),
      })
      setMsg(`Supportive attendance notice saved & sent (${r.notification_channels?.in_app}). Email/SMS/Push: ${r.notification_channels?.email}.`)
      setDraftFor(null)
      load(threshold)
    } catch (e2) { setErr(e2.message) }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={18} /> Low Attendance Students (Support Monitoring)
            </h3>
            <div className="muted" style={{ fontSize: 12 }}>
              Identifies students who may need support. Notices are informational only and never automatically punish or block students.
            </div>
          </div>
          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span>Threshold %</span>
              <input type="number" min="1" max="100" value={threshold} onChange={(e) => setThreshold(e.target.value)} style={{ width: 70 }} />
            </label>
            <button type="button" className="btn btn-sm" onClick={() => load(threshold)}>Apply</button>
            {isAdmin && <button type="button" className="btn btn-primary btn-sm" onClick={saveDefaultThreshold}>Save Default</button>}
          </div>
        </div>

        <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={standardId} onChange={(e) => { setStandardId(e.target.value); setDivisionId('') }}>
            <option value="">All Standards</option>
            {(meta.standards || []).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
          </select>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
            <option value="">All Divisions</option>
            {(meta.divisions || []).filter((d) => !standardId || String(d.standard_id) === standardId).map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
          </select>
        </div>

        {msg && <div className="alert alert-ok">{msg}</div>}
        {err && <div className="alert alert-error">{err}</div>}

        <table>
          <thead><tr><th>Student / Class</th><th>Parent Contact</th><th>Attendance %</th><th>Recent Absences</th><th>Notice Status</th><th>Action</th></tr></thead>
          <tbody>
            {(data.students || []).map((s) => (
              <tr key={s.id}>
                <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.class_label} · {s.reg_no}</div></td>
                <td style={{ fontSize: 12 }}>
                  <div><strong>{s.parent_name || '—'}</strong></div>
                  <div className="muted">{s.parent_phone || s.emergency_contact || '—'} · {s.parent_email || '—'}</div>
                </td>
                <td>
                  <span className="badge badge-red">{s.pct}%</span>
                  <div className="muted" style={{ fontSize: 10 }}>{s.present_days}/{s.working_days} days</div>
                </td>
                <td style={{ fontSize: 11 }}>
                  {(s.absence_history || []).length === 0 ? '—' : s.absence_history.slice(0, 4).map((a) => a.date).join(', ')}
                </td>
                <td>
                  {s.latest_warning ? (
                    <span className={`badge ${s.latest_warning.acknowledged ? 'badge-green' : 'badge-gold'}`}>
                      {s.latest_warning.acknowledged ? 'Parent Acknowledged' : 'Sent (Pending Ack)'}
                    </span>
                  ) : <span className="muted" style={{ fontSize: 11 }}>Not sent</span>}
                </td>
                <td>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openDraft(s)}>
                    <Bell size={13} /> Send Notice
                  </button>
                </td>
              </tr>
            ))}
            {(data.students || []).length === 0 && (
              <tr><td colSpan={6} className="muted">No students are currently below {data.threshold}% attendance.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {draftFor && (
        <div className="card" style={{ border: '2px solid #702C32' }}>
          <h3 style={{ marginTop: 0 }}>Generate Support Warning Notice — {draftFor.full_name} ({draftFor.pct}%)</h3>
          <form onSubmit={sendNotice} style={{ display: 'grid', gap: 10 }}>
            <textarea rows={4} value={draftMsg} onChange={(e) => setDraftMsg(e.target.value)} required style={{ width: '100%' }} />
            <div className="row-gap">
              <button className="btn btn-primary btn-sm"><Bell size={13} /> Send Notification to Parent</button>
              <button type="button" className="btn btn-sm" onClick={() => setDraftFor(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Sent Notices &amp; Parent Acknowledgement Log ({warnings.length})</h3>
        <table>
          <thead><tr><th>Student</th><th>Parent</th><th>% / Threshold</th><th>Sent At</th><th>Parent Ack</th></tr></thead>
          <tbody>
            {warnings.map((w) => (
              <tr key={w.id}>
                <td><strong>{w.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{w.class_label}</div></td>
                <td>{w.parent_name || '—'}</td>
                <td>{w.attendance_pct}% / {w.threshold_pct}%</td>
                <td style={{ fontSize: 11 }}>{w.sent_at}</td>
                <td>
                  {w.acknowledged
                    ? <span className="badge badge-green"><CheckCircle2 size={11} /> Acknowledged ({w.acknowledged_at})</span>
                    : <span className="badge badge-gold">Awaiting Acknowledgement</span>}
                </td>
              </tr>
            ))}
            {warnings.length === 0 && <tr><td colSpan={5} className="muted">No notices sent yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function StudentLeaveMgmtView({ view, students, leaves, isAdmin, onRefresh }) {
  const [form, setForm] = useState({ student_id: '', leave_date: new Date().toISOString().slice(0, 10), end_date: '', reason: '', attachment_file_id: null, attachment_name: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function onFile(e) {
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
    setForm((f) => ({ ...f, attachment_file_id: up.file_id, attachment_name: up.original_name || file.name }))
    setMsg(`Attached: ${up.original_name || file.name}`)
  }

  async function submitLeave(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/attendance-mgmt/leaves', { method: 'POST', body: JSON.stringify(form) })
      setMsg('Leave request submitted.')
      setForm({ ...form, reason: '', attachment_file_id: null, attachment_name: '' })
      onRefresh()
    } catch (e2) { setErr(e2.message) }
  }

  async function review(id, status) {
    const review_note = status === 'Rejected' ? (window.prompt('Optional note for parent:') || '') : ''
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/attendance-mgmt/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status, review_note }) })
      setMsg(`Leave ${status}.${status === 'Approved' ? ` Reflected in attendance for ${r.synced_dates} day(s) (not counted as absence).` : ''}`)
      onRefresh()
    } catch (e2) { setErr(e2.message) }
  }

  const filterMap = {
    'att-leave-review': 'Pending',
    'att-leave-approved': 'Approved',
    'att-leave-rejected': 'Rejected',
  }
  const activeFilter = filterMap[view] || null
  const filtered = activeFilter ? leaves.filter((l) => l.status === activeFilter) : leaves

  const headings = {
    'att-leave-req': 'Leave Requests',
    'att-leave-review': 'Pending Approval',
    'att-leave-approved': 'Approved Leave',
    'att-leave-rejected': 'Rejected Leave',
    'att-leave-hist': 'Leave History',
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}
      {view === 'att-leave-req' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Submit Student Leave Request</h3>
          <form onSubmit={submitLeave}>
            <div className="form-row">
              <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} required>
                <option value="">Select Student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.standard_label}-{s.division_name})</option>)}
              </select>
              <input type="date" value={form.leave_date} onChange={(e) => setForm({ ...form, leave_date: e.target.value })} required />
              <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              <input placeholder="Reason *" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
            </div>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={onFile} />
              <button className="btn btn-primary btn-sm">Submit Leave</button>
            </div>
          </form>
        </div>
      )}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>{headings[view] || 'Student Leaves'} ({filtered.length})</h3>
        <table>
          <thead><tr><th>Student</th><th>Dates</th><th>Reason / Doc</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id}>
                <td><strong>{l.student_name}</strong></td>
                <td>{l.leave_date}{l.end_date && l.end_date !== l.leave_date ? ` → ${l.end_date}` : ''}</td>
                <td>
                  <div>{l.reason}</div>
                  {l.attachment_name && <div className="muted" style={{ fontSize: 11 }}><FileText size={11} /> {l.attachment_name}</div>}
                  {l.review_note && <div className="muted" style={{ fontSize: 11 }}>Note: {l.review_note}</div>}
                </td>
                <td>
                  <span style={{
                    padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                    background: l.status === 'Approved' ? '#dbeafe' : l.status === 'Rejected' ? '#fde2e4' : '#fff3b0',
                    color: l.status === 'Approved' ? '#1d4ed8' : l.status === 'Rejected' ? '#b71c1c' : '#8a6d00',
                  }}>{l.status}</span>
                </td>
                <td>
                  {isAdmin && l.status === 'Pending' && (
                    <div className="row-gap">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => review(l.id, 'Approved')}>Approve</button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => review(l.id, 'Rejected')}>Reject</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={5} className="muted">No leave records found in this section.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const REPORT_TYPES = [
  { id: 'daily', label: 'Daily Attendance' },
  { id: 'monthly', label: 'Monthly Attendance' },
  { id: 'annual', label: 'Annual Attendance' },
  { id: 'class', label: 'Class-wise Report' },
  { id: 'student', label: 'Student Report' },
  { id: 'absent', label: 'Absent Report' },
  { id: 'low', label: 'Low Attendance Report' },
  { id: 'late', label: 'Late Arrival Report' },
]

export function AttendanceReportsSuiteView({ meta, students, defaultType = 'daily', initialDate, initialMonth }) {
  const [type, setType] = useState(defaultType)
  const [date, setDate] = useState(initialDate || new Date().toISOString().slice(0, 10))
  const [month, setMonth] = useState(initialMonth || new Date().toISOString().slice(0, 7))
  const [standardId, setStandardId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [report, setReport] = useState({ title: '', school_name: 'B.T. Shahani Navin Hind English Primary School', academic_year: '2026-27', generated_at: '', headers: [], rows: [] })

  useEffect(() => { setType(defaultType) }, [defaultType])

  useEffect(() => {
    const q = new URLSearchParams({ type, date, month })
    if (standardId) q.set('standard_id', standardId)
    if (divisionId) q.set('division_id', divisionId)
    if (studentId) q.set('student_id', studentId)
    api(`/api/attendance-mgmt/reports-data?${q.toString()}`).then(setReport).catch(() => {})
  }, [type, date, month, standardId, divisionId, studentId])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            {REPORT_TYPES.map((rt) => (
              <button key={rt.id} type="button" className={`btn btn-sm ${type === rt.id ? 'btn-primary' : ''}`} onClick={() => setType(rt.id)}>
                {rt.label}
              </button>
            ))}
          </div>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={() => downloadCsvWithHeader(`attendance_${type}_${month}`, report, report.headers, report.rows)}>
              <Download size={14} /> Export Excel (CSV)
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Export PDF / Print
            </button>
          </div>
        </div>

        <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <select value={standardId} onChange={(e) => { setStandardId(e.target.value); setDivisionId('') }}>
            <option value="">All Standards</option>
            {(meta.standards || []).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
          </select>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
            <option value="">All Divisions</option>
            {(meta.divisions || []).filter((d) => !standardId || String(d.standard_id) === standardId).map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
          </select>
          {type === 'student' && (
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">All Students</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          )}
        </div>

        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(112,44,50,0.06)', marginBottom: 12, fontSize: 12.5 }}>
          <strong style={{ color: '#60402F' }}>{report.school_name}</strong> · <strong>{report.title}</strong> · Academic Year: <strong>{report.academic_year}</strong> · Generated: <strong>{report.generated_at}</strong>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr>{(report.headers || []).map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {(report.rows || []).map((row, idx) => (
                <tr key={idx}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
              ))}
              {(report.rows || []).length === 0 && (
                <tr><td colSpan={(report.headers || []).length || 1} className="muted">No records found for this report filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
