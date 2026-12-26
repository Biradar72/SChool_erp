import React, { useEffect, useState } from 'react'
import { Bell, Download, Edit3, Plus, Printer, Trash2 } from 'lucide-react'
import { api } from '../api.js'

const SUBJECT_COLORS = [
  '#702C32', // Maroon
  '#60402F', // Chocolate
  '#2E6F40', // Forest green
  '#8C4A32', // Terracotta
  '#3A5A78', // Slate blue
  '#7D5A1B', // Warm ochre
  '#5B3A6B', // Plum
]

function getSubjectColor(subjectName = '') {
  let hash = 0
  for (let i = 0; i < subjectName.length; i++) hash = (hash * 31 + subjectName.charCodeAt(i)) >>> 0
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length]
}

export default function TeacherTimetableView({ user, meta, isSelfOnly = false }) {
  const isAdmin = user?.role === 'Admin'
  const teachers = meta?.teachers || []
  const [selectedTeacherId, setSelectedTeacherId] = useState(isSelfOnly ? String(user?.id || '') : '')
  const [data, setData] = useState(null)
  const [editingSlot, setEditingSlot] = useState(null)
  const [assignForm, setAssignForm] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (isSelfOnly && user?.id) {
      setSelectedTeacherId(String(user.id))
    } else if (!selectedTeacherId && teachers.length > 0) {
      setSelectedTeacherId(String(teachers[0].id))
    }
  }, [isSelfOnly, user, teachers, selectedTeacherId])

  function loadTeacher() {
    if (!selectedTeacherId) return
    setErr('')
    api(`/api/timetable-mgmt/teacher/${selectedTeacherId}`)
      .then((d) => setData(d))
      .catch((e) => setErr(e.message))
  }

  useEffect(loadTeacher, [selectedTeacherId])

  function exportCsv() {
    if (!data) return
    const lines = ['Day,Start,End,Class,Subject,Room']
    for (const s of data.slots || []) {
      lines.push(`${s.day_of_week},${s.start_time},${s.end_time},"${s.class_label}","${s.subject_name}","${s.room_name}"`)
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(data.teacher?.full_name || 'teacher').replace(/\s+/g, '_')}_timetable.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function notifyTeacher() {
    if (!selectedTeacherId) return
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/timetable-mgmt/teacher/${selectedTeacherId}/notify`, { method: 'POST', body: JSON.stringify({}) })
      setMsg(r.message || 'Notification sent to teacher.')
    } catch (e) { setErr(e.message) }
  }

  async function saveEdit(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api(`/api/timetable-mgmt/slots/${editingSlot.id}`, { method: 'PUT', body: JSON.stringify(editingSlot) })
      setMsg('Period updated (clash-free).')
      setEditingSlot(null)
      loadTeacher()
    } catch (e2) { setErr(e2.message) }
  }

  async function saveAssign(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/timetable-mgmt/slots', {
        method: 'POST',
        body: JSON.stringify({ ...assignForm, teacher_user_id: Number(selectedTeacherId) }),
      })
      setMsg('New period assigned to teacher.')
      setAssignForm(null)
      loadTeacher()
    } catch (e2) { setErr(e2.message) }
  }

  async function deleteSlot(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/timetable-mgmt/slots/${id}`, { method: 'DELETE' })
      setMsg('Period removed.')
      if (editingSlot?.id === id) setEditingSlot(null)
      loadTeacher()
    } catch (e2) { setErr(e2.message) }
  }

  const days = data?.days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const periods = data?.periods || []
  const slots = data?.slots || []
  const sum = data?.summary || {}

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            {!isSelfOnly && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Teacher:</strong>
                <select value={selectedTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)}>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </label>
            )}
            {data?.teacher && <strong style={{ fontSize: 16, color: '#60402F' }}>{data.teacher.full_name}</strong>}
          </div>

          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            {isAdmin && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setAssignForm({
                    division_id: meta?.divisions?.[0]?.id || '',
                    subject_id: meta?.subjects?.[0]?.id || '',
                    room_id: '',
                    day_of_week: 'Monday',
                    start_time: '09:00',
                    end_time: '09:45',
                  })}
                >
                  <Plus size={14} /> Assign Period
                </button>
                <button type="button" className="btn btn-sm" onClick={notifyTeacher} title="Send direct notification to this teacher's bell">
                  <Bell size={14} /> Notify Teacher
                </button>
              </>
            )}
            <button type="button" className="btn btn-sm" onClick={exportCsv}>
              <Download size={14} /> Download CSV
            </button>
            <button type="button" className="btn btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Print
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginTop: 14 }}>
          <StatMini label="Teaching Periods" value={sum.total_teaching_periods ?? 0} />
          <StatMini label="Free Periods" value={sum.free_periods ?? 0} />
          <StatMini label="Weekly Workload" value={`${sum.weekly_hours ?? 0} hrs`} />
          <StatMini label="Overlapping Periods" value={sum.overlap_count ?? 0} danger={(sum.overlap_count || 0) > 0} />
        </div>

        {/* Assigned Classes & Subject-wise Breakdown */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 12, fontSize: 12 }}>
          <div>
            <strong>Assigned Standards &amp; Divisions:</strong>{' '}
            <span className="muted">{(sum.assigned_classes || []).join(', ') || 'None'}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <strong>Subjects:</strong>
            {(sum.subject_breakdown || []).map((sb) => (
              <span key={sb.subject} className="badge badge-blue">{sb.subject}: {sb.count}</span>
            ))}
            {(sum.subject_breakdown || []).length === 0 && <span className="muted">None</span>}
          </div>
        </div>
      </div>

      {/* Assign New Period Form */}
      {isAdmin && assignForm && (
        <div className="card" style={{ border: '2px solid var(--maroon)' }}>
          <h3 style={{ marginTop: 0 }}>Assign New Period</h3>
          <form onSubmit={saveAssign} className="form-row">
            <select value={assignForm.division_id} onChange={(e) => setAssignForm({ ...assignForm, division_id: e.target.value })} required>
              {(meta?.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            <select value={assignForm.subject_id} onChange={(e) => setAssignForm({ ...assignForm, subject_id: e.target.value })} required>
              {(meta?.subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={assignForm.room_id} onChange={(e) => setAssignForm({ ...assignForm, room_id: e.target.value })}>
              <option value="">Room (Optional)</option>
              {(meta?.rooms || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select value={assignForm.day_of_week} onChange={(e) => setAssignForm({ ...assignForm, day_of_week: e.target.value })}>
              {days.map((d) => <option key={d}>{d}</option>)}
            </select>
            <input type="time" value={assignForm.start_time} onChange={(e) => setAssignForm({ ...assignForm, start_time: e.target.value })} required />
            <input type="time" value={assignForm.end_time} onChange={(e) => setAssignForm({ ...assignForm, end_time: e.target.value })} required />
            <button className="btn btn-primary btn-sm">Save Period</button>
            <button type="button" className="btn btn-sm" onClick={() => setAssignForm(null)}>Cancel</button>
          </form>
        </div>
      )}

      {/* Edit Existing Period Form */}
      {isAdmin && editingSlot && (
        <div className="card" style={{ border: '2px solid #60402F' }}>
          <h3 style={{ marginTop: 0 }}>Edit Period</h3>
          <form onSubmit={saveEdit} className="form-row">
            <select value={editingSlot.division_id} onChange={(e) => setEditingSlot({ ...editingSlot, division_id: Number(e.target.value) })}>
              {(meta?.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            <select value={editingSlot.subject_id} onChange={(e) => setEditingSlot({ ...editingSlot, subject_id: Number(e.target.value) })}>
              {(meta?.subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={editingSlot.room_id || ''} onChange={(e) => setEditingSlot({ ...editingSlot, room_id: e.target.value })}>
              <option value="">No Room</option>
              {(meta?.rooms || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select value={editingSlot.day_of_week} onChange={(e) => setEditingSlot({ ...editingSlot, day_of_week: e.target.value })}>
              {days.map((d) => <option key={d}>{d}</option>)}
            </select>
            <input type="time" value={editingSlot.start_time} onChange={(e) => setEditingSlot({ ...editingSlot, start_time: e.target.value })} />
            <input type="time" value={editingSlot.end_time} onChange={(e) => setEditingSlot({ ...editingSlot, end_time: e.target.value })} />
            <button className="btn btn-primary btn-sm">Update</button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteSlot(editingSlot.id)}><Trash2 size={13} /> Delete</button>
            <button type="button" className="btn btn-sm" onClick={() => setEditingSlot(null)}>Cancel</button>
          </form>
        </div>
      )}

      {/* Monday–Saturday Visual Color-Coded Grid */}
      <div className="card" style={{ overflowX: 'auto' }}>
        <h3 style={{ marginTop: 0 }}>Monday – Saturday Schedule Grid</h3>
        <table style={{ minWidth: 820 }}>
          <thead>
            <tr>
              <th style={{ width: 110 }}>Period</th>
              {days.map((d) => <th key={d} style={{ textAlign: 'center' }}>{d.slice(0, 3)}</th>)}
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id}>
                <td style={{ fontSize: 12, verticalAlign: 'middle' }}>
                  <strong>{p.label}</strong>
                  <div className="muted">{p.start_time}–{p.end_time}</div>
                </td>
                {days.map((day) => {
                  const matched = slots.filter(
                    (s) => s.day_of_week === day && s.start_time < p.end_time && s.end_time > p.start_time
                  )
                  if (matched.length === 0) {
                    return (
                      <td
                        key={day}
                        style={{
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          background: 'rgba(112,44,50,0.03)',
                          cursor: isAdmin ? 'pointer' : 'default',
                          fontSize: 11,
                        }}
                        onClick={() => {
                          if (!isAdmin) return
                          setAssignForm({
                            division_id: meta?.divisions?.[0]?.id || '',
                            subject_id: meta?.subjects?.[0]?.id || '',
                            room_id: '',
                            day_of_week: day,
                            start_time: p.start_time,
                            end_time: p.end_time,
                          })
                        }}
                      >
                        <span className="muted">Free{isAdmin ? ' +' : ''}</span>
                      </td>
                    )
                  }
                  return (
                    <td key={day} style={{ padding: 4, verticalAlign: 'top' }}>
                      {matched.map((s) => (
                        <div
                          key={s.id}
                          style={{
                            background: getSubjectColor(s.subject_name),
                            color: '#FFFFFF',
                            borderRadius: 8,
                            padding: '6px 8px',
                            marginBottom: 4,
                            fontSize: 11.5,
                            cursor: isAdmin ? 'pointer' : 'default',
                          }}
                          onClick={() => isAdmin && setEditingSlot({ ...s })}
                          title={isAdmin ? 'Click to edit period' : ''}
                        >
                          <div style={{ opacity: 0.9, fontSize: 10.5 }}>{s.start_time}–{s.end_time}</div>
                          <div style={{ fontWeight: 700 }}>{s.subject_name}</div>
                          <div>{s.class_label}</div>
                          <div style={{ opacity: 0.85, fontSize: 10.5 }}>Room: {s.room_name}</div>
                        </div>
                      ))}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detailed Day-wise List Table */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Detailed Period List</h3>
        <table>
          <thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Room</th>{isAdmin && <th>Action</th>}</tr></thead>
          <tbody>
            {slots.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.day_of_week}</strong></td>
                <td>{s.start_time}–{s.end_time}</td>
                <td>{s.class_label}</td>
                <td>{s.subject_name}</td>
                <td>{s.room_name}</td>
                {isAdmin && (
                  <td>
                    <div className="row-gap">
                      <button type="button" className="btn btn-sm" onClick={() => setEditingSlot({ ...s })}><Edit3 size={13} /> Edit</button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteSlot(s.id)}><Trash2 size={13} /></button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {slots.length === 0 && <tr><td colSpan={isAdmin ? 6 : 5} className="muted">No classes assigned to this teacher yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function StatMini({ label, value, danger = false }) {
  return (
    <div style={{ background: danger ? 'rgba(183,28,28,0.08)' : 'rgba(112,44,50,0.06)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: danger ? '#b71c1c' : '#60402F' }}>{value}</div>
      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
    </div>
  )
}
