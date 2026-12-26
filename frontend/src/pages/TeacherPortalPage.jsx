import React, { useEffect, useState } from 'react'
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react'
import { api } from '../api.js'
import TeacherToday from './TeacherToday.jsx'
import TeacherDashboardHome from './TeacherDashboardHome.jsx'
import TeacherTodaysOverview from './TeacherTodaysOverview.jsx'
import CreateHomeworkPage from './CreateHomeworkPage.jsx'
import { MyHomeworkSuiteView, PendingAndFeedbackView, HomeworkReportsView } from './HomeworkSuiteViews.jsx'
import AssignHomeworkView from './AssignHomeworkView.jsx'
import TeacherQuizMgmtPage from './TeacherQuizMgmtPage.jsx'
import AttendanceManagementPage from './AttendanceManagementPage.jsx'
import StudentManagementPage from './StudentManagementPage.jsx'
import TimetableManagementPage from './TimetableManagementPage.jsx'
import { HomeworkPage, MarksPage, CommunicationPage } from './ErpPages.jsx'

export default function TeacherPortalPage({ view, user, onNavigate, onLogout, navPrefill }) {
  const [overview, setOverview] = useState({ counts: {}, recent_notifications: [] })
  const [resp, setResp] = useState(null)
  const [syllabus, setSyllabus] = useState([])
  const [myAtt, setMyAtt] = useState({ today: '', today_record: null, records: [] })
  const [myLeaves, setMyLeaves] = useState([])
  const [leaveForm, setLeaveForm] = useState({ leave_date: new Date().toISOString().slice(0, 10), reason: '' })
  const [materials, setMaterials] = useState([])
  const [matForm, setMatForm] = useState({ title: '', material_type: 'Notes', division_id: '', subject_id: '', description: '', external_url: '', file_id: null })
  const [profileData, setProfileData] = useState({ user: null, documents: [], sessions: [] })
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  // Direct delegation to existing verified modules!
  if (view === 'tp-dashboard') {
    return <TeacherDashboardHome user={user} onNavigate={onNavigate} />
  }
  if (view === 'tp-today') {
    return <TeacherTodaysOverview user={user} onNavigate={onNavigate} />
  }
  if (['tp-att-mark', 'tp-att-today', 'tp-att-class', 'tp-att-student', 'tp-att-hist', 'tp-att-absent', 'tp-att-late', 'tp-att-rep', 'tp-att-corr'].includes(view)) {
    const map = {
      'tp-att-mark': 'att-mark',
      'tp-att-today': 'att-today',
      'tp-att-class': 'att-class',
      'tp-att-student': 'att-student',
      'tp-att-hist': 'att-monthly-reg',
      'tp-att-absent': 'att-absent',
      'tp-att-late': 'att-late',
      'tp-att-rep': 'att-rep-monthly',
      'tp-att-corr': 'att-corrections',
    }
    return <AttendanceManagementPage view={map[view] || 'att-mark'} user={user} onNavigate={onNavigate} />
  }
  if (['tp-cls-list', 'tp-cls-profiles', 'tp-sub-students'].includes(view)) {
    return <StudentManagementPage view={view === 'tp-cls-profiles' ? 'stu-profile' : 'stu-all'} user={user} onNavigate={onNavigate} />
  }
  if (['tp-cls-perf', 'tp-lrn-ai', 'tp-lrn-abacus', 'tp-lrn-vedic', 'tp-lrn-brain', 'tp-lrn-gk', 'tp-lrn-news', 'tp-lrn-writing', 'tp-lrn-reports'].includes(view)) {
    return <StudentManagementPage view="stu-progress" user={user} onNavigate={onNavigate} />
  }
  if (['tp-tt-my', 'tp-tt-class', 'tp-tt-subject', 'tp-tt-free', 'tp-tt-sub'].includes(view)) {
    const map = {
      'tp-tt-my': 'tt-my',
      'tp-tt-class': 'tt-class',
      'tp-tt-subject': 'tt-subject',
      'tp-tt-free': 'tt-my',
      'tp-tt-sub': 'tt-substitution',
    }
    return <TimetableManagementPage view={map[view] || 'tt-my'} user={user} onNavigate={onNavigate} />
  }
  if (view.startsWith('qz-')) {
    return <TeacherQuizMgmtPage view={view} onNavigate={onNavigate} />
  }
  if (view === 'tp-hw-create') {
    return <CreateHomeworkPage view={view} prefill={navPrefill} />
  }
  if (view === 'tp-hw-assign') {
    return <AssignHomeworkView />
  }
  if (view === 'tp-hw-mine') {
    return <MyHomeworkSuiteView />
  }
  if (view === 'tp-hw-pending' || view === 'tp-hw-subs' || view === 'tp-hw-eval') {
    return <PendingAndFeedbackView mode="pending" />
  }
  if (view === 'tp-hw-feedback') {
    return <PendingAndFeedbackView mode="feedback" />
  }
  if (view === 'tp-hw-reports') {
    return <HomeworkReportsView />
  }
  if (view.startsWith('tp-ex-')) {
    return <MarksPage user={user} />
  }
  if (view.startsWith('tp-com-') || view === 'tp-cls-ann') {
    return <CommunicationPage user={user} />
  }

  function loadAll() {
    api('/api/teacher-portal/overview').then(setOverview).catch(() => {})
    api('/api/teacher-assignments/my-dashboard').then(setResp).catch(() => {})
    api('/api/teacher-portal/syllabus').then((d) => setSyllabus(d.chapters || [])).catch(() => {})
    api('/api/teacher-portal/my-attendance').then(setMyAtt).catch(() => {})
    api('/api/teacher-portal/my-leaves').then((d) => setMyLeaves(d.leaves || [])).catch(() => {})
    api('/api/teacher-portal/materials').then((d) => setMaterials(d.materials || [])).catch(() => {})
    api('/api/teacher-portal/my-profile').then(setProfileData).catch(() => {})
  }

  useEffect(loadAll, [view])

  async function doCheckin(action) {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/teacher-portal/my-checkin', { method: 'POST', body: JSON.stringify({ action }) })
      setMsg(action === 'checkin' ? `Checked in at ${r.time}.` : `Checked out at ${r.time} (${r.working_minutes} mins worked).`)
      loadAll()
    } catch (e) { setErr(e.message) }
  }

  async function submitLeave(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/teacher-portal/my-leaves', { method: 'POST', body: JSON.stringify(leaveForm) })
      setMsg('Leave application submitted.')
      setLeaveForm({ ...leaveForm, reason: '' })
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function toggleSyllabus(chapterId, status) {
    setMsg(''); setErr('')
    try {
      await api('/api/teacher-portal/syllabus/toggle', { method: 'POST', body: JSON.stringify({ chapter_id: chapterId, status }) })
      setMsg(`Chapter marked as ${status}.`)
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function uploadMaterial(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/teacher-portal/materials', { method: 'POST', body: JSON.stringify(matForm) })
      setMsg('Study material uploaded and shared.')
      setMatForm({ ...matForm, title: '', description: '', external_url: '', file_id: null })
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handleMatFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const b64 = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] || '')
      r.readAsDataURL(file)
    })
    const up = await api('/api/files/upload', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, mime_type: file.type, entity_type: 'study_material', content_base64: b64 }),
    })
    setMatForm((f) => ({ ...f, file_id: up.file_id }))
    setMsg(`File attached securely: ${up.original_name}`)
  }

  async function changePassword(e) {
    e.preventDefault(); setMsg(''); setErr('')
    if (pwForm.new_password !== pwForm.confirm_password) {
      setErr('New passwords do not match.')
      return
    }
    try {
      const r = await api('/api/teacher-portal/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: pwForm.current_password, new_password: pwForm.new_password }),
      })
      setMsg(r.message || 'Password updated. Please sign in again if prompted.')
      setPwForm({ current_password: '', new_password: '', confirm_password: '' })
    } catch (e2) { setErr(e2.message) }
  }

  const c = overview.counts || {}

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* NOTIFICATIONS & PENDING TASKS */}
      {['tp-notif', 'tp-tasks'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="page-header">
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Bell size={22} /> {view === 'tp-notif' ? 'My Notifications' : 'Pending Tasks'}</h1>
            <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <Kpi label="Unread Notifications" value={c.unread_notifications || 0} color="#702C32" />
            <Kpi label="Pending Homework Reviews" value={c.pending_hw_evals || 0} color="#8a6d00" />
            <Kpi label="Unmarked Classes Today" value={c.unmarked_divisions_today || 0} color="#b71c1c" />
            <Kpi label="Student Leaves Pending" value={c.pending_leaves || 0} color="#1d4ed8" />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent Notifications</h3>
            <table>
              <thead><tr><th>Title</th><th>Message</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>
                {(overview.recent_notifications || []).map((n) => (
                  <tr key={n.id}>
                    <td><strong>{n.title}</strong></td>
                    <td style={{ fontSize: 12 }}>{n.body}</td>
                    <td style={{ fontSize: 11 }}>{n.created_at}</td>
                    <td><span className={`badge ${n.is_read ? 'badge-green' : 'badge-gold'}`}>{n.is_read ? 'Read' : 'Unread'}</span></td>
                  </tr>
                ))}
                {(overview.recent_notifications || []).length === 0 && <tr><td colSpan={4} className="muted">No notifications yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MY ASSIGNED CLASSES / MY CLASS (CLASS TEACHER) / MY SUBJECTS */}
      {['tp-cls-assigned', 'tp-cls-mine', 'tp-cls-act', 'tp-sub-assigned', 'tp-sub-classes'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="page-header"><h1>My Responsibilities &amp; Allocations</h1></div>
          {resp?.is_class_teacher && (
            <div className="card" style={{ borderLeft: '4px solid #702C32' }}>
              <h3 style={{ marginTop: 0 }}>Class Teacher (In-charge)</h3>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                {resp.class_teacher_of.map((ct) => (
                  <div key={ct.id} style={{ padding: 12, borderRadius: 10, background: 'rgba(112,44,50,0.06)', minWidth: 220 }}>
                    <strong>{ct.class_label}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>{ct.student_count} students · {ct.present_today}/{ct.marked_today} marked today</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Assigned Classes &amp; Subjects</h3>
            <table>
              <thead><tr><th>Class / Division</th><th>Subject</th><th>Students</th></tr></thead>
              <tbody>
                {(resp?.subject_assignments || []).map((sa) => (
                  <tr key={sa.id}><td><strong>{sa.class_label}</strong></td><td>{sa.subject_name}</td><td>{sa.student_count}</td></tr>
                ))}
                {(!resp?.subject_assignments || resp.subject_assignments.length === 0) && <tr><td colSpan={3} className="muted">No subject assignments found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CHAPTER MANAGEMENT & SYLLABUS PROGRESS */}
      {['tp-sub-chapters', 'tp-sub-syllabus'].includes(view) && (
        <div className="card">
          <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><BookOpen size={20} /> Chapters &amp; Syllabus Progress</h2>
          <table>
            <thead><tr><th>Standard</th><th>Subject</th><th>Chapter</th><th>Status</th><th>Update</th></tr></thead>
            <tbody>
              {syllabus.map((ch) => (
                <tr key={ch.id}>
                  <td>{ch.standard_label || '—'}</td>
                  <td>{ch.subject_name || '—'}</td>
                  <td><strong>{ch.title}</strong></td>
                  <td><span className={`badge ${ch.status === 'Completed' ? 'badge-green' : ch.status === 'In Progress' ? 'badge-gold' : 'badge-red'}`}>{ch.status}</span></td>
                  <td className="row-gap">
                    <button type="button" className="btn btn-sm" onClick={() => toggleSyllabus(ch.id, 'In Progress')}>In Progress</button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => toggleSyllabus(ch.id, 'Completed')}><CheckCircle2 size={12} /> Complete</button>
                  </td>
                </tr>
              ))}
              {syllabus.length === 0 && <tr><td colSpan={5} className="muted">No syllabus chapters configured yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* MY STAFF ATTENDANCE & CHECK IN / CHECK OUT */}
      {['tp-lv-att', 'tp-lv-checkin'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={20} /> Today’s Check-In / Check-Out ({myAtt.today})</h2>
            <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => doCheckin('checkin')}>Check In Now</button>
              <button type="button" className="btn btn-sm" onClick={() => doCheckin('checkout')}>Check Out Now</button>
              {myAtt.today_record && (
                <span className="muted" style={{ fontSize: 13 }}>
                  In: <strong>{myAtt.today_record.check_in_time || '—'}</strong> · Out: <strong>{myAtt.today_record.check_out_time || '—'}</strong> · Status: <strong>{myAtt.today_record.status}</strong>
                </span>
              )}
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Staff Attendance History</h3>
            <table>
              <thead><tr><th>Date</th><th>Check In</th><th>Check Out</th><th>Status</th><th>Remarks</th></tr></thead>
              <tbody>
                {(myAtt.records || []).map((r) => (
                  <tr key={r.id}><td>{r.date}</td><td>{r.check_in_time || '—'}</td><td>{r.check_out_time || '—'}</td><td>{r.status}</td><td>{r.remarks || '—'}</td></tr>
                ))}
                {(myAtt.records || []).length === 0 && <tr><td colSpan={5} className="muted">No personal attendance records yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* APPLY FOR LEAVE / MY LEAVES / HISTORY */}
      {['tp-lv-apply', 'tp-lv-mine', 'tp-lv-hist'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Apply for Staff Leave</h3>
            <form onSubmit={submitLeave} className="form-row">
              <input type="date" value={leaveForm.leave_date} onChange={(e) => setLeaveForm({ ...leaveForm, leave_date: e.target.value })} required />
              <input placeholder="Reason for leave *" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} required />
              <button className="btn btn-primary btn-sm">Submit Leave</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Leave Requests &amp; History</h3>
            <table>
              <thead><tr><th>Date</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {myLeaves.map((l) => (
                  <tr key={l.id}>
                    <td>{l.leave_date}</td>
                    <td>{l.reason}</td>
                    <td><span className={`badge ${l.status === 'Approved' ? 'badge-green' : l.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{l.status}</span></td>
                  </tr>
                ))}
                {myLeaves.length === 0 && <tr><td colSpan={3} className="muted">No leave applications yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STUDY MATERIALS */}
      {['tp-mat-upload', 'tp-mat-mine', 'tp-mat-textbook', 'tp-mat-notes', 'tp-mat-share', 'tp-sub-materials'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Upload size={18} /> Upload &amp; Share Study Material</h3>
            <form onSubmit={uploadMaterial} className="form-row">
              <input placeholder="Material title *" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} required />
              <select value={matForm.material_type} onChange={(e) => setMatForm({ ...matForm, material_type: e.target.value })}>
                <option>Notes</option><option>Worksheet</option><option>Textbook</option><option>Presentation</option><option>Video Link</option><option>Revision</option>
              </select>
              <select value={matForm.division_id} onChange={(e) => setMatForm({ ...matForm, division_id: e.target.value })}>
                <option value="">All Assigned Classes</option>
                {(resp?.subject_assignments || []).map((sa) => <option key={sa.id} value={sa.division_id}>{sa.class_label}</option>)}
              </select>
              <select value={matForm.subject_id} onChange={(e) => setMatForm({ ...matForm, subject_id: e.target.value })}>
                <option value="">Subject (optional)</option>
                {(resp?.subject_assignments || []).map((sa) => <option key={`s-${sa.id}`} value={sa.subject_id}>{sa.subject_name}</option>)}
              </select>
              <input placeholder="External link (optional)" value={matForm.external_url} onChange={(e) => setMatForm({ ...matForm, external_url: e.target.value })} />
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={handleMatFile} />
              <button className="btn btn-primary btn-sm"><FileText size={13} /> Save Material</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Uploaded Materials ({materials.length})</h3>
            <table>
              <thead><tr><th>Title</th><th>Type</th><th>Class / Subject</th><th>File</th><th>Date</th></tr></thead>
              <tbody>
                {materials.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.title}</strong></td>
                    <td>{m.material_type}</td>
                    <td>{m.class_label || 'All'} · {m.subject_name || '—'}</td>
                    <td>{m.file_name || m.external_url || '—'}</td>
                    <td style={{ fontSize: 11 }}>{m.created_at}</td>
                  </tr>
                ))}
                {materials.length === 0 && <tr><td colSpan={5} className="muted">No study materials uploaded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MY PROFILE */}
      {['tp-prof-personal', 'tp-prof-work', 'tp-prof-resp', 'tp-prof-class', 'tp-prof-subject', 'tp-prof-docs'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><User size={20} /> My Profile</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, fontSize: 13 }}>
              <div><strong>Name:</strong> {profileData.user?.full_name || user.full_name}</div>
              <div><strong>Email:</strong> {profileData.user?.email || user.email}</div>
              <div><strong>Phone:</strong> {profileData.user?.phone || '—'}</div>
              <div><strong>Employee ID:</strong> {profileData.user?.employee_id || '—'}</div>
              <div><strong>Department:</strong> {profileData.user?.department || '—'}</div>
              <div><strong>Designation:</strong> {profileData.user?.designation || 'Teacher'}</div>
              <div><strong>Qualification:</strong> {profileData.user?.qualification || '—'}</div>
              <div><strong>Joining Date:</strong> {profileData.user?.joining_date || '—'}</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Responsibilities</h3>
            <div style={{ fontSize: 13 }}>
              <div><strong>Class Teacher Of:</strong> {resp?.class_teacher_of?.length ? resp.class_teacher_of.map((c) => c.class_label).join(', ') : 'None assigned'}</div>
              <div style={{ marginTop: 6 }}><strong>Subject Teacher Of:</strong> {resp?.subject_assignments?.length ? resp.subject_assignments.map((s) => `${s.class_label} (${s.subject_name})`).join(' · ') : 'None assigned'}</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Documents &amp; Certificates</h3>
            <table>
              <thead><tr><th>Type</th><th>Cert No</th><th>Issued Date</th><th>Notes</th></tr></thead>
              <tbody>
                {(profileData.documents || []).map((d) => <tr key={d.id}><td>{d.cert_type}</td><td>{d.cert_no}</td><td>{d.issued_date}</td><td>{d.notes}</td></tr>)}
                {(profileData.documents || []).length === 0 && <tr><td colSpan={4} className="muted">No certificates uploaded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACCOUNT SETTINGS */}
      {['tp-set-pw', 'tp-set-sec', 'tp-set-logins'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={20} /> Change Password</h2>
            <form onSubmit={changePassword} style={{ display: 'grid', gap: 10, maxWidth: 420 }}>
              <input type="password" placeholder="Current password *" value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} required />
              <input type="password" placeholder="New password *" value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} required />
              <input type="password" placeholder="Confirm new password *" value={pwForm.confirm_password} onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })} required />
              <div className="row-gap">
                <button className="btn btn-primary btn-sm">Update Password</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={onLogout}><LogOut size={13} /> Logout</button>
              </div>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={18} /> Login &amp; Device Session History</h3>
            <table>
              <thead><tr><th>Device</th><th>IP Address</th><th>Signed In</th><th>Last Seen</th><th>Status</th></tr></thead>
              <tbody>
                {(profileData.sessions || []).map((s) => (
                  <tr key={s.id}>
                    <td>{s.device_label}</td>
                    <td>{s.ip_address || '—'}</td>
                    <td style={{ fontSize: 11 }}>{s.created_at}</td>
                    <td style={{ fontSize: 11 }}>{s.last_seen_at}</td>
                    <td><span className={`badge ${s.revoked_at ? 'badge-red' : 'badge-green'}`}>{s.revoked_at ? 'Revoked' : 'Active'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
