import React, { useEffect, useState } from 'react'
import { Plus, RefreshCw, Trash2, Users } from 'lucide-react'
import { api } from '../api.js'

const SUB_TITLES = {
  'staff-ta-all': 'All Teacher Assignments',
  'staff-ta-subject': 'Assign Subject Teachers',
  'staff-ta-class': 'Assign Class Teachers (Class In-charge)',
  'staff-ta-by-teacher': 'Teacher-wise Class Allocation',
  'staff-ta-by-class': 'Class-wise Teacher Allocation',
  'staff-ta-workload': 'Teacher Workload',
  'staff-ta-history': 'Assignment History',
}

export default function TeacherAssignmentsView({ view = 'staff-ta-all' }) {
  const [meta, setMeta] = useState({ academic_years: [], teachers: [], divisions: [], subjects: [] })
  const [yearId, setYearId] = useState('')
  const [allData, setAllData] = useState({ subject_assignments: [], class_assignments: [] })
  const [workload, setWorkload] = useState([])
  const [byClass, setByClass] = useState([])
  const [history, setHistory] = useState([])

  const [subForm, setSubForm] = useState({ teacher_user_id: '', division_id: '', subject_id: '', remarks: '' })
  const [clsForm, setClsForm] = useState({ teacher_user_id: '', division_id: '', remarks: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll(customYear = yearId) {
    const q = customYear ? `?academic_year_id=${customYear}` : ''
    api('/api/teacher-assignments/meta').then((m) => {
      setMeta(m)
      if (!customYear && m.academic_years?.[0]) {
        const active = m.academic_years.find((y) => y.is_active) || m.academic_years[0]
        setYearId(String(active.id))
      }
    }).catch(() => {})
    api(`/api/teacher-assignments/all${q}`).then(setAllData).catch(() => {})
    api(`/api/teacher-assignments/workload${q}`).then((d) => setWorkload(d.teachers || [])).catch(() => {})
    api(`/api/teacher-assignments/by-class${q}`).then((d) => setByClass(d.divisions || [])).catch(() => {})
    api('/api/teacher-assignments/history').then((d) => setHistory(d.history || [])).catch(() => {})
  }

  useEffect(() => { loadAll() }, [view, yearId])

  async function assignSubject(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/teacher-assignments/subject', {
        method: 'POST',
        body: JSON.stringify({ ...subForm, academic_year_id: Number(yearId) }),
      })
      setMsg('Subject Teacher assigned successfully.')
      setSubForm((f) => ({ ...f, remarks: '' }))
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function removeSubject(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/teacher-assignments/subject/${id}`, { method: 'DELETE' })
      setMsg('Subject assignment removed (preserved in history).')
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function assignClass(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/teacher-assignments/class', {
        method: 'POST',
        body: JSON.stringify({ ...clsForm, academic_year_id: Number(yearId) }),
      })
      setMsg(r.replaced_previous
        ? 'Primary Class Teacher replaced! Previous assignment preserved in history.'
        : 'Primary Class Teacher assigned!')
      setClsForm((f) => ({ ...f, remarks: '' }))
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function removeClass(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/teacher-assignments/class/${id}`, { method: 'DELETE' })
      setMsg('Class Teacher assignment removed (preserved in history).')
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={25} /> {SUB_TITLES[view] || 'Teacher Assignments'}
          </h1>
          <div className="muted">
            One teacher can hold both Subject Teacher and Class Teacher responsibilities under the same login.
          </div>
        </div>
        <div className="row-gap">
          <select value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {meta.academic_years.map((ay) => (
              <option key={ay.id} value={ay.id}>{ay.name}{ay.is_active ? ' (Active)' : ''}</option>
            ))}
          </select>
          <button type="button" className="btn btn-sm" onClick={() => loadAll()}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* ALL TEACHER ASSIGNMENTS */}
      {view === 'staff-ta-all' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Primary Class Teachers ({allData.class_assignments.length})</h3>
            <table>
              <thead><tr><th>Class / Division</th><th>Class Teacher</th><th>Email</th><th>Assigned At</th><th>Action</th></tr></thead>
              <tbody>
                {allData.class_assignments.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.class_label}</strong></td>
                    <td>{c.teacher_name}</td>
                    <td style={{ fontSize: 12 }}>{c.teacher_email}</td>
                    <td style={{ fontSize: 11 }}>{c.assigned_at}</td>
                    <td><button type="button" className="btn btn-danger btn-sm" onClick={() => removeClass(c.id)}><Trash2 size={13} /></button></td>
                  </tr>
                ))}
                {allData.class_assignments.length === 0 && <tr><td colSpan={5} className="muted">No primary Class Teachers assigned yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Subject Teacher Assignments ({allData.subject_assignments.length})</h3>
            <table>
              <thead><tr><th>Teacher</th><th>Class / Division</th><th>Subject</th><th>Action</th></tr></thead>
              <tbody>
                {allData.subject_assignments.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.teacher_name}</strong></td>
                    <td>{s.class_label}</td>
                    <td>{s.subject_name}</td>
                    <td><button type="button" className="btn btn-danger btn-sm" onClick={() => removeSubject(s.id)}><Trash2 size={13} /></button></td>
                  </tr>
                ))}
                {allData.subject_assignments.length === 0 && <tr><td colSpan={4} className="muted">No subject assignments found for this academic year.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ASSIGN SUBJECT TEACHERS */}
      {view === 'staff-ta-subject' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Assign Subject Teacher</h3>
          <p className="muted" style={{ fontSize: 12.5 }}>A subject teacher can be assigned to multiple standards, divisions, and subjects. They will access only their assigned classes and students.</p>
          <form onSubmit={assignSubject} className="form-row">
            <select value={subForm.teacher_user_id} onChange={(e) => setSubForm({ ...subForm, teacher_user_id: e.target.value })} required>
              <option value="">Select Teacher</option>
              {meta.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}
            </select>
            <select value={subForm.division_id} onChange={(e) => setSubForm({ ...subForm, division_id: e.target.value })} required>
              <option value="">Select Class &amp; Division</option>
              {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
            </select>
            <select value={subForm.subject_id} onChange={(e) => setSubForm({ ...subForm, subject_id: e.target.value })} required>
              <option value="">Select Subject</option>
              {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input placeholder="Remarks (optional)" value={subForm.remarks} onChange={(e) => setSubForm({ ...subForm, remarks: e.target.value })} />
            <button className="btn btn-primary btn-sm"><Plus size={14} /> Assign Subject</button>
          </form>
        </div>
      )}

      {/* ASSIGN CLASS TEACHERS */}
      {view === 'staff-ta-class' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Assign Primary Class Teacher (Class In-charge)</h3>
          <p className="muted" style={{ fontSize: 12.5 }}>Each class/division has <strong>one primary Class Teacher</strong> per academic year. Assigning a new teacher automatically replaces the previous one and records it in history.</p>
          <form onSubmit={assignClass} className="form-row">
            <select value={clsForm.teacher_user_id} onChange={(e) => setClsForm({ ...clsForm, teacher_user_id: e.target.value })} required>
              <option value="">Select Teacher</option>
              {meta.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}
            </select>
            <select value={clsForm.division_id} onChange={(e) => setClsForm({ ...clsForm, division_id: e.target.value })} required>
              <option value="">Select Class &amp; Division</option>
              {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
            </select>
            <input placeholder="Remarks (optional)" value={clsForm.remarks} onChange={(e) => setClsForm({ ...clsForm, remarks: e.target.value })} />
            <button className="btn btn-primary btn-sm"><Plus size={14} /> Set Class Teacher</button>
          </form>
        </div>
      )}

      {/* TEACHER-WISE ALLOCATION */}
      {view === 'staff-ta-by-teacher' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Teacher-wise Class Allocation</h3>
          <table>
            <thead><tr><th>Teacher</th><th>Responsibilities</th><th>Class Teacher Of</th><th>Subject Assignments</th></tr></thead>
            <tbody>
              {workload.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{t.email}</div></td>
                  <td><span className={`badge ${t.role_badge.includes('+') ? 'badge-blue' : t.role_badge === 'Class Teacher' ? 'badge-green' : 'badge-gold'}`}>{t.role_badge}</span></td>
                  <td>{t.class_teacher_of.length ? t.class_teacher_of.join(', ') : '—'}</td>
                  <td style={{ fontSize: 12 }}>{t.subject_classes.length ? t.subject_classes.map((sc) => `${sc.class_label} (${sc.subject_name})`).join(' · ') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CLASS-WISE ALLOCATION */}
      {view === 'staff-ta-by-class' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Class-wise Teacher Allocation</h3>
          <table>
            <thead><tr><th>Class / Division</th><th>Primary Class Teacher</th><th>Subject Teachers</th></tr></thead>
            <tbody>
              {byClass.map((d) => (
                <tr key={d.id}>
                  <td><strong>{d.class_label}</strong></td>
                  <td>{d.class_teacher ? <span className="badge badge-green">{d.class_teacher.full_name}</span> : <span className="muted">Unassigned</span>}</td>
                  <td style={{ fontSize: 12 }}>{d.subject_teachers.length ? d.subject_teachers.map((st) => `${st.subject_name}: ${st.teacher_name}`).join(' · ') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TEACHER WORKLOAD */}
      {view === 'staff-ta-workload' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Teacher Workload Summary</h3>
          <table>
            <thead><tr><th>Teacher</th><th>Role Type</th><th>Distinct Classes</th><th>Subject Assignments</th><th>Weekly Timetable Periods</th></tr></thead>
            <tbody>
              {workload.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.full_name}</strong></td>
                  <td>{t.role_badge}</td>
                  <td>{t.distinct_classes}</td>
                  <td>{t.subject_assignment_count}</td>
                  <td><strong>{t.weekly_periods}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ASSIGNMENT HISTORY */}
      {view === 'staff-ta-history' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Assignment History (All Academic Years Preserved)</h3>
          <table>
            <thead><tr><th>When</th><th>Type</th><th>Action</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Previous</th><th>By</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td style={{ fontSize: 11 }}>{h.created_at}</td>
                  <td>{h.assignment_type}</td>
                  <td><span className={`badge ${h.action === 'Assigned' ? 'badge-green' : h.action === 'Replaced' ? 'badge-gold' : 'badge-red'}`}>{h.action}</span></td>
                  <td>{h.class_label || '—'}</td>
                  <td>{h.subject_name || '—'}</td>
                  <td><strong>{h.teacher_name || '—'}</strong></td>
                  <td>{h.previous_teacher_name || '—'}</td>
                  <td>{h.performed_by_name || '—'}</td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={8} className="muted">No assignment history recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
