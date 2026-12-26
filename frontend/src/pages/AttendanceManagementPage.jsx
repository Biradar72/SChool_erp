import React, { useEffect, useState } from 'react'
import { CheckSquare, Download, Printer, RefreshCw, Settings } from 'lucide-react'
import { api } from '../api.js'
import { ClassWiseAttendanceView, StudentWiseAttendanceView } from './AttendanceClassStudentViews.jsx'
import {
  AttendanceCalendarGridView,
  LowAttendanceMonitorView,
  StudentLeaveMgmtView,
  AttendanceReportsSuiteView,
} from './AttendanceCalendarLowLeaveReports.jsx'

const TITLES = {
  'att-dashboard': 'Attendance Dashboard',
  'att-today': "Today's Attendance",
  'att-calendar': 'Attendance Calendar',
  'att-mark': 'Mark Student Attendance',
  'att-class': 'Class-wise Attendance',
  'att-student': 'Student-wise Attendance',
  'att-daily-reg': 'Daily Attendance Register',
  'att-monthly-reg': 'Monthly Attendance Register',
  'att-absent': 'Absent Students',
  'att-late': 'Late Arrivals',
  'att-halfday': 'Half-Day Attendance',
  'att-std-reports': 'Standard-wise Reports',
  'att-div-reports': 'Division-wise Reports',
  'att-subject': 'Subject-wise Attendance',
  'att-low': 'Low Attendance Students',
  'att-defaulters': 'Attendance Defaulters',
  'att-corrections': 'Attendance Corrections',
  'att-pending': 'Pending Attendance',
  'att-leave-req': 'Leave Requests',
  'att-leave-review': 'Pending Approval',
  'att-leave-approved': 'Approved Leave',
  'att-leave-rejected': 'Rejected Leave',
  'att-leave-hist': 'Leave History',
  'att-rep-daily': 'Daily Reports',
  'att-rep-monthly': 'Monthly Reports',
  'att-rep-annual': 'Annual Reports',
  'att-rep-pct': 'Student Attendance Percentage',
  'att-rep-compare': 'Class Comparison',
  'att-export': 'Export PDF / Excel',
  'att-set-rules': 'Attendance Rules',
  'att-set-days': 'School Working Days',
  'att-set-holidays': 'Holidays Integration',
  'att-set-late': 'Late Arrival Rules',
  'att-set-half': 'Half-Day Rules',
  'att-set-lock': 'Attendance Lock & Permissions',
}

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

export default function AttendanceManagementPage({ view = 'att-dashboard', user, onNavigate }) {
  const isAdmin = user?.role === 'Admin'
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [divisionId, setDivisionId] = useState('')
  const [academicYearId, setAcademicYearId] = useState('')
  const [standardId, setStandardId] = useState('')
  const [meta, setMeta] = useState({ academic_years: [], standards: [], divisions: [] })
  const [overview, setOverview] = useState({ kpis: {}, absent_list: [], late_list: [], half_day_list: [], student_stats: [], low_attendance: [], defaulters: [], pending_classes: [], low_classes: [], recent_submissions: [], pending_corrections_list: [], pending_leaves_list: [], class_breakdown: [] })
  const [sheet, setSheet] = useState({ rows: [], is_holiday: false, holiday_title: null, submission_info: null })
  const [origRows, setOrigRows] = useState([])
  const [reports, setReports] = useState({ by_standard: [], by_division: [], monthly_trend: [], divisions: [] })
  const [corrections, setCorrections] = useState([])
  const [leaves, setLeaves] = useState([])
  const [leaveForm, setLeaveForm] = useState({ student_id: '', leave_date: new Date().toISOString().slice(0, 10), end_date: '', reason: '' })
  const [settings, setSettings] = useState({
    low_attendance_threshold: '75', defaulter_threshold: '60', late_grace_minutes: '15',
    half_day_hours: '4', working_days: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday',
    holidays_auto_sync: 'true', lock_after_days: '7', allow_teacher_correction_request: 'true',
  })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll() {
    api('/api/attendance-mgmt/meta').then((d) => setMeta(d)).catch(() => {})
    api(`/api/attendance-mgmt/overview?date=${date}`).then((d) => setOverview(d)).catch(() => {})
    api(`/api/attendance-mgmt/sheet?date=${date}${divisionId ? `&division_id=${divisionId}` : ''}`).then((d) => {
      setSheet(d)
      setOrigRows((d.rows || []).map((r) => ({ ...r })))
    }).catch(() => {})
    api(`/api/attendance-mgmt/reports?month=${month}`).then((d) => setReports(d)).catch(() => {})
    api('/api/extras/attendance/corrections').then((d) => setCorrections(d.corrections || [])).catch(() => {})
    api('/api/attendance-mgmt/leaves').then((d) => setLeaves(d.leaves || [])).catch(() => {})
    api('/api/attendance-mgmt/settings').then((d) => { if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings })) }).catch(() => {})
  }

  useEffect(loadAll, [view, date, month, divisionId])

  async function saveBulkSheet(mode = 'save') {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/attendance-mgmt/bulk', {
        method: 'POST',
        body: JSON.stringify({
          date,
          mode,
          entries: sheet.rows.map((row) => ({
            student_id: row.student_id,
            division_id: row.division_id,
            status: row.status,
            remarks: row.remarks || '',
          })),
        }),
      })
      setMsg(
        mode === 'submit'
          ? `Attendance submitted & locked for ${r.saved} student(s) on ${r.date}.`
          : `Saved draft attendance for ${r.saved} student(s) on ${r.date}.`
      )
      loadAll()
    } catch (e) { setErr(e.message) }
  }

  function markAllStatus(nextStatus) {
    setSheet((s) => ({
      ...s,
      rows: s.rows.map((r) => (r.on_approved_leave ? r : { ...r, status: nextStatus })),
    }))
  }

  function resetChanges() {
    setSheet((s) => ({ ...s, rows: origRows.map((r) => ({ ...r })) }))
    setMsg('Unsaved changes reset.')
  }

  async function reviewCorrection(id, status) {
    setMsg(''); setErr('')
    try {
      await api(`/api/extras/attendance/corrections/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMsg(`Correction ${status}.`)
      loadAll()
    } catch (e) { setErr(e.message) }
  }

  async function submitLeave(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/attendance-mgmt/leaves', { method: 'POST', body: JSON.stringify(leaveForm) })
      setMsg('Student leave request submitted.')
      setLeaveForm({ ...leaveForm, reason: '' })
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function reviewLeave(id, status) {
    setMsg(''); setErr('')
    try {
      await api(`/api/attendance-mgmt/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMsg(`Leave ${status}.`)
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function saveSettings(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/attendance-mgmt/settings', { method: 'PUT', body: JSON.stringify({ settings }) })
      setMsg('Attendance settings saved.')
    } catch (error) { setErr(error.message) }
  }

  const k = overview.kpis || {}
  const isSettingsView = view.startsWith('att-set-')

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckSquare size={25} /> {TITLES[view] || 'Attendance Management'}
          </h1>
          <div className="muted">Live database-backed student attendance, leave approvals, defaulters, reports &amp; holiday sync.</div>
        </div>
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {overview.is_holiday && (
        <div className="alert alert-error">
          <strong>Holiday Detected ({date}):</strong> {overview.holiday_title} — regular attendance is paused for this date.
        </div>
      )}
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* OVERVIEW / ATTENDANCE DASHBOARD */}
      {['att-dashboard', 'att-today'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <Kpi label="Total Students" value={k.total_students || 0} />
            <Kpi label="Present" value={k.present || 0} color="#1b5e20" />
            <Kpi label="Absent" value={k.absent || 0} color="#b71c1c" />
            <Kpi label="On Leave" value={k.on_leave || 0} color="#8a6d00" />
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong>Attendance Percentage ({date})</strong>
              <strong style={{ color: '#702C32', fontSize: 20 }}>{k.attendance_pct || 0}%</strong>
            </div>
            <div style={{ height: 10, borderRadius: 99, background: 'rgba(112,44,50,0.14)', overflow: 'hidden', marginBottom: 14 }}>
              <div style={{ height: '100%', width: `${k.attendance_pct || 0}%`, background: '#702C32', borderRadius: 99 }} />
            </div>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('att-mark')}>Mark Attendance</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('att-class')}>Class-wise View</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('att-pending')}>Pending Classes ({(overview.pending_classes || []).length})</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('att-leave-review')}>Pending Leaves ({k.pending_leaves || 0})</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('att-corrections')}>Corrections ({k.pending_corrections || 0})</button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Classes Not Yet Submitted ({(overview.pending_classes || []).length})</h3>
              {(overview.pending_classes || []).length === 0 ? (
                <div className="alert alert-ok">All active classes submitted attendance!</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {overview.pending_classes.map((c) => (
                    <li key={c.id}><strong>{c.class_label}</strong> — {c.marked_count}/{c.student_count} marked</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Classes With Low Attendance ({(overview.low_classes || []).length})</h3>
              {(overview.low_classes || []).length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No low-attendance classes on {date}.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {overview.low_classes.map((c) => (
                    <li key={c.id}><strong>{c.class_label}</strong> — <span className="badge badge-red">{c.pct}%</span></li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Students Absent Today ({(overview.absent_list || []).length})</h3>
              {(overview.absent_list || []).length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No students marked absent on {date}.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {overview.absent_list.map((a) => (
                    <li key={a.id}><strong>{a.student_name}</strong> ({a.standard_label}-{a.division_name})</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Recently Submitted Attendance</h3>
              {(overview.recent_submissions || []).length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No submissions recorded yet.</div>
              ) : (
                <table>
                  <thead><tr><th>Class / Date</th><th>Submitted By</th><th>When</th></tr></thead>
                  <tbody>
                    {overview.recent_submissions.map((s, i) => (
                      <tr key={i}>
                        <td><strong>{s.class_label}</strong><div className="muted" style={{ fontSize: 11 }}>{s.date} ({s.student_count} students)</div></td>
                        <td>{s.submitted_by_name || '—'}</td>
                        <td style={{ fontSize: 11 }}>{s.submitted_at || 'Draft'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Pending Leave Requests ({(overview.pending_leaves_list || []).length})</h3>
              {(overview.pending_leaves_list || []).length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No pending leave requests.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {overview.pending_leaves_list.map((l) => (
                    <li key={l.id}><strong>{l.student_name}</strong> — {l.leave_date} ({l.reason})</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Attendance Correction Requests ({(overview.pending_corrections_list || []).length})</h3>
              {(overview.pending_corrections_list || []).length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No pending correction requests.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {overview.pending_corrections_list.map((c) => (
                    <li key={c.id}><strong>{c.student_name}</strong> ({c.date}) → {c.requested_status}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {view === 'att-calendar' && (
        <AttendanceCalendarGridView meta={meta} initialMonth={month} />
      )}

      {/* CLASS-WISE ATTENDANCE + DIVISION COMPARISON */}
      {view === 'att-class' && (
        <ClassWiseAttendanceView meta={meta} />
      )}

      {/* MARK STUDENT ATTENDANCE / DAILY REGISTER */}
      {['att-mark', 'att-daily-reg'].includes(view) && (
        <div className="card">
          {sheet.submission_info?.is_submitted && (
            <div className="alert alert-ok" style={{ marginBottom: 12 }}>
              <strong>Submitted:</strong> Marked by {sheet.submission_info.submitted_by_name || 'Staff'} at {sheet.submission_info.submitted_at}.
              Teachers must use <strong>Attendance Corrections</strong> for any post-submission changes.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Academic Year</span>
              <select value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)}>
                <option value="">Active Year</option>
                {(meta.academic_years || []).map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Standard</span>
              <select value={standardId} onChange={(e) => { setStandardId(e.target.value); setDivisionId('') }}>
                <option value="">All Standards</option>
                {(meta.standards || []).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Division</span>
              <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
                <option value="">All Divisions</option>
                {(meta.divisions || [])
                  .filter((d) => !standardId || String(d.standard_id) === standardId)
                  .map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
              </select>
            </label>
          </div>

          <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className="btn btn-sm" onClick={() => markAllStatus('Present')} disabled={sheet.is_holiday}>Mark All Present</button>
            <button type="button" className="btn btn-sm" onClick={() => markAllStatus('Absent')} disabled={sheet.is_holiday}>Mark All Absent</button>
            <button type="button" className="btn btn-sm" onClick={() => saveBulkSheet('save')} disabled={sheet.is_holiday}>Save Attendance</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => saveBulkSheet('submit')} disabled={sheet.is_holiday}>Submit Attendance</button>
            <button type="button" className="btn btn-sm" onClick={resetChanges}>Reset Changes</button>
          </div>

          <table>
            <thead><tr><th>Student</th><th>Reg No</th><th>Class</th><th>Attendance Status</th><th>Remarks</th></tr></thead>
            <tbody>
              {(sheet.rows || []).map((row) => (
                <tr key={row.student_id}>
                  <td><strong>{row.full_name}</strong>{row.on_approved_leave && <span className="badge badge-gold" style={{ marginLeft: 6 }}>On Leave</span>}</td>
                  <td>{row.reg_no}</td>
                  <td>{row.class_label}</td>
                  <td>
                    <select
                      value={row.status}
                      disabled={row.on_approved_leave || sheet.is_holiday}
                      onChange={(e) => setSheet((s) => ({
                        ...s,
                        rows: s.rows.map((r) => (r.student_id === row.student_id ? { ...r, status: e.target.value } : r)),
                      }))}
                    >
                      <option>Present</option>
                      <option>Absent</option>
                      <option>Late</option>
                      <option>Half Day</option>
                      <option>On Leave</option>
                      <option>Holiday</option>
                    </select>
                  </td>
                  <td>
                    <input
                      placeholder="Optional remarks…"
                      value={row.remarks || ''}
                      onChange={(e) => setSheet((s) => ({
                        ...s,
                        rows: s.rows.map((r) => (r.student_id === row.student_id ? { ...r, remarks: e.target.value } : r)),
                      }))}
                    />
                  </td>
                </tr>
              ))}
              {(sheet.rows || []).length === 0 && <tr><td colSpan={5} className="muted">No active students found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ABSENT / LATE / HALF-DAY LISTS */}
      {['att-absent', 'att-late', 'att-halfday'].includes(view) && (() => {
        const list = view === 'att-absent' ? overview.absent_list : view === 'att-late' ? overview.late_list : overview.half_day_list
        return (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{TITLES[view]} on {date} ({(list || []).length})</h3>
            <table>
              <thead><tr><th>Student</th><th>Reg No</th><th>Class</th><th>Status</th></tr></thead>
              <tbody>
                {(list || []).map((r) => (
                  <tr key={r.id}><td><strong>{r.student_name}</strong></td><td>{r.reg_no}</td><td>{r.standard_label}-{r.division_name}</td><td><span className="badge badge-red">{r.status_name}</span></td></tr>
                ))}
                {(list || []).length === 0 && <tr><td colSpan={4} className="muted">No records for {date}.</td></tr>}
              </tbody>
            </table>
          </div>
        )
      })()}

      {/* STUDENT-WISE ATTENDANCE PROFILE */}
      {view === 'att-student' && (
        <StudentWiseAttendanceView students={overview.student_stats || []} month={month} />
      )}

      {/* LOW ATTENDANCE MONITORING */}
      {view === 'att-low' && (
        <LowAttendanceMonitorView meta={meta} isAdmin={isAdmin} />
      )}

      {/* PERCENTAGE / DEFAULTERS / MONTHLY REGISTER */}
      {['att-monthly-reg', 'att-defaulters', 'att-rep-pct'].includes(view) && (() => {
        const list = view === 'att-defaulters' ? overview.defaulters : overview.student_stats
        return (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{TITLES[view]} ({(list || []).length})</h3>
            <table>
              <thead><tr><th>Student</th><th>Class</th><th>Present</th><th>Absent</th><th>Total Days</th><th>Attendance %</th></tr></thead>
              <tbody>
                {(list || []).map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.reg_no}</div></td>
                    <td>{s.standard_label}-{s.division_name}</td>
                    <td>{s.present_days}</td>
                    <td>{s.absent_days}</td>
                    <td>{s.total_days}</td>
                    <td><span className={`badge ${s.pct >= 75 ? 'badge-green' : s.pct >= 60 ? 'badge-gold' : 'badge-red'}`}>{s.pct}%</span></td>
                  </tr>
                ))}
                {(list || []).length === 0 && <tr><td colSpan={6} className="muted">No students match this filter.</td></tr>}
              </tbody>
            </table>
          </div>
        )
      })()}

      {/* PENDING CLASSES */}
      {view === 'att-pending' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Attendance ({date})</h3>
          {(overview.pending_classes || []).length === 0 ? (
            <div className="alert alert-ok">All active classes have attendance marked for {date}.</div>
          ) : (
            <table>
              <thead><tr><th>Class &amp; Division</th><th>Enrolled</th><th>Marked</th><th>Action</th></tr></thead>
              <tbody>
                {overview.pending_classes.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.class_label}</strong></td><td>{c.student_count}</td><td>{c.marked_count}</td>
                    <td><button type="button" className="btn btn-primary btn-sm" onClick={() => { setDivisionId(String(c.id)); onNavigate?.('att-mark') }}>Mark Now</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {view === 'att-subject' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Subject-wise Attendance</h3>
          <div className="muted">Optional module — daily homeroom attendance is active for all classes. You can link subject-wise periods from Timetable Management when required.</div>
        </div>
      )}

      {/* CORRECTIONS */}
      {view === 'att-corrections' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Student Attendance Correction Requests</h3>
          <table>
            <thead><tr><th>Student / Date</th><th>Current</th><th>Requested</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {corrections.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{c.date}</div></td>
                  <td>{c.current_status}</td><td><strong>{c.requested_status}</strong></td><td>{c.reason}</td>
                  <td><span className={`badge ${c.status === 'Approved' ? 'badge-green' : c.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{c.status}</span></td>
                  <td>
                    {isAdmin && c.status === 'Pending' && (
                      <div className="row-gap">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => reviewCorrection(c.id, 'Approved')}>Approve</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => reviewCorrection(c.id, 'Rejected')}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {corrections.length === 0 && <tr><td colSpan={6} className="muted">No correction requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* LEAVES */}
      {['att-leave-req', 'att-leave-review', 'att-leave-approved', 'att-leave-rejected', 'att-leave-hist'].includes(view) && (
        <StudentLeaveMgmtView
          view={view}
          students={overview.student_stats || []}
          leaves={leaves}
          isAdmin={isAdmin}
          onRefresh={loadAll}
        />
      )}

      {/* REPORTS & EXPORTS */}
      {['att-std-reports', 'att-div-reports', 'att-rep-daily', 'att-rep-monthly', 'att-rep-annual', 'att-rep-compare', 'att-export'].includes(view) && (
        <AttendanceReportsSuiteView
          meta={meta}
          students={overview.student_stats || []}
          defaultType={
            view === 'att-rep-monthly' ? 'monthly'
              : view === 'att-rep-annual' ? 'annual'
              : ['att-std-reports', 'att-div-reports', 'att-rep-compare'].includes(view) ? 'class'
              : 'daily'
          }
          initialDate={date}
          initialMonth={month}
        />
      )}

      {/* SETTINGS */}
      {isSettingsView && (
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Settings size={18} /> {TITLES[view]}</h3>
          <form onSubmit={saveSettings} style={{ display: 'grid', gap: 12, maxWidth: 460 }}>
            <label><div className="muted" style={{ fontSize: 12 }}>Low Attendance Threshold (%)</div><input type="number" value={settings.low_attendance_threshold} onChange={(e) => setSettings({ ...settings, low_attendance_threshold: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Defaulter Threshold (%)</div><input type="number" value={settings.defaulter_threshold} onChange={(e) => setSettings({ ...settings, defaulter_threshold: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Late Arrival Grace Minutes</div><input type="number" value={settings.late_grace_minutes} onChange={(e) => setSettings({ ...settings, late_grace_minutes: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Half-Day Minimum Hours</div><input type="number" value={settings.half_day_hours} onChange={(e) => setSettings({ ...settings, half_day_hours: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>School Working Days</div><input value={settings.working_days} onChange={(e) => setSettings({ ...settings, working_days: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Lock Attendance After (days)</div><input type="number" value={settings.lock_after_days} onChange={(e) => setSettings({ ...settings, lock_after_days: e.target.value })} style={{ width: '100%' }} /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={settings.holidays_auto_sync === 'true'} onChange={(e) => setSettings({ ...settings, holidays_auto_sync: e.target.checked ? 'true' : 'false' })} />
              <span>Auto-sync holidays from School Calendar</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={settings.allow_teacher_correction_request === 'true'} onChange={(e) => setSettings({ ...settings, allow_teacher_correction_request: e.target.checked ? 'true' : 'false' })} />
              <span>Allow teachers to submit attendance correction requests</span>
            </label>
            {isAdmin && <button className="btn btn-primary">Save Attendance Settings</button>}
          </form>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, color = '#60402F' }) {
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 28, fontWeight: 800, color }}>{value}</div>
      <div className="muted" style={{ fontSize: 11.5 }}>{label}</div>
    </div>
  )
}
