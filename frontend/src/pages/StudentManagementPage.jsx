import React, { useEffect, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Download, FileText, Printer, RefreshCw, UserPlus, Users } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api.js'

const TITLES = {
  'stu-dashboard': 'Students Dashboard',
  'stu-all': 'All Students',
  'stu-add': 'Add New Student',
  'stu-profile': 'Student Profile',
  'stu-parents': 'Parent / Guardian Details',
  'stu-assign': 'Assign Class & Division',
  'stu-promote': 'Student Promotion',
  'stu-docs': 'Student Documents',
  'stu-io': 'Import / Export Students',
  'stu-progress': 'Student Attendance & Academic Progress',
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

export default function StudentManagementPage({ view = 'stu-dashboard', user, onNavigate }) {
  const isAdmin = user?.role === 'Admin'
  const [meta, setMeta] = useState({ academic_years: [], standards: [], divisions: [], mediums: [], streams: [], languages: [], parents: [] })
  const [dash, setDash] = useState({ kpis: {}, by_standard: [], by_medium: [] })
  const [students, setStudents] = useState([])
  const [parents, setParents] = useState([])
  const [docs, setDocs] = useState([])
  const [promoLog, setPromoLog] = useState([])
  const [progressRows, setProgressRows] = useState([])

  // Filters
  const [filterStd, setFilterStd] = useState('')
  const [filterDiv, setFilterDiv] = useState('')
  const [filterMed, setFilterMed] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [search, setSearch] = useState('')

  // Selected profile
  const [profileId, setProfileId] = useState('')
  const [profile, setProfile] = useState(null)
  const [profileTab, setProfileTab] = useState('personal')

  // Forms
  const [addForm, setAddForm] = useState({
    full_name: '', reg_no: '', dob: '', gender: 'Male', blood_group: '', nationality: 'Indian',
    religion: '', caste_category: '', apaar_id: '', udise_pen: '', aadhaar_last4: '', medical_notes: '',
    address: '', emergency_contact: '', previous_school: '', admission_date: new Date().toISOString().slice(0, 10),
    academic_year_id: '', division_id: '', medium_id: '1', preferred_language_id: '1', stream_id: '', roll_no: '',
    existing_parent_id: '', parent_name: '', parent_email: '', parent_phone: '', guardian_relation: 'Parent',
    photo_file_id: null,
  })
  const [linkForm, setLinkForm] = useState({ parent_user_id: '', student_id: '', relationship: 'Parent' })
  const [assignForm, setAssignForm] = useState({ student_id: '', division_id: '', roll_no: '', remarks: '' })
  const [promoForm, setPromoForm] = useState({ student_ids: [], to_academic_year_id: '', to_division_id: '', remarks: 'Annual promotion' })
  const [promoPreview, setPromoPreview] = useState(false)
  const [docForm, setDocForm] = useState({ student_id: '', doc_type: 'Birth Certificate', doc_name: '', file_id: null, notes: '' })
  const [csv, setCsv] = useState('reg_no,full_name,dob,std,div\nSSA-2026-102,Riya Deshmukh,2015-08-19,6,A')

  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll() {
    api('/api/student-mgmt/meta').then((m) => {
      setMeta(m)
      if (!addForm.division_id && m.divisions?.[0]) setAddForm((f) => ({ ...f, division_id: String(m.divisions[0].id) }))
      if (!addForm.academic_year_id && m.academic_years?.[0]) setAddForm((f) => ({ ...f, academic_year_id: String(m.academic_years[0].id) }))
    }).catch(() => {})
    api('/api/student-mgmt/dashboard').then(setDash).catch(() => {})
    const q = new URLSearchParams()
    if (filterStatus) q.set('status', filterStatus)
    if (filterStd) q.set('standard_id', filterStd)
    if (filterDiv) q.set('division_id', filterDiv)
    if (filterMed) q.set('medium_id', filterMed)
    if (search.trim()) q.set('search', search.trim())
    api(`/api/student-mgmt/students?${q.toString()}`).then((d) => {
      setStudents(d.students || [])
      if (!profileId && d.students?.[0]) setProfileId(String(d.students[0].id))
    }).catch(() => {})
    api('/api/student-mgmt/parents').then((d) => setParents(d.parents || [])).catch(() => {})
    api('/api/student-mgmt/documents').then((d) => setDocs(d.documents || [])).catch(() => {})
    api('/api/student-mgmt/promotions-log').then((d) => setPromoLog(d.history || [])).catch(() => {})
    api('/api/student-mgmt/progress-overview').then((d) => setProgressRows(d.students || [])).catch(() => {})
  }

  useEffect(loadAll, [view, filterStatus, filterStd, filterDiv, filterMed])

  useEffect(() => {
    if (view === 'stu-profile' && profileId) {
      api(`/api/student-mgmt/students/${profileId}/profile`).then(setProfile).catch((e) => setErr(e.message))
    }
  }, [view, profileId])

  async function uploadSecureFile(file, entityType) {
    const b64 = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] || '')
      r.readAsDataURL(file)
    })
    return api('/api/files/upload', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, mime_type: file.type, entity_type: entityType, content_base64: b64 }),
    })
  }

  async function handleAddStudent(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/student-mgmt/students', { method: 'POST', body: JSON.stringify(addForm) })
      setMsg(`Student registered: ${r.reg_no}${r.linked_parent_id ? ' (Parent account linked)' : ''}`)
      setAddForm((f) => ({ ...f, full_name: '', reg_no: '', dob: '', apaar_id: '', udise_pen: '', aadhaar_last4: '', parent_name: '', parent_email: '', parent_phone: '', photo_file_id: null }))
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handleLinkParent(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/student-mgmt/parents/link', { method: 'POST', body: JSON.stringify(linkForm) })
      setMsg('Child linked to parent account.')
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handleAssignClass(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/student-mgmt/assign-class', { method: 'POST', body: JSON.stringify(assignForm) })
      setMsg('Class, division & roll number updated (recorded in history).')
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handlePromote() {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/student-mgmt/promote', { method: 'POST', body: JSON.stringify(promoForm) })
      setMsg(`Successfully promoted ${r.promoted} student(s). Previous academic-year records preserved!`)
      setPromoForm((f) => ({ ...f, student_ids: [] }))
      setPromoPreview(false)
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handleAddDoc(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/student-mgmt/documents', { method: 'POST', body: JSON.stringify(docForm) })
      setMsg('Document record saved.')
      setDocForm((f) => ({ ...f, doc_name: '', file_id: null, notes: '' }))
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function toggleVerifyDoc(id, verified) {
    setMsg(''); setErr('')
    try {
      await api(`/api/student-mgmt/documents/${id}/verify`, { method: 'PATCH', body: JSON.stringify({ verified }) })
      setMsg(verified ? 'Document verified.' : 'Verification removed.')
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function handleImportCsv() {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/erp/students/import-csv', { method: 'POST', body: JSON.stringify({ csv }) })
      setMsg(`Imported ${r.imported} student(s).${r.errors?.length ? ` Errors: ${r.errors.join('; ')}` : ''}`)
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  const k = dash.kpis || {}

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={25} /> {TITLES[view] || 'Student Management'}
          </h1>
          <div className="muted">Maharashtra State Board (Standards 1–12) · Multi-child parent linking · Historical record preservation</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* 1. STUDENTS DASHBOARD */}
      {view === 'stu-dashboard' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <Kpi label="Total Students" value={k.total_students || 0} />
            <Kpi label="Active Students" value={k.active_students || 0} color="#1b5e20" />
            <Kpi label="Newly Admitted (30d)" value={k.newly_admitted || 0} color="#1d4ed8" />
            <Kpi label="Pending Applications" value={k.pending_applications || 0} color="#8a6d00" />
            <Kpi label="Transferred / Graduated" value={(k.transferred_students || 0) + (k.graduated_students || 0)} />
            <Kpi label="Incomplete Documents" value={k.incomplete_docs || 0} color="#b71c1c" />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Quick Actions</h3>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {isAdmin && <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('stu-add')}><UserPlus size={14} /> Add Student</button>}
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('stu-all')}>View All Students</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('stu-io')}>Import / Export Excel</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('stu-promote')}>Promote Students</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('stu-progress')}>Attendance &amp; Progress</button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Students by Standard</h3>
              {(dash.by_standard || []).map((s) => (
                <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <span>{s.name}</span><strong>{s.count}</strong>
                </div>
              ))}
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Students by Medium</h3>
              {(dash.by_medium || []).map((m) => (
                <div key={m.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <span>{m.name}</span><strong>{m.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. ALL STUDENTS */}
      {view === 'stu-all' && (
        <div className="card">
          <div className="row-gap" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <input placeholder="Search name, reg no, parent…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadAll()} />
            <select value={filterStd} onChange={(e) => { setFilterStd(e.target.value); setFilterDiv('') }}>
              <option value="">All Standards</option>
              {meta.standards.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
            <select value={filterDiv} onChange={(e) => setFilterDiv(e.target.value)}>
              <option value="">All Divisions</option>
              {meta.divisions.filter((d) => !filterStd || String(d.standard_id) === filterStd).map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
            </select>
            <select value={filterMed} onChange={(e) => setFilterMed(e.target.value)}>
              <option value="">All Mediums</option>
              {meta.mediums.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All Status</option>
              <option>Active</option><option>Inactive</option><option>Transferred</option><option>Graduated</option>
            </select>
            <button type="button" className="btn btn-primary btn-sm" onClick={loadAll}>Apply</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr><th>Reg No</th><th>Student</th><th>Class / Roll</th><th>Medium</th><th>Parent</th><th>Docs</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.reg_no}</td>
                    <td><strong>{s.full_name}</strong></td>
                    <td>{s.class_label || '—'} {s.roll_no ? `(#${s.roll_no})` : ''}</td>
                    <td>{s.medium_name || '—'}</td>
                    <td style={{ fontSize: 12 }}>{s.parent_name || '—'}<div className="muted">{s.parent_phone || s.parent_email || ''}</div></td>
                    <td><span className={`badge ${s.doc_count > 0 ? 'badge-green' : 'badge-gold'}`}>{s.doc_count}</span></td>
                    <td><span className={`badge ${s.status === 'Active' ? 'badge-green' : 'badge-gold'}`}>{s.status}</span></td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => { setProfileId(String(s.id)); onNavigate?.('stu-profile') }}>
                        Profile <ArrowUpRight size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
                {students.length === 0 && <tr><td colSpan={8} className="muted">No students match the selected filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. ADD NEW STUDENT */}
      {view === 'stu-add' && (
        <div className="card">
          {!isAdmin ? (
            <div className="muted">Only Root Admin or authorised Sub Admins can register new students.</div>
          ) : (
            <form onSubmit={handleAddStudent} style={{ display: 'grid', gap: 16 }}>
              <section>
                <h3 style={{ marginTop: 0 }}>Personal Information &amp; Photo</h3>
                <div className="form-row">
                  <input placeholder="Full Name *" value={addForm.full_name} onChange={(e) => setAddForm({ ...addForm, full_name: e.target.value })} required />
                  <input placeholder="Reg / Admission No (auto if blank)" value={addForm.reg_no} onChange={(e) => setAddForm({ ...addForm, reg_no: e.target.value })} />
                  <input type="date" value={addForm.dob} onChange={(e) => setAddForm({ ...addForm, dob: e.target.value })} />
                  <select value={addForm.gender} onChange={(e) => setAddForm({ ...addForm, gender: e.target.value })}>
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </div>
                <div className="form-row">
                  <input placeholder="Blood Group" value={addForm.blood_group} onChange={(e) => setAddForm({ ...addForm, blood_group: e.target.value })} />
                  <input placeholder="APAAR ID (optional)" value={addForm.apaar_id} onChange={(e) => setAddForm({ ...addForm, apaar_id: e.target.value })} />
                  <input placeholder="UDISE PEN (optional)" value={addForm.udise_pen} onChange={(e) => setAddForm({ ...addForm, udise_pen: e.target.value })} />
                  <input placeholder="Aadhaar Last 4 Digits" maxLength={4} value={addForm.aadhaar_last4} onChange={(e) => setAddForm({ ...addForm, aadhaar_last4: e.target.value })} />
                </div>
                <div className="form-row">
                  <input placeholder="Address" value={addForm.address} onChange={(e) => setAddForm({ ...addForm, address: e.target.value })} />
                  <input placeholder="Emergency Contact" value={addForm.emergency_contact} onChange={(e) => setAddForm({ ...addForm, emergency_contact: e.target.value })} />
                  <input placeholder="Previous School" value={addForm.previous_school} onChange={(e) => setAddForm({ ...addForm, previous_school: e.target.value })} />
                  <label style={{ fontSize: 12 }}>Photo: <input type="file" accept=".png,.jpg,.jpeg" onChange={async (e) => {
                    const f = e.target.files?.[0]; if (!f) return
                    const up = await uploadSecureFile(f, 'student_photo')
                    setAddForm((prev) => ({ ...prev, photo_file_id: up.file_id }))
                    setMsg(`Photo uploaded securely: ${up.original_name}`)
                  }} /></label>
                </div>
              </section>

              <section>
                <h3 style={{ marginTop: 0 }}>Academic Allocation (Maharashtra State Board)</h3>
                <div className="form-row">
                  <select value={addForm.academic_year_id} onChange={(e) => setAddForm({ ...addForm, academic_year_id: e.target.value })}>
                    {meta.academic_years.map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
                  </select>
                  <select value={addForm.division_id} onChange={(e) => setAddForm({ ...addForm, division_id: e.target.value })} required>
                    {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
                  </select>
                  <select value={addForm.medium_id} onChange={(e) => setAddForm({ ...addForm, medium_id: e.target.value })}>
                    {meta.mediums.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                  <select value={addForm.stream_id} onChange={(e) => setAddForm({ ...addForm, stream_id: e.target.value })}>
                    <option value="">Stream (Std 11–12 only)</option>
                    {meta.streams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input type="number" placeholder="Roll No" value={addForm.roll_no} onChange={(e) => setAddForm({ ...addForm, roll_no: e.target.value })} />
                </div>
              </section>

              <section>
                <h3 style={{ marginTop: 0 }}>Parent / Guardian Account Linking (Supports Multiple Children)</h3>
                <div className="form-row">
                  <select value={addForm.existing_parent_id} onChange={(e) => setAddForm({ ...addForm, existing_parent_id: e.target.value })}>
                    <option value="">Create new parent account below OR pick existing…</option>
                    {meta.parents.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
                  </select>
                  <input placeholder="Relationship" value={addForm.guardian_relation} onChange={(e) => setAddForm({ ...addForm, guardian_relation: e.target.value })} />
                </div>
                {!addForm.existing_parent_id && (
                  <div className="form-row">
                    <input placeholder="New Parent Full Name" value={addForm.parent_name} onChange={(e) => setAddForm({ ...addForm, parent_name: e.target.value })} />
                    <input type="email" placeholder="New Parent Email" value={addForm.parent_email} onChange={(e) => setAddForm({ ...addForm, parent_email: e.target.value })} />
                    <input placeholder="New Parent Phone" value={addForm.parent_phone} onChange={(e) => setAddForm({ ...addForm, parent_phone: e.target.value })} />
                  </div>
                )}
              </section>

              <div><button className="btn btn-primary"><UserPlus size={15} /> Register Student</button></div>
            </form>
          )}
        </div>
      )}

      {/* 4. 360° STUDENT PROFILE */}
      {view === 'stu-profile' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <select value={profileId} onChange={(e) => setProfileId(e.target.value)} style={{ minWidth: 260 }}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.class_label} · {s.reg_no})</option>)}
            </select>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {['personal', 'parents', 'academic', 'attendance', 'exams', 'fees', 'homework', 'learning', 'docs', 'certs', 'remarks', 'history'].map((t) => (
                <button key={t} type="button" className={`btn btn-sm ${profileTab === t ? 'btn-primary' : ''}`} onClick={() => setProfileTab(t)}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {profile && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>{profile.student.full_name} — {profile.student.class_label} ({profile.student.reg_no})</h3>
              {profileTab === 'personal' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, fontSize: 13 }}>
                  <div><strong>DOB:</strong> {profile.student.dob || '—'}</div>
                  <div><strong>Gender:</strong> {profile.student.gender || '—'}</div>
                  <div><strong>Medium:</strong> {profile.student.medium_name || '—'}</div>
                  <div><strong>Language:</strong> {profile.student.language_name || '—'}</div>
                  <div><strong>Stream:</strong> {profile.student.stream_name || '—'}</div>
                  <div><strong>Blood Group:</strong> {profile.student.blood_group || '—'}</div>
                  <div><strong>APAAR ID:</strong> {profile.student.apaar_id || '—'}</div>
                  <div><strong>UDISE PEN:</strong> {profile.student.udise_pen || '—'}</div>
                  <div><strong>Emergency Contact:</strong> {profile.student.emergency_contact || '—'}</div>
                  <div><strong>Address:</strong> {profile.student.address || '—'}</div>
                </div>
              )}
              {profileTab === 'parents' && (
                <div>
                  <table><thead><tr><th>Parent / Guardian</th><th>Relationship</th><th>Email</th><th>Phone</th></tr></thead>
                    <tbody>{profile.parents.map((p) => <tr key={p.id}><td><strong>{p.full_name}</strong></td><td>{p.relationship}</td><td>{p.email}</td><td>{p.phone || '—'}</td></tr>)}</tbody>
                  </table>
                  {profile.siblings?.length > 0 && (
                    <div style={{ marginTop: 12 }}><strong>Linked Siblings:</strong> {profile.siblings.map((sb) => `${sb.full_name} (${sb.class_label})`).join(', ')}</div>
                  )}
                </div>
              )}
              {profileTab === 'academic' && (
                <table><thead><tr><th>Academic Year</th><th>Class / Division</th><th>Roll No</th><th>Status</th></tr></thead>
                  <tbody>{profile.academic_history.map((h) => <tr key={h.id}><td>{h.academic_year}</td><td>{h.class_label}</td><td>{h.roll_no || '—'}</td><td><span className={`badge ${h.status === 'Active' ? 'badge-green' : 'badge-gold'}`}>{h.status}</span></td></tr>)}</tbody>
                </table>
              )}
              {profileTab === 'attendance' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                  <Kpi label="Attendance %" value={`${profile.attendance_summary.attendance_pct}%`} color="#1b5e20" />
                  <Kpi label="Present" value={profile.attendance_summary.present_days || 0} color="#1b5e20" />
                  <Kpi label="Absent" value={profile.attendance_summary.absent_days || 0} color="#b71c1c" />
                  <Kpi label="Late" value={profile.attendance_summary.late_days || 0} color="#8a6d00" />
                  <Kpi label="Approved Leave" value={profile.attendance_summary.leave_days || 0} color="#1d4ed8" />
                </div>
              )}
              {profileTab === 'exams' && (
                <table><thead><tr><th>Exam</th><th>Subject</th><th>Marks</th><th>Max</th><th>Min Pass</th></tr></thead>
                  <tbody>{profile.exam_results.map((e, i) => <tr key={i}><td>{e.exam_name}</td><td>{e.subject_name}</td><td><strong>{e.marks_obtained}</strong></td><td>{e.max_marks}</td><td>{e.min_pass_marks}</td></tr>)}
                    {profile.exam_results.length === 0 && <tr><td colSpan={5} className="muted">No exam marks recorded yet.</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'fees' && (
                <table><thead><tr><th>Invoice</th><th>Category</th><th>Amount</th><th>Status</th><th>Receipt</th></tr></thead>
                  <tbody>{profile.fee_records.map((f) => <tr key={f.id}><td>{f.title}</td><td>{f.category}</td><td>₹{f.amount}</td><td>{f.status}</td><td>{f.receipt_no || '—'}</td></tr>)}
                    {profile.fee_records.length === 0 && <tr><td colSpan={5} className="muted">{user.role === 'Teacher' ? 'Financial records are restricted for teachers.' : 'No fee invoices found.'}</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'homework' && (
                <table><thead><tr><th>Homework</th><th>Due Date</th><th>Status</th><th>Feedback</th></tr></thead>
                  <tbody>{profile.homework_submissions.map((h) => <tr key={h.id}><td>{h.title}</td><td>{h.due_date}</td><td>{h.status}</td><td>{h.teacher_feedback || '—'}</td></tr>)}
                    {profile.homework_submissions.length === 0 && <tr><td colSpan={4} className="muted">No homework submissions yet.</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'learning' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                  <Kpi label="Abacus Attempts" value={profile.learning_progress.abacus?.attempts || 0} />
                  <Kpi label="Vedic Methods" value={profile.learning_progress.vedic?.methods || 0} />
                  <Kpi label="Brain Gym" value={profile.learning_progress.brain_gym?.sessions || 0} />
                  <Kpi label="Quizzes" value={profile.learning_progress.quizzes?.attempts || 0} />
                  <Kpi label="Writing Tasks" value={profile.learning_progress.writing?.submissions || 0} />
                  <Kpi label="AI Teacher Sessions" value={profile.learning_progress.ai_teacher?.sessions || 0} />
                </div>
              )}
              {profileTab === 'docs' && (
                <table><thead><tr><th>Type</th><th>Name</th><th>Verified</th></tr></thead>
                  <tbody>{profile.documents.map((d) => <tr key={d.id}><td>{d.doc_type}</td><td>{d.doc_name || '—'}</td><td>{d.verified ? 'Yes' : 'Pending'}</td></tr>)}
                    {profile.documents.length === 0 && <tr><td colSpan={3} className="muted">No documents uploaded yet.</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'certs' && (
                <table><thead><tr><th>Cert No</th><th>Type</th><th>Issued At</th></tr></thead>
                  <tbody>{profile.certificates.map((c) => <tr key={c.id}><td>{c.cert_no}</td><td>{c.cert_type}</td><td>{c.issued_at}</td></tr>)}
                    {profile.certificates.length === 0 && <tr><td colSpan={3} className="muted">No certificates issued yet.</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'remarks' && (
                <table><thead><tr><th>Date</th><th>Teacher</th><th>Remark</th></tr></thead>
                  <tbody>{profile.remarks.map((r) => <tr key={r.id}><td>{r.remark_date}</td><td>{r.teacher_name}</td><td>{r.remark}</td></tr>)}
                    {profile.remarks.length === 0 && <tr><td colSpan={3} className="muted">No remarks recorded yet.</td></tr>}
                  </tbody>
                </table>
              )}
              {profileTab === 'history' && (
                <table><thead><tr><th>Date</th><th>Action</th><th>From Div</th><th>To Div</th><th>Remarks</th></tr></thead>
                  <tbody>{profile.promotions_log.map((pl) => <tr key={pl.id}><td>{pl.created_at}</td><td>{pl.action_type}</td><td>{pl.from_div || '—'}</td><td>{pl.to_div || '—'}</td><td>{pl.remarks}</td></tr>)}
                    {profile.promotions_log.length === 0 && <tr><td colSpan={5} className="muted">No class/promotion history yet.</td></tr>}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. PARENT / GUARDIAN DETAILS */}
      {view === 'stu-parents' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Link Another Child to Existing Parent Account</h3>
              <form onSubmit={handleLinkParent} className="form-row">
                <select value={linkForm.parent_user_id} onChange={(e) => setLinkForm({ ...linkForm, parent_user_id: e.target.value })} required>
                  <option value="">Select Parent</option>
                  {parents.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
                </select>
                <select value={linkForm.student_id} onChange={(e) => setLinkForm({ ...linkForm, student_id: e.target.value })} required>
                  <option value="">Select Student</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.class_label})</option>)}
                </select>
                <input value={linkForm.relationship} onChange={(e) => setLinkForm({ ...linkForm, relationship: e.target.value })} placeholder="Relationship" />
                <button className="btn btn-primary btn-sm">Link Child</button>
              </form>
            </div>
          )}
          <div className="card">
            <table>
              <thead><tr><th>Parent / Guardian</th><th>Contact</th><th>Linked Children (Multi-child)</th></tr></thead>
              <tbody>
                {parents.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.full_name}</strong></td>
                    <td style={{ fontSize: 12 }}>{p.email}<div className="muted">{p.phone || '—'}</div></td>
                    <td>{p.children.length === 0 ? '—' : p.children.map((c) => `${c.full_name} (${c.class_label})`).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. ASSIGN CLASS & DIVISION */}
      {view === 'stu-assign' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Assign Class, Division &amp; Roll Number</h3>
          <form onSubmit={handleAssignClass} className="form-row">
            <select value={assignForm.student_id} onChange={(e) => setAssignForm({ ...assignForm, student_id: e.target.value })} required>
              <option value="">Select Student</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} (Now: {s.class_label})</option>)}
            </select>
            <select value={assignForm.division_id} onChange={(e) => setAssignForm({ ...assignForm, division_id: e.target.value })} required>
              <option value="">New Class &amp; Division</option>
              {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
            </select>
            <input type="number" placeholder="Roll No" value={assignForm.roll_no} onChange={(e) => setAssignForm({ ...assignForm, roll_no: e.target.value })} />
            <input placeholder="Remarks" value={assignForm.remarks} onChange={(e) => setAssignForm({ ...assignForm, remarks: e.target.value })} />
            {isAdmin && <button className="btn btn-primary btn-sm">Update Allocation</button>}
          </form>
        </div>
      )}

      {/* 7. STUDENT PROMOTION */}
      {view === 'stu-promote' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Bulk / Individual Student Promotion</h3>
            <div className="form-row">
              <select value={promoForm.to_academic_year_id} onChange={(e) => setPromoForm({ ...promoForm, to_academic_year_id: e.target.value })}>
                <option value="">Target Academic Year</option>
                {meta.academic_years.map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
              </select>
              <select value={promoForm.to_division_id} onChange={(e) => setPromoForm({ ...promoForm, to_division_id: e.target.value })}>
                <option value="">Target Standard &amp; Division</option>
                {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
              </select>
              <input placeholder="Remarks" value={promoForm.remarks} onChange={(e) => setPromoForm({ ...promoForm, remarks: e.target.value })} />
              <button type="button" className="btn btn-primary btn-sm" disabled={!isAdmin || promoForm.student_ids.length === 0 || !promoForm.to_academic_year_id || !promoForm.to_division_id} onClick={() => setPromoPreview(true)}>
                Preview Promotion ({promoForm.student_ids.length})
              </button>
            </div>
            <table>
              <thead><tr><th>Select</th><th>Student</th><th>Current Class</th><th>Reg No</th></tr></thead>
              <tbody>
                {students.filter((s) => s.status === 'Active').map((s) => (
                  <tr key={s.id}>
                    <td><input type="checkbox" checked={promoForm.student_ids.includes(s.id)} onChange={(e) => setPromoForm((f) => ({
                      ...f,
                      student_ids: e.target.checked ? [...f.student_ids, s.id] : f.student_ids.filter((id) => id !== s.id),
                    }))} /></td>
                    <td><strong>{s.full_name}</strong></td>
                    <td>{s.class_label}</td>
                    <td>{s.reg_no}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {promoPreview && (
              <div className="alert alert-ok" style={{ marginTop: 12 }}>
                <strong>Confirm Promotion:</strong> Promote <strong>{promoForm.student_ids.length}</strong> student(s)? Previous academic-year enrollment records will be marked <em>Completed</em> and preserved permanently.
                <div className="row-gap" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handlePromote}>Confirm &amp; Promote</button>
                  <button type="button" className="btn btn-sm" onClick={() => setPromoPreview(false)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Promotion &amp; Transfer History</h3>
            <table>
              <thead><tr><th>Date</th><th>Student</th><th>Action</th><th>From</th><th>To</th><th>By</th></tr></thead>
              <tbody>
                {promoLog.map((pl) => (
                  <tr key={pl.id}><td>{pl.created_at}</td><td><strong>{pl.student_name}</strong></td><td>{pl.action_type}</td><td>{pl.from_class || '—'}</td><td>{pl.to_class || '—'}</td><td>{pl.performed_by_name || '—'}</td></tr>
                ))}
                {promoLog.length === 0 && <tr><td colSpan={6} className="muted">No promotion or transfer history yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. STUDENT DOCUMENTS */}
      {view === 'stu-docs' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Upload &amp; Track Student Document</h3>
              <form onSubmit={handleAddDoc} className="form-row">
                <select value={docForm.student_id} onChange={(e) => setDocForm({ ...docForm, student_id: e.target.value })} required>
                  <option value="">Select Student</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.reg_no})</option>)}
                </select>
                <select value={docForm.doc_type} onChange={(e) => setDocForm({ ...docForm, doc_type: e.target.value })}>
                  <option>Birth Certificate</option><option>Leaving Certificate</option><option>Aadhaar Copy</option>
                  <option>Caste Certificate</option><option>Marksheet</option><option>Photograph</option><option>APAAR Consent</option>
                </select>
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return
                  const up = await uploadSecureFile(f, 'student_doc')
                  setDocForm((prev) => ({ ...prev, file_id: up.file_id, doc_name: up.original_name || f.name }))
                  setMsg(`Attached securely: ${up.original_name || f.name}`)
                }} />
                <button className="btn btn-primary btn-sm"><FileText size={13} /> Save Document</button>
              </form>
            </div>
          )}
          <div className="card">
            <table>
              <thead><tr><th>Student</th><th>Type</th><th>File</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.student_name}</strong></td>
                    <td>{d.doc_type}</td>
                    <td>{d.doc_name || '—'}</td>
                    <td><span className={`badge ${d.verified ? 'badge-green' : 'badge-gold'}`}>{d.verified ? 'Verified' : 'Pending'}</span></td>
                    <td>{isAdmin && <button type="button" className="btn btn-sm" onClick={() => toggleVerifyDoc(d.id, !d.verified)}><CheckCircle2 size={13} /> {d.verified ? 'Unverify' : 'Verify'}</button>}</td>
                  </tr>
                ))}
                {docs.length === 0 && <tr><td colSpan={5} className="muted">No student documents uploaded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 9. IMPORT / EXPORT STUDENTS */}
      {view === 'stu-io' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Bulk Import Students (CSV)</h3>
              <textarea rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} style={{ width: '100%' }} />
              <div style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleImportCsv}>Import CSV</button>
              </div>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Export Student Roster</h3>
            <div className="row-gap">
              <button type="button" className="btn btn-sm" onClick={() => downloadCsv('students_roster', ['Reg No', 'Name', 'Class', 'Medium', 'Status', 'Parent'], students.map((s) => [s.reg_no, s.full_name, s.class_label, s.medium_name, s.status, s.parent_name]))}>
                <Download size={14} /> Export Excel (CSV)
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> Export PDF / Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. STUDENT ATTENDANCE & ACADEMIC PROGRESS */}
      {view === 'stu-progress' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {progressRows.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>
                {user?.role === 'Teacher' ? 'My Class — LMS & Academic Progress Chart' : 'School — LMS & Academic Progress Chart'}
              </h3>
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <BarChart
                    data={progressRows.slice(0, 15).map((r) => ({
                      name: String(r.full_name || '').split(' ')[0],
                      Attendance: r.attendance_pct || 0,
                      ExamAvg: r.avg_exam_pct || 0,
                      Activities: (r.abacus_sessions || 0) + (r.vedic_methods || 0) + (r.brain_gym_sessions || 0) + (r.quiz_attempts || 0) + (r.writing_count || 0) + (r.ai_sessions || 0),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD6" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="Attendance" fill="#60402F" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="ExamAvg" fill="#B57A4B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Activities" fill="#3B7A57" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                Showing Attendance %, Exam Avg %, and total LMS activities (Abacus + Vedic + Brain Gym + Quizzes + Writing + AI Teacher) for {user?.role === 'Teacher' ? 'your assigned students only' : 'active students'}.
              </div>
            </div>
          )}

          <div className="card" style={{ overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Attendance, Exams &amp; Smart Learning Academy Progress</h3>
            <table>
              <thead>
                <tr>
                  <th>Student / Class</th><th>Attendance %</th><th>Exams (Avg %)</th>
                  <th>Abacus</th><th>Vedic</th><th>Brain Gym</th><th>Quizzes</th><th>Writing</th><th>AI Teacher</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {progressRows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{r.class_label || '—'} · {r.reg_no}</div></td>
                    <td><span className={`badge ${r.attendance_pct >= 75 ? 'badge-green' : r.attendance_pct >= 60 ? 'badge-gold' : 'badge-red'}`}>{r.attendance_pct}%</span></td>
                    <td>{r.exam_count ? `${r.avg_exam_pct}% (${r.exam_count})` : '—'}</td>
                    <td>{r.abacus_sessions}</td>
                    <td>{r.vedic_methods}</td>
                    <td>{r.brain_gym_sessions}</td>
                    <td>{r.quiz_attempts}</td>
                    <td>{r.writing_count}</td>
                    <td>{r.ai_sessions}</td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('stu-profile', r.id)}>
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))}
                {progressRows.length === 0 && <tr><td colSpan={10} className="muted">No active student records yet for your assigned classes.</td></tr>}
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
