import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export function ClassWiseAttendanceView({ meta }) {
  const [ayId, setAyId] = useState('')
  const [stdId, setStdId] = useState('')
  const [divId, setDivId] = useState('')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10))
  const [data, setData] = useState({ counts: { total: 0, present: 0, absent: 0 }, students: [], comparison: [] })

  const divisions = meta?.divisions || []
  const standards = meta?.standards || []

  useEffect(() => {
    if (!divId && divisions.length > 0) {
      const first = divisions.find((d) => d.class_label.includes('5-A')) || divisions[0]
      setStdId(String(first.standard_id))
      setDivId(String(first.id))
    }
  }, [divisions.length])

  useEffect(() => {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate })
    if (divId) qs.set('division_id', divId)
    api(`/api/attendance-mgmt/class-view?${qs.toString()}`).then((d) => setData(d)).catch(() => {})
  }, [divId, startDate, endDate])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Academic Year</span>
            <select value={ayId} onChange={(e) => setAyId(e.target.value)}>
              <option value="">Active Year</option>
              {(meta?.academic_years || []).map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Standard</span>
            <select value={stdId} onChange={(e) => {
              const s = e.target.value
              setStdId(s)
              const first = divisions.find((d) => String(d.standard_id) === s)
              setDivId(first ? String(first.id) : '')
            }}>
              {standards.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Division</span>
            <select value={divId} onChange={(e) => setDivId(e.target.value)}>
              {divisions.filter((d) => !stdId || String(d.standard_id) === stdId).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>From Date</span>
            <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value) }} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>To Date</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginTop: 14 }}>
          <Mini label="Total" value={data.counts?.total || 0} />
          <Mini label="Present" value={data.counts?.present || 0} color="#1b5e20" />
          <Mini label="Absent" value={data.counts?.absent || 0} color="#b71c1c" />
          <Mini label="Late" value={data.counts?.late || 0} color="#8a6d00" />
          <Mini label="On Leave" value={data.counts?.on_leave || 0} />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{data.division?.class_label || 'Selected Class'} — Attendance Roster</h3>
        <table>
          <thead><tr><th>Student</th><th>Roll No.</th><th>Reg No.</th><th>Status</th><th>Remarks</th></tr></thead>
          <tbody>
            {(data.students || []).map((s) => (
              <tr key={s.student_id}>
                <td><strong>{s.full_name}</strong></td>
                <td>{String(s.roll_no).padStart(2, '0')}</td>
                <td>{s.reg_no}</td>
                <td><span className={`badge ${s.status === 'Present' ? 'badge-green' : s.status === 'Absent' ? 'badge-red' : 'badge-gold'}`}>{s.status}</span></td>
                <td style={{ fontSize: 12 }}>{s.remarks || '—'}</td>
              </tr>
            ))}
            {(data.students || []).length === 0 && <tr><td colSpan={5} className="muted">No active students enrolled in this division.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Class Comparison Across All Divisions ({startDate}{endDate !== startDate ? ` → ${endDate}` : ''})</h3>
        <div style={{ display: 'grid', gap: 8 }}>
          {(data.comparison || []).filter((c) => c.total_records > 0).map((c) => (
            <div key={c.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                <strong>{c.class_label}</strong>
                <span>{c.pct}% ({c.present_records}/{c.total_records})</span>
              </div>
              <div style={{ height: 8, background: 'rgba(112,44,50,0.14)', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{ width: `${c.pct}%`, height: '100%', background: '#702C32' }} />
              </div>
            </div>
          ))}
          {(data.comparison || []).filter((c) => c.total_records > 0).length === 0 && (
            <div className="muted">No attendance records found in this date range yet.</div>
          )}
        </div>
      </div>
    </div>
  )
}

export function StudentWiseAttendanceView({ students, month }) {
  const [query, setQuery] = useState('')
  const [stdFilter, setStdFilter] = useState('')
  const [divFilter, setDivFilter] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [profile, setProfile] = useState(null)

  const filtered = (students || []).filter((s) => {
    const q = query.trim().toLowerCase()
    const matchQ = !q || s.full_name.toLowerCase().includes(q) || (s.reg_no || '').toLowerCase().includes(q) || String(s.id) === q
    const matchS = !stdFilter || s.standard_label === stdFilter
    const matchD = !divFilter || s.division_name === divFilter
    return matchQ && matchS && matchD
  })

  useEffect(() => {
    if (!selectedId && filtered.length > 0) setSelectedId(String(filtered[0].id))
  }, [filtered.length])

  useEffect(() => {
    if (!selectedId) return
    api(`/api/attendance-mgmt/student-profile/${selectedId}?month=${month}`).then((d) => setProfile(d)).catch(() => {})
  }, [selectedId, month])

  const stdOptions = [...new Set((students || []).map((s) => s.standard_label).filter(Boolean))]
  const divOptions = [...new Set((students || []).map((s) => s.division_name).filter(Boolean))]

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
          <input placeholder="Search Name, Reg No., or Student ID" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={stdFilter} onChange={(e) => setStdFilter(e.target.value)}>
            <option value="">All Standards</option>
            {stdOptions.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={divFilter} onChange={(e) => setDivFilter(e.target.value)}>
            <option value="">All Divisions</option>
            {divOptions.map((d) => <option key={d}>{d}</option>)}
          </select>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            {filtered.map((s) => <option key={s.id} value={s.id}>{s.full_name} (#{s.id} · {s.reg_no})</option>)}
          </select>
        </div>
      </div>

      {profile && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{profile.student.full_name} — {profile.student.class_label} ({profile.student.reg_no})</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
              <Mini label="Total Working Days" value={profile.summary.total_working_days} />
              <Mini label="Present Days" value={profile.summary.present_days} color="#1b5e20" />
              <Mini label="Absent Days" value={profile.summary.absent_days} color="#b71c1c" />
              <Mini label="Approved Leave" value={profile.summary.approved_leave_days} color="#8a6d00" />
              <Mini label="Late Arrivals" value={profile.summary.late_arrivals} color="#8a6d00" />
              <Mini label="Half Days" value={profile.summary.half_days} />
              <Mini label={`Monthly % (${profile.month})`} value={`${profile.summary.monthly_pct}%`} color="#702C32" />
              <Mini label="Annual %" value={`${profile.summary.annual_pct}%`} color="#702C32" />
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Date-wise Attendance History</h3>
            <table>
              <thead><tr><th>Date</th><th>Status</th><th>Remarks</th><th>Marked By</th></tr></thead>
              <tbody>
                {(profile.history || []).map((h) => (
                  <tr key={h.id}>
                    <td>{h.date}</td>
                    <td><span className={`badge ${h.status === 'Present' ? 'badge-green' : h.status === 'Absent' ? 'badge-red' : 'badge-gold'}`}>{h.status}</span></td>
                    <td style={{ fontSize: 12 }}>{h.remarks || '—'}</td>
                    <td style={{ fontSize: 12 }}>{h.marked_by_name || '—'}</td>
                  </tr>
                ))}
                {(profile.history || []).length === 0 && <tr><td colSpan={4} className="muted">No attendance records yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Attendance Correction History</h3>
            <table>
              <thead><tr><th>Date</th><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {(profile.corrections || []).map((c) => (
                  <tr key={c.id}>
                    <td>{c.date}</td><td>{c.current_status}</td><td><strong>{c.requested_status}</strong></td><td>{c.reason}</td>
                    <td><span className={`badge ${c.status === 'Approved' ? 'badge-green' : c.status === 'Rejected' ? 'badge-red' : 'badge-gold'}`}>{c.status}</span></td>
                  </tr>
                ))}
                {(profile.corrections || []).length === 0 && <tr><td colSpan={5} className="muted">No corrections recorded for this student.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function Mini({ label, value, color = '#60402F' }) {
  return (
    <div style={{ background: 'rgba(112,44,50,0.06)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
      <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
    </div>
  )
}
