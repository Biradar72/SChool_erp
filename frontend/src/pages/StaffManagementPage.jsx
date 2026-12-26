import React, { useEffect, useState } from 'react'
import {
  Award,
  BarChart3,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Plus,
  Settings,
  Trash2,
  Users,
} from 'lucide-react'
import { api } from '../api.js'
import TeacherAssignmentsView from './TeacherAssignmentsView.jsx'

const TITLES = {
  'staff-all': 'All Staff',
  'staff-add': 'Add New Staff',
  'staff-teaching': 'Teaching Staff',
  'staff-nonteaching': 'Non-Teaching Staff',
  'staff-profiles': 'Staff Profiles',
  'staff-depts': 'Departments & Designations',
  'staff-attendance': 'Staff Attendance',
  'staff-leaves': 'Leave Management',
  'staff-workload': 'Staff Timetable & Workload',
  'staff-responsibilities': 'Staff Responsibilities',
  'staff-performance': 'Staff Performance',
  'staff-payroll': 'Salary & Payroll',
  'staff-slips': 'Salary Slips',
  'staff-appraisals': 'Staff Appraisals',
  'staff-docs': 'Staff Documents',
  'staff-certs': 'Certificates & Experience',
  'staff-reports': 'Staff Reports',
  'staff-settings': 'Staff Settings',
}

export default function StaffManagementPage({ view = 'staff-all', onNavigate }) {
  if (view.startsWith('staff-ta-')) {
    return <TeacherAssignmentsView view={view} />
  }
  const [staff, setStaff] = useState([])
  const [depts, setDepts] = useState([])
  const [responsibilities, setResponsibilities] = useState([])
  const [attendance, setAttendance] = useState([])
  const [attToday, setAttToday] = useState(null)
  const [attByDept, setAttByDept] = useState([])
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10))
  const [attSheet, setAttSheet] = useState([])
  const [attSearch, setAttSearch] = useState('')
  const [attDeptFilter, setAttDeptFilter] = useState('')
  const [attDesigFilter, setAttDesigFilter] = useState('')
  const [selectedStaffIds, setSelectedStaffIds] = useState([])
  const [checkinData, setCheckinData] = useState({ config: null, missing_checkouts: 0, rows: [] })
  const [checkinForm, setCheckinForm] = useState({ staff_user_id: '', check_in_time: '09:00', check_out_time: '', break_minutes: '30' })
  const [corrections, setCorrections] = useState([])
  const [corrForm, setCorrForm] = useState({
    staff_user_id: '', date: new Date().toISOString().slice(0, 10),
    new_status: 'Present', new_check_in: '09:00', new_check_out: '16:00', new_break_minutes: '30', reason: '',
  })
  const [leaves, setLeaves] = useState([])
  const [workload, setWorkload] = useState({ workload: [], slots: [] })
  const [appraisals, setAppraisals] = useState([])
  const [payroll, setPayroll] = useState([])
  const [docs, setDocs] = useState([])
  const [certs, setCerts] = useState([])
  const [reports, setReports] = useState(null)
  const [settings, setSettings] = useState({
    annual_leave_quota: '18',
    casual_leave_quota: '12',
    payroll_day_of_month: '1',
    working_days_per_month: '26',
  })
  const [selectedProfile, setSelectedProfile] = useState(null)

  const [newStaff, setNewStaff] = useState({
    full_name: '', email: '', phone: '', staff_category: 'Teaching',
    department: 'Academics', designation: '', employee_id: '', qualification: '',
    joining_date: new Date().toISOString().slice(0, 10), monthly_salary: '',
  })
  const [deptForm, setDeptForm] = useState({ name: '', description: '' })
  const [attForm, setAttForm] = useState({ staff_user_id: '', date: new Date().toISOString().slice(0, 10), status: 'Present' })
  const [respForm, setRespForm] = useState({ staff_user_id: '', title: '', scope: '' })
  const [apprForm, setApprForm] = useState({ staff_user_id: '', period: '2026-27', rating: 4, strengths: '', improvements: '' })
  const [payForm, setPayForm] = useState({ staff_user_id: '', month: new Date().toISOString().slice(0, 7), basic_salary: '', allowances: '0', deductions: '0' })
  const [certForm, setCertForm] = useState({ staff_user_id: '', cert_type: 'Experience Certificate', issued_date: new Date().toISOString().slice(0, 10), notes: '' })

  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadStaff() {
    api('/api/staff-mgmt').then((d) => setStaff(d.staff || [])).catch(() => { })
  }

  function loadAttendanceForDate(targetDate = attDate) {
    api(`/api/staff-mgmt/attendance/today?date=${targetDate}`).then((d) => setAttToday(d)).catch(() => { })
    api(`/api/staff-mgmt/attendance/by-department?date=${targetDate}`).then((d) => setAttByDept(d.departments || [])).catch(() => { })
    api(`/api/staff-mgmt/attendance/sheet?date=${targetDate}`)
      .then((d) => {
        setAttSheet(d.rows || [])
        setSelectedStaffIds([])
      })
      .catch(() => { })
    api(`/api/staff-mgmt/attendance/checkin-log?date=${targetDate}`)
      .then((d) => setCheckinData(d))
      .catch(() => { })
    api('/api/staff-mgmt/attendance/corrections')
      .then((d) => setCorrections(d.corrections || []))
      .catch(() => { })
    api('/api/extras/staff-attendance').then((d) => setAttendance(d.staff_attendance || [])).catch(() => { })
  }

  async function submitCorrection(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/attendance/corrections', {
        method: 'POST',
        body: JSON.stringify(corrForm),
      })
      setMsg(`Attendance correction recorded (${r.status}). Original record preserved in history.`)
      setCorrForm({ ...corrForm, reason: '' })
      loadAttendanceForDate(attDate)
    } catch (error) { setErr(error.message) }
  }

  async function reviewCorrection(id, status) {
    setMsg(''); setErr('')
    try {
      await api(`/api/staff-mgmt/attendance/corrections/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setMsg(`Correction ${status}.`)
      loadAttendanceForDate(attDate)
    } catch (error) { setErr(error.message) }
  }

  async function saveCheckin(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/attendance/checkin', {
        method: 'POST',
        body: JSON.stringify({ ...checkinForm, date: attDate }),
      })
      const hrs = Math.floor((r.working_minutes || 0) / 60)
      const mins = (r.working_minutes || 0) % 60
      setMsg(`Check-in/out saved (${hrs}h ${mins}m${r.is_late_arrival ? ' · Late Arrival' : ''}${r.is_early_departure ? ' · Early Departure' : ''}${r.missing_checkout ? ' · Missing Check-Out' : ''}).`)
      loadAttendanceForDate(attDate)
    } catch (error) { setErr(error.message) }
  }

  function updateSheetRow(uid, field, value) {
    setAttSheet((prev) => prev.map((r) => (r.staff_user_id === uid ? { ...r, [field]: value } : r)))
  }

  function applyBulkStatus(status) {
    if (selectedStaffIds.length === 0) {
      setErr('Select at least one staff member using the checkboxes first.')
      return
    }
    setErr('')
    setAttSheet((prev) =>
      prev.map((r) => {
        if (!selectedStaffIds.includes(r.staff_user_id)) return r
        // Never overwrite approved leave with Absent
        if (r.on_approved_leave && status === 'Absent') return r
        return { ...r, status }
      })
    )
    setMsg(`Set "${status}" for ${selectedStaffIds.length} selected staff. Click Save Attendance to persist.`)
  }

  async function saveBulkAttendance() {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({
          date: attDate,
          entries: attSheet.map((row) => ({
            staff_user_id: row.staff_user_id,
            status: row.status,
            remarks: row.remarks,
          })),
        }),
      })
      setMsg(`Saved attendance for ${r.saved} staff on ${r.date}.`)
      loadAttendanceForDate(attDate)
    } catch (error) { setErr(error.message) }
  }

  useEffect(() => {
    loadStaff()
    api('/api/staff-mgmt/departments').then((d) => setDepts(d.departments || [])).catch(() => { })
    api('/api/staff-mgmt/responsibilities').then((d) => setResponsibilities(d.responsibilities || [])).catch(() => { })
    loadAttendanceForDate(attDate)
    api('/api/extras/staff/leaves').then((d) => setLeaves(d.leaves || [])).catch(() => { })
    api('/api/staff-mgmt/timetable-workload').then((d) => setWorkload(d)).catch(() => { })
    api('/api/staff-mgmt/appraisals').then((d) => setAppraisals(d.appraisals || [])).catch(() => { })
    api('/api/staff-mgmt/payroll').then((d) => setPayroll(d.slips || [])).catch(() => { })
    api('/api/staff-mgmt/documents').then((d) => setDocs(d.documents || [])).catch(() => { })
    api('/api/staff-mgmt/certificates').then((d) => setCerts(d.certificates || [])).catch(() => { })
    api('/api/staff-mgmt/reports').then((d) => setReports(d.reports || null)).catch(() => { })
    api('/api/staff-mgmt/settings').then((d) => { if (d.settings) setSettings(d.settings) }).catch(() => { })
  }, [view])

  async function openProfile(id) {
    setErr('')
    try {
      const r = await api(`/api/staff-mgmt/${id}/profile`)
      setSelectedProfile(r)
    } catch (e) { setErr(e.message) }
  }

  async function submitStaff(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt', { method: 'POST', body: JSON.stringify(newStaff) })
      setMsg(`Added ${r.staff_category} staff: ${r.full_name} (${r.email})`)
      setNewStaff({
        full_name: '', email: '', phone: '', staff_category: 'Teaching',
        department: 'Academics', designation: '', employee_id: '', qualification: '',
        joining_date: new Date().toISOString().slice(0, 10), monthly_salary: '',
      })
      loadStaff()
    } catch (error) { setErr(error.message) }
  }

  async function submitDept(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/departments', { method: 'POST', body: JSON.stringify(deptForm) })
      setDepts(r.departments || []); setDeptForm({ name: '', description: '' }); setMsg('Department added.')
    } catch (error) { setErr(error.message) }
  }

  async function deleteDept(id) {
    try {
      const r = await api(`/api/staff-mgmt/departments/${id}`, { method: 'DELETE' })
      setDepts(r.departments || [])
    } catch (error) { setErr(error.message) }
  }

  async function submitAttendance(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/extras/staff-attendance', { method: 'POST', body: JSON.stringify(attForm) })
      setMsg('Staff attendance recorded.')
      api('/api/extras/staff-attendance').then((d) => setAttendance(d.staff_attendance || []))
      api('/api/staff-mgmt/attendance/today').then((d) => setAttToday(d)).catch(() => { })
    } catch (error) { setErr(error.message) }
  }

  async function reviewLeave(id, status) {
    setMsg(''); setErr('')
    try {
      await api(`/api/staff-mgmt/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setMsg(`Leave marked ${status}.`)
      api('/api/extras/staff/leaves').then((d) => setLeaves(d.leaves || []))
    } catch (error) { setErr(error.message) }
  }

  async function submitResp(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/staff-mgmt/responsibilities', { method: 'POST', body: JSON.stringify(respForm) })
      setRespForm({ staff_user_id: '', title: '', scope: '' }); setMsg('Responsibility assigned.')
      api('/api/staff-mgmt/responsibilities').then((d) => setResponsibilities(d.responsibilities || []))
    } catch (error) { setErr(error.message) }
  }

  async function submitAppraisal(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/staff-mgmt/appraisals', { method: 'POST', body: JSON.stringify(apprForm) })
      setApprForm({ staff_user_id: '', period: '2026-27', rating: 4, strengths: '', improvements: '' })
      setMsg('Appraisal saved.')
      api('/api/staff-mgmt/appraisals').then((d) => setAppraisals(d.appraisals || []))
    } catch (error) { setErr(error.message) }
  }

  async function submitPayroll(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/payroll', { method: 'POST', body: JSON.stringify(payForm) })
      setMsg(`Salary slip generated (Net ₹${r.net_salary}).`)
      api('/api/staff-mgmt/payroll').then((d) => setPayroll(d.slips || []))
    } catch (error) { setErr(error.message) }
  }

  async function markPaid(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/staff-mgmt/payroll/${id}/pay`, { method: 'PATCH' })
      setMsg('Salary slip marked Paid.')
      api('/api/staff-mgmt/payroll').then((d) => setPayroll(d.slips || []))
    } catch (error) { setErr(error.message) }
  }

  async function submitCert(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/staff-mgmt/certificates', { method: 'POST', body: JSON.stringify(certForm) })
      setMsg(`Issued certificate ${r.cert_no}.`)
      setCertForm({ staff_user_id: '', cert_type: 'Experience Certificate', issued_date: new Date().toISOString().slice(0, 10), notes: '' })
      api('/api/staff-mgmt/certificates').then((d) => setCerts(d.certificates || []))
    } catch (error) { setErr(error.message) }
  }

  async function saveSettings(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/staff-mgmt/settings', { method: 'PUT', body: JSON.stringify({ settings }) })
      setMsg('Staff settings saved.')
    } catch (error) { setErr(error.message) }
  }

  const filteredStaff =
    view === 'staff-teaching'
      ? staff.filter((s) => s.staff_category === 'Teaching')
      : view === 'staff-nonteaching'
        ? staff.filter((s) => s.staff_category === 'Non-Teaching')
        : staff

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={25} /> {TITLES[view] || 'Staff Management'}
          </h1>
          <div className="muted">Complete directory, operations, attendance, leave, workload, appraisals, payroll, documents &amp; certificates.</div>
        </div>
        {view !== 'staff-add' && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('staff-add')}>
            <Plus size={14} /> Add New Staff
          </button>
        )}
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* ALL / TEACHING / NON-TEACHING / PROFILES */}
      {['staff-all', 'staff-teaching', 'staff-nonteaching', 'staff-profiles'].includes(view) && (
        <>
          {selectedProfile && (
            <div className="card" style={{ marginBottom: 16, border: '2px solid var(--maroon)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>{selectedProfile.profile.full_name} — {selectedProfile.profile.designation}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setSelectedProfile(null)}>Close</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginTop: 10, fontSize: 13 }}>
                <div><strong>Category:</strong> {selectedProfile.profile.staff_category}</div>
                <div><strong>Department:</strong> {selectedProfile.profile.department}</div>
                <div><strong>Employee ID:</strong> {selectedProfile.profile.employee_id || '—'}</div>
                <div><strong>Email:</strong> {selectedProfile.profile.email}</div>
                <div><strong>Phone:</strong> {selectedProfile.profile.phone || '—'}</div>
                <div><strong>Qualification:</strong> {selectedProfile.profile.qualification || '—'}</div>
                <div><strong>Joining Date:</strong> {selectedProfile.profile.joining_date || '—'}</div>
                <div><strong>Monthly Salary:</strong> ₹{Number(selectedProfile.profile.monthly_salary || 0).toLocaleString('en-IN')}</div>
              </div>
              <div style={{ marginTop: 10, fontSize: 12 }} className="muted">
                Responsibilities: {selectedProfile.responsibilities.length} · Timetable slots: {selectedProfile.timetable.length} · Appraisals: {selectedProfile.appraisals.length} · Certificates: {selectedProfile.certificates.length}
              </div>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{TITLES[view]} ({filteredStaff.length})</h3>
            <table>
              <thead>
                <tr><th>Name</th><th>Category</th><th>Department</th><th>Designation</th><th>Qualification</th><th>Periods/Wk</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filteredStaff.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.email}{s.employee_id ? ` · ${s.employee_id}` : ''}</div></td>
                    <td><span className={`badge ${s.staff_category === 'Teaching' ? 'badge-blue' : 'badge-gold'}`}>{s.staff_category}</span></td>
                    <td>{s.department}</td>
                    <td>{s.designation}</td>
                    <td>{s.qualification || '—'}</td>
                    <td>{s.periods_per_week}</td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => openProfile(s.id)}>
                        <Eye size={13} /> Profile
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredStaff.length === 0 && (
                  <tr><td colSpan={7} className="muted">No staff records found in this category.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ADD NEW STAFF */}
      {view === 'staff-add' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Add New Staff Member</h3>
          <form onSubmit={submitStaff} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <input placeholder="Full Name *" value={newStaff.full_name} onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })} required />
            <input type="email" placeholder="Email Address *" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} required />
            <input placeholder="Mobile Number" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} />
            <select value={newStaff.staff_category} onChange={(e) => setNewStaff({ ...newStaff, staff_category: e.target.value })}>
              <option value="Teaching">Teaching Staff</option>
              <option value="Non-Teaching">Non-Teaching Staff</option>
            </select>
            <select value={newStaff.department} onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}>
              {depts.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
            </select>
            <input placeholder="Designation" value={newStaff.designation} onChange={(e) => setNewStaff({ ...newStaff, designation: e.target.value })} />
            <input placeholder="Employee ID (optional)" value={newStaff.employee_id} onChange={(e) => setNewStaff({ ...newStaff, employee_id: e.target.value })} />
            <input placeholder="Qualification (e.g. M.Sc B.Ed)" value={newStaff.qualification} onChange={(e) => setNewStaff({ ...newStaff, qualification: e.target.value })} />
            <input type="date" value={newStaff.joining_date} onChange={(e) => setNewStaff({ ...newStaff, joining_date: e.target.value })} />
            <input type="number" placeholder="Monthly Salary (₹)" value={newStaff.monthly_salary} onChange={(e) => setNewStaff({ ...newStaff, monthly_salary: e.target.value })} />
            <button className="btn btn-primary">Save Staff Member</button>
          </form>
        </div>
      )}

      {/* DEPARTMENTS & DESIGNATIONS */}
      {view === 'staff-depts' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Add Department</h3>
            <form onSubmit={submitDept} className="form-row">
              <input placeholder="Department Name" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required />
              <input placeholder="Description" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
              <button className="btn btn-primary">Add Department</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Configured Departments ({depts.length})</h3>
            <table>
              <thead><tr><th>Department</th><th>Description</th><th>Action</th></tr></thead>
              <tbody>
                {depts.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.description}</td>
                    <td><button type="button" className="btn btn-danger btn-sm" onClick={() => deleteDept(d.id)}><Trash2 size={13} /> Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STAFF ATTENDANCE */}
      {view === 'staff-attendance' && (() => {
        const desigOptions = [...new Set(attSheet.map((r) => r.designation).filter(Boolean))].sort()
        const filteredSheet = attSheet.filter((r) => {
          const q = attSearch.trim().toLowerCase()
          const matchQ = !q || r.full_name.toLowerCase().includes(q) || (r.employee_id || '').toLowerCase().includes(q)
          const matchD = !attDeptFilter || r.department === attDeptFilter
          const matchG = !attDesigFilter || r.designation === attDesigFilter
          return matchQ && matchD && matchG
        })
        const allFilteredSelected = filteredSheet.length > 0 && filteredSheet.every((r) => selectedStaffIds.includes(r.staff_user_id))
        return (
          <div style={{ display: 'grid', gap: 16 }}>
            {attToday && (
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ margin: 0 }}>Staff Attendance – {attToday.date}</h3>
                  <span className="badge badge-blue">Live from Database</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
                  <div style={{ background: 'rgba(112,44,50,0.06)', padding: 12, borderRadius: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#60402F' }}>{attToday.total_staff}</div>
                    <div className="muted" style={{ fontSize: 12 }}>Total Staff</div>
                  </div>
                  <div style={{ background: 'rgba(27,94,32,0.08)', padding: 12, borderRadius: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#1b5e20' }}>{attToday.present}</div>
                    <div className="muted" style={{ fontSize: 12 }}>Present</div>
                  </div>
                  <div style={{ background: 'rgba(183,28,28,0.08)', padding: 12, borderRadius: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#b71c1c' }}>{attToday.absent}</div>
                    <div className="muted" style={{ fontSize: 12 }}>Absent</div>
                  </div>
                  <div style={{ background: 'rgba(138,109,0,0.1)', padding: 12, borderRadius: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#8a6d00' }}>{attToday.on_leave}</div>
                    <div className="muted" style={{ fontSize: 12 }}>On Leave</div>
                  </div>
                </div>

                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <strong>Attendance Percentage</strong>
                    <strong style={{ color: '#702C32' }}>{attToday.attendance_pct}%</strong>
                  </div>
                  <div style={{ height: 10, borderRadius: 99, background: 'rgba(112,44,50,0.14)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${attToday.attendance_pct}%`, background: '#702C32', borderRadius: 99 }} />
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#60402F' }}>Today&apos;s Attendance Status</div>
                  <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                    <span className="badge badge-green">Present: {attToday.present}</span>
                    <span className="badge badge-red">Absent: {attToday.absent}</span>
                    <span className="badge badge-gold">Late Arrival: {attToday.late_arrival}</span>
                    <span className="badge badge-blue">Half Day: {attToday.half_day}</span>
                    <span className="badge badge-gold">On Leave: {attToday.on_leave}</span>
                    <span className="badge badge-blue">Holiday: {attToday.holiday}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>Department-Wise Attendance ({attDate})</h3>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('staff-depts')}>
                  Manage / Add Departments
                </button>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr><th>Department</th><th>Total</th><th>Present</th><th>Absent</th><th>Late</th><th>Half Day</th><th>On Leave</th><th>Attendance %</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {attByDept.map((d) => (
                      <tr key={d.department}>
                        <td><strong>{d.department}</strong></td>
                        <td>{d.total_staff}</td>
                        <td>{d.present}</td>
                        <td>{d.absent}</td>
                        <td>{d.late}</td>
                        <td>{d.half_day}</td>
                        <td>{d.on_leave}</td>
                        <td><span className={`badge ${d.total_staff === 0 ? 'badge-blue' : d.attendance_pct >= 80 ? 'badge-green' : 'badge-gold'}`}>{d.total_staff === 0 ? '—' : `${d.attendance_pct}%`}</span></td>
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => setAttDeptFilter(d.department)}>
                            Filter Sheet
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>Mark Staff Attendance (Bulk Sheet)</h3>
                <button type="button" className="btn btn-primary" onClick={saveBulkAttendance}>
                  Save Attendance for {attDate}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 12 }}>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="muted" style={{ fontSize: 11 }}>Attendance Date</span>
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => { setAttDate(e.target.value); loadAttendanceForDate(e.target.value) }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="muted" style={{ fontSize: 11 }}>Search Name or Employee ID</span>
                  <input
                    placeholder="e.g. Rajesh or EMP-101"
                    value={attSearch}
                    onChange={(e) => setAttSearch(e.target.value)}
                  />
                </label>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="muted" style={{ fontSize: 11 }}>Department</span>
                  <select value={attDeptFilter} onChange={(e) => setAttDeptFilter(e.target.value)}>
                    <option value="">All Departments</option>
                    {depts.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="muted" style={{ fontSize: 11 }}>Designation</span>
                  <select value={attDesigFilter} onChange={(e) => setAttDesigFilter(e.target.value)}>
                    <option value="">All Designations</option>
                    {desigOptions.map((dg) => <option key={dg} value={dg}>{dg}</option>)}
                  </select>
                </label>
              </div>

              <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
                <span className="muted" style={{ fontSize: 12 }}>Bulk mark selected ({selectedStaffIds.length}):</span>
                <button type="button" className="btn btn-sm" onClick={() => applyBulkStatus('Present')}>Present</button>
                <button type="button" className="btn btn-sm" onClick={() => applyBulkStatus('Absent')}>Absent</button>
                <button type="button" className="btn btn-sm" onClick={() => applyBulkStatus('Late')}>Late</button>
                <button type="button" className="btn btn-sm" onClick={() => applyBulkStatus('Half Day')}>Half Day</button>
                <button type="button" className="btn btn-sm" onClick={() => applyBulkStatus('On Leave')}>On Leave</button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 32 }}>
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedStaffIds(filteredSheet.map((r) => r.staff_user_id))
                            else setSelectedStaffIds([])
                          }}
                          aria-label="Select all filtered staff"
                        />
                      </th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Status</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSheet.map((row) => (
                      <tr key={row.staff_user_id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedStaffIds.includes(row.staff_user_id)}
                            onChange={() =>
                              setSelectedStaffIds((prev) =>
                                prev.includes(row.staff_user_id)
                                  ? prev.filter((x) => x !== row.staff_user_id)
                                  : [...prev, row.staff_user_id]
                              )
                            }
                          />
                        </td>
                        <td>
                          <strong>{row.full_name}</strong>
                          <div className="muted" style={{ fontSize: 11 }}>{row.employee_id || row.email}</div>
                          {row.on_approved_leave && (
                            <span className="badge badge-gold" style={{ marginTop: 2 }}>Approved Leave</span>
                          )}
                        </td>
                        <td>{row.department}</td>
                        <td>{row.designation}</td>
                        <td>
                          <select
                            value={row.status}
                            disabled={row.on_approved_leave}
                            onChange={(e) => updateSheetRow(row.staff_user_id, 'status', e.target.value)}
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
                            value={row.remarks}
                            onChange={(e) => updateSheetRow(row.staff_user_id, 'remarks', e.target.value)}
                            style={{ minWidth: 180 }}
                          />
                        </td>
                      </tr>
                    ))}
                    {filteredSheet.length === 0 && (
                      <tr><td colSpan={6} className="muted">No staff match the current search/filter.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>Check-In &amp; Check-Out (Biometric-Ready)</h3>
                <span className="badge badge-gold">
                  Biometric Hardware: {checkinData.config?.biometric_mode === 'active' ? 'Online' : 'Standby (Manual Mode Active)'}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                Shift: {checkinData.config?.shift_start_time || '09:00'} – {checkinData.config?.shift_end_time || '16:00'} · Grace: {checkinData.config?.late_grace_minutes ?? 10} min · Biometric webhook ready at <code>POST /api/staff-mgmt/biometric/punch</code>.
              </div>
              {checkinData.missing_checkouts > 0 && (
                <div className="alert alert-error" style={{ marginBottom: 10 }}>
                  <strong>Missing Check-Out Alert:</strong> {checkinData.missing_checkouts} staff member(s) checked in on {attDate} without a check-out time.
                </div>
              )}
              <form onSubmit={saveCheckin} className="form-row" style={{ marginBottom: 12 }}>
                <select value={checkinForm.staff_user_id} onChange={(e) => setCheckinForm({ ...checkinForm, staff_user_id: e.target.value })} required>
                  <option value="">Select Staff</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
                <input type="time" value={checkinForm.check_in_time} onChange={(e) => setCheckinForm({ ...checkinForm, check_in_time: e.target.value })} title="Check-in time" />
                <input type="time" value={checkinForm.check_out_time} onChange={(e) => setCheckinForm({ ...checkinForm, check_out_time: e.target.value })} title="Check-out time" />
                <input type="number" min="0" max="240" placeholder="Break (min)" value={checkinForm.break_minutes} onChange={(e) => setCheckinForm({ ...checkinForm, break_minutes: e.target.value })} style={{ width: 110 }} />
                <button className="btn btn-primary">Save Check-In / Out</button>
              </form>
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr><th>Staff</th><th>Check-In</th><th>Check-Out</th><th>Break</th><th>Working Hours</th><th>Flags / Alerts</th><th>Source</th></tr>
                  </thead>
                  <tbody>
                    {(checkinData.rows || []).map((r) => (
                      <tr key={r.staff_user_id}>
                        <td><strong>{r.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{r.employee_id || r.department}</div></td>
                        <td>{r.check_in_time || '—'}</td>
                        <td>{r.check_out_time || '—'}</td>
                        <td>{r.break_minutes ? `${r.break_minutes}m` : '—'}</td>
                        <td><strong>{r.working_hours_label}</strong></td>
                        <td>
                          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                            {r.missing_checkout && <span className="badge badge-red">Incomplete</span>}
                            {r.is_late_arrival === 1 && <span className="badge badge-gold">Late</span>}
                            {r.is_early_departure === 1 && <span className="badge badge-gold">Early Departure</span>}
                            {!r.is_late_arrival && !r.is_early_departure && !r.missing_checkout && (r.check_in_time ? <span className="badge badge-green">Present</span> : <span className="muted">—</span>)}
                          </div>
                        </td>
                        <td><span className="badge badge-blue">{r.source}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Attendance Corrections &amp; Immutable History</h3>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                Original records are never silently overwritten. Every correction saves a permanent before/after snapshot with reason and approval status.
              </div>
              <form onSubmit={submitCorrection} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 14 }}>
                <select value={corrForm.staff_user_id} onChange={(e) => setCorrForm({ ...corrForm, staff_user_id: e.target.value })} required>
                  <option value="">Select Staff</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
                <input type="date" value={corrForm.date} onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })} required />
                <select value={corrForm.new_status} onChange={(e) => setCorrForm({ ...corrForm, new_status: e.target.value })}>
                  <option>Present</option><option>Absent</option><option>Late</option><option>Half Day</option><option>On Leave</option>
                </select>
                <input type="time" value={corrForm.new_check_in} onChange={(e) => setCorrForm({ ...corrForm, new_check_in: e.target.value })} title="New Check-In" />
                <input type="time" value={corrForm.new_check_out} onChange={(e) => setCorrForm({ ...corrForm, new_check_out: e.target.value })} title="New Check-Out" />
                <input type="number" min="0" max="240" value={corrForm.new_break_minutes} onChange={(e) => setCorrForm({ ...corrForm, new_break_minutes: e.target.value })} placeholder="Break (m)" />
                <input value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="Correction reason *" required />
                <button className="btn btn-primary">Submit Correction</button>
              </form>
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr><th>Staff / Date</th><th>Original</th><th>Updated</th><th>Reason</th><th>Status</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {corrections.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.staff_name}</strong><div className="muted" style={{ fontSize: 11 }}>{c.date}</div></td>
                        <td style={{ fontSize: 12 }}>
                          <div>{c.orig_status}</div>
                          <div className="muted">{c.orig_check_in || '—'} – {c.orig_check_out || '—'}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          <div><strong>{c.new_status}</strong></div>
                          <div className="muted">{c.new_check_in || '—'} – {c.new_check_out || '—'}</div>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {c.reason}
                          <div className="muted" style={{ fontSize: 11 }}>By: {c.requested_by_name || '—'}{c.reviewed_by_name ? ` · Reviewed: ${c.reviewed_by_name}` : ''}</div>
                        </td>
                        <td><span className={`badge ${c.status === 'Approved' ? 'badge-green' : c.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{c.status}</span></td>
                        <td>
                          {c.status === 'Pending' && (
                            <div className="row-gap">
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => reviewCorrection(c.id, 'Approved')}>Approve</button>
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => reviewCorrection(c.id, 'Rejected')}>Reject</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {corrections.length === 0 && <tr><td colSpan={6} className="muted">No attendance corrections recorded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Attendance History</h3>
              <table>
                <thead><tr><th>Date</th><th>Staff</th><th>Role</th><th>Status</th><th>Remarks</th></tr></thead>
                <tbody>
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td>{a.date}</td>
                      <td><strong>{a.full_name}</strong></td>
                      <td>{a.role_name}</td>
                      <td><span className="badge badge-blue">{a.status}</span></td>
                      <td style={{ fontSize: 12 }}>{a.remarks || '—'}</td>
                    </tr>
                  ))}
                  {attendance.length === 0 && <tr><td colSpan={5} className="muted">No staff attendance marked yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )
      })()}

      {/* LEAVE MANAGEMENT */}
      {view === 'staff-leaves' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Staff Leave Applications</h3>
          <table>
            <thead><tr><th>Staff</th><th>Date</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {leaves.map((l) => (
                <tr key={l.id}>
                  <td><strong>{l.full_name}</strong></td><td>{l.leave_date}</td><td>{l.reason}</td>
                  <td><span className={`badge ${l.status === 'Approved' ? 'badge-green' : l.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{l.status}</span></td>
                  <td>
                    {l.status === 'Pending' && (
                      <div className="row-gap">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => reviewLeave(l.id, 'Approved')}>Approve</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => reviewLeave(l.id, 'Rejected')}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {leaves.length === 0 && <tr><td colSpan={5} className="muted">No leave applications yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* TIMETABLE & WORKLOAD */}
      {view === 'staff-workload' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Calendar size={18} /> Weekly Teacher Workload</h3>
            <table>
              <thead><tr><th>Teacher</th><th>Periods / Week</th></tr></thead>
              <tbody>
                {(workload.workload || []).map((w) => (
                  <tr key={w.id}><td><strong>{w.full_name}</strong></td><td>{w.periods_per_week}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Assigned Timetable Slots</h3>
            <table>
              <thead><tr><th>Teacher</th><th>Day</th><th>Time</th><th>Class</th><th>Subject</th></tr></thead>
              <tbody>
                {(workload.slots || []).map((s) => (
                  <tr key={s.id}><td>{s.teacher_name}</td><td>{s.day_of_week}</td><td>{s.start_time}–{s.end_time}</td><td>{s.class_label}</td><td>{s.subject}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RESPONSIBILITIES */}
      {view === 'staff-responsibilities' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Briefcase size={18} /> Assign Responsibility</h3>
            <form onSubmit={submitResp} className="form-row">
              <select value={respForm.staff_user_id} onChange={(e) => setRespForm({ ...respForm, staff_user_id: e.target.value })} required>
                <option value="">Select Staff</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
              <input placeholder="Responsibility Title" value={respForm.title} onChange={(e) => setRespForm({ ...respForm, title: e.target.value })} required />
              <input placeholder="Scope (e.g. Std 6-10)" value={respForm.scope} onChange={(e) => setRespForm({ ...respForm, scope: e.target.value })} />
              <button className="btn btn-primary">Assign</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Assigned Responsibilities</h3>
            <table>
              <thead><tr><th>Staff</th><th>Title</th><th>Scope</th><th>Assigned At</th></tr></thead>
              <tbody>
                {responsibilities.map((r) => (
                  <tr key={r.id}><td><strong>{r.full_name}</strong></td><td>{r.title}</td><td>{r.scope || '—'}</td><td style={{ fontSize: 12 }}>{r.assigned_at}</td></tr>
                ))}
                {responsibilities.length === 0 && <tr><td colSpan={4} className="muted">No responsibilities assigned yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PERFORMANCE & APPRAISALS */}
      {(view === 'staff-performance' || view === 'staff-appraisals') && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Record Performance Appraisal</h3>
            <form onSubmit={submitAppraisal} className="form-row">
              <select value={apprForm.staff_user_id} onChange={(e) => setApprForm({ ...apprForm, staff_user_id: e.target.value })} required>
                <option value="">Select Staff</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
              <input placeholder="Period (e.g. 2026-27)" value={apprForm.period} onChange={(e) => setApprForm({ ...apprForm, period: e.target.value })} />
              <select value={apprForm.rating} onChange={(e) => setApprForm({ ...apprForm, rating: Number(e.target.value) })}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
              </select>
              <input placeholder="Strengths" value={apprForm.strengths} onChange={(e) => setApprForm({ ...apprForm, strengths: e.target.value })} />
              <input placeholder="Areas to improve" value={apprForm.improvements} onChange={(e) => setApprForm({ ...apprForm, improvements: e.target.value })} />
              <button className="btn btn-primary">Save Appraisal</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Appraisal History</h3>
            <table>
              <thead><tr><th>Staff</th><th>Period</th><th>Rating</th><th>Strengths</th><th>Improvements</th></tr></thead>
              <tbody>
                {appraisals.map((a) => (
                  <tr key={a.id}><td><strong>{a.full_name}</strong></td><td>{a.period}</td><td><span className="badge badge-green">{a.rating}/5</span></td><td>{a.strengths || '—'}</td><td>{a.improvements || '—'}</td></tr>
                ))}
                {appraisals.length === 0 && <tr><td colSpan={5} className="muted">No appraisals recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SALARY, PAYROLL & SLIPS */}
      {(view === 'staff-payroll' || view === 'staff-slips') && (
        <div style={{ display: 'grid', gap: 16 }}>
          {view === 'staff-payroll' && (
            <div className="card">
              <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><CreditCard size={18} /> Generate Salary Slip</h3>
              <form onSubmit={submitPayroll} className="form-row">
                <select value={payForm.staff_user_id} onChange={(e) => setPayForm({ ...payForm, staff_user_id: e.target.value })} required>
                  <option value="">Select Staff</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
                <input type="month" value={payForm.month} onChange={(e) => setPayForm({ ...payForm, month: e.target.value })} required />
                <input type="number" placeholder="Basic (₹)" value={payForm.basic_salary} onChange={(e) => setPayForm({ ...payForm, basic_salary: e.target.value })} required />
                <input type="number" placeholder="Allowances (₹)" value={payForm.allowances} onChange={(e) => setPayForm({ ...payForm, allowances: e.target.value })} />
                <input type="number" placeholder="Deductions (₹)" value={payForm.deductions} onChange={(e) => setPayForm({ ...payForm, deductions: e.target.value })} />
                <button className="btn btn-primary">Generate Slip</button>
              </form>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Salary Slips ({payroll.length})</h3>
            <table>
              <thead><tr><th>Staff</th><th>Month</th><th>Basic</th><th>Allowances</th><th>Deductions</th><th>Net Salary</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {payroll.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{p.designation}</div></td>
                    <td>{p.month}</td>
                    <td>₹{Number(p.basic_salary).toLocaleString('en-IN')}</td>
                    <td>₹{Number(p.allowances).toLocaleString('en-IN')}</td>
                    <td>₹{Number(p.deductions).toLocaleString('en-IN')}</td>
                    <td><strong>₹{Number(p.net_salary).toLocaleString('en-IN')}</strong></td>
                    <td><span className={`badge ${p.status === 'Paid' ? 'badge-green' : 'badge-gold'}`}>{p.status}</span></td>
                    <td>{p.status !== 'Paid' && <button type="button" className="btn btn-sm btn-primary" onClick={() => markPaid(p.id)}><CheckCircle2 size={13} /> Mark Paid</button>}</td>
                  </tr>
                ))}
                {payroll.length === 0 && <tr><td colSpan={8} className="muted">No salary slips generated yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STAFF DOCUMENTS */}
      {view === 'staff-docs' && (
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><FileText size={18} /> Staff Documents</h3>
          <table>
            <thead><tr><th>File Name</th><th>Type</th><th>Size</th><th>Uploaded</th></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}><td>{d.original_name}</td><td>{d.mime_type}</td><td>{Math.round((d.size_bytes || 0) / 1024)} KB</td><td style={{ fontSize: 12 }}>{d.created_at}</td></tr>
              ))}
              {docs.length === 0 && <tr><td colSpan={4} className="muted">No staff documents uploaded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* CERTIFICATES & EXPERIENCE */}
      {view === 'staff-certs' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Award size={18} /> Issue Staff Certificate</h3>
            <form onSubmit={submitCert} className="form-row">
              <select value={certForm.staff_user_id} onChange={(e) => setCertForm({ ...certForm, staff_user_id: e.target.value })} required>
                <option value="">Select Staff</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
              <select value={certForm.cert_type} onChange={(e) => setCertForm({ ...certForm, cert_type: e.target.value })}>
                <option>Experience Certificate</option>
                <option>Relieving Letter</option>
                <option>Service Certificate</option>
                <option>Appreciation Certificate</option>
              </select>
              <input type="date" value={certForm.issued_date} onChange={(e) => setCertForm({ ...certForm, issued_date: e.target.value })} required />
              <input placeholder="Notes" value={certForm.notes} onChange={(e) => setCertForm({ ...certForm, notes: e.target.value })} />
              <button className="btn btn-primary">Issue Certificate</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Issued Certificates ({certs.length})</h3>
            <table>
              <thead><tr><th>Cert No</th><th>Staff</th><th>Type</th><th>Issued Date</th><th>Notes</th></tr></thead>
              <tbody>
                {certs.map((c) => (
                  <tr key={c.id}><td><code>{c.cert_no}</code></td><td><strong>{c.full_name}</strong></td><td>{c.cert_type}</td><td>{c.issued_date}</td><td>{c.notes || '—'}</td></tr>
                ))}
                {certs.length === 0 && <tr><td colSpan={5} className="muted">No staff certificates issued yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STAFF REPORTS */}
      {view === 'staff-reports' && reports && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Total Staff</div><div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{reports.total_staff}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Teaching Staff</div><div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{reports.teaching_staff}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Non-Teaching Staff</div><div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{reports.non_teaching_staff}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Departments</div><div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{reports.departments}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Pending Leaves</div><div style={{ fontSize: 28, fontWeight: 800, color: '#702C32' }}>{reports.pending_leaves}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Avg. Appraisal</div><div style={{ fontSize: 28, fontWeight: 800, color: '#1b5e20' }}>{reports.avg_appraisal_rating}/5</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Payroll Paid</div><div style={{ fontSize: 22, fontWeight: 800, color: '#1b5e20' }}>₹{Number(reports.payroll_paid).toLocaleString('en-IN')}</div></div>
          <div className="card"><div className="muted" style={{ fontSize: 12 }}>Payroll Pending</div><div style={{ fontSize: 22, fontWeight: 800, color: '#702C32' }}>₹{Number(reports.payroll_pending).toLocaleString('en-IN')}</div></div>
        </div>
      )}

      {/* STAFF SETTINGS */}
      {view === 'staff-settings' && (
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Settings size={18} /> Staff Settings</h3>
          <form onSubmit={saveSettings} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
            <label><div className="muted" style={{ fontSize: 12 }}>Annual Leave Quota (days)</div><input type="number" value={settings.annual_leave_quota} onChange={(e) => setSettings({ ...settings, annual_leave_quota: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Casual Leave Quota (days)</div><input type="number" value={settings.casual_leave_quota} onChange={(e) => setSettings({ ...settings, casual_leave_quota: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Payroll Day of Month</div><input type="number" min="1" max="28" value={settings.payroll_day_of_month} onChange={(e) => setSettings({ ...settings, payroll_day_of_month: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Working Days per Month</div><input type="number" min="1" max="31" value={settings.working_days_per_month} onChange={(e) => setSettings({ ...settings, working_days_per_month: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Shift Start Time (for Late Arrival detection)</div><input type="time" value={settings.shift_start_time || '09:00'} onChange={(e) => setSettings({ ...settings, shift_start_time: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Shift End Time (for Early Departure detection)</div><input type="time" value={settings.shift_end_time || '16:00'} onChange={(e) => setSettings({ ...settings, shift_end_time: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Late Arrival Grace Minutes</div><input type="number" min="0" max="60" value={settings.late_grace_minutes || '10'} onChange={(e) => setSettings({ ...settings, late_grace_minutes: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Biometric Hardware Mode</div>
              <select value={settings.biometric_mode || 'standby'} onChange={(e) => setSettings({ ...settings, biometric_mode: e.target.value })} style={{ width: '100%' }}>
                <option value="standby">Standby (Temporary Manual Mode)</option>
                <option value="active">Active (Biometric Device Webhook)</option>
              </select>
            </label>
            <button className="btn btn-primary">Save Staff Settings</button>
          </form>
        </div>
      )}
    </div>
  )
}
