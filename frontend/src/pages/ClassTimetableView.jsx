import React, { useEffect, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { api } from '../api.js'

const PASTEL_BG = [
  { bg: '#FBE4E6', border: '#702C32' },
  { bg: '#E6F2EC', border: '#2E6F40' },
  { bg: '#F7ECD8', border: '#8C6239' },
  { bg: '#E6EEF7', border: '#3A5A78' },
  { bg: '#F1E8F5', border: '#5B3A6B' },
  { bg: '#FBEAD9', border: '#9A4D2A' },
]

function getCardStyle(subjectName = '') {
  let h = 0
  for (let i = 0; i < subjectName.length; i++) h = (h * 31 + subjectName.charCodeAt(i)) >>> 0
  return PASTEL_BG[h % PASTEL_BG.length]
}

export default function ClassTimetableView({ meta, defaultDivisionId = null, lockToDivision = false }) {
  const divisions = meta?.divisions || []
  const standards = [...new Map(divisions.map((d) => [d.std_number, { std_number: d.std_number, label: `Standard ${d.std_number}` }])).values()]
    .sort((a, b) => a.std_number - b.std_number)

  const [selectedStd, setSelectedStd] = useState('')
  const [selectedDivId, setSelectedDivId] = useState(defaultDivisionId ? String(defaultDivisionId) : '')
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (defaultDivisionId) {
      setSelectedDivId(String(defaultDivisionId))
      const found = divisions.find((d) => Number(d.id) === Number(defaultDivisionId))
      if (found) setSelectedStd(String(found.std_number))
    } else if (!selectedStd && standards.length > 0) {
      const firstStd = standards.find((s) => s.std_number === 5) || standards[0]
      setSelectedStd(String(firstStd.std_number))
      const firstDiv = divisions.find((d) => d.std_number === firstStd.std_number)
      if (firstDiv) setSelectedDivId(String(firstDiv.id))
    }
  }, [defaultDivisionId, divisions.length])

  const divsForStd = divisions.filter((d) => String(d.std_number) === selectedStd)

  useEffect(() => {
    if (!selectedDivId) return
    setErr('')
    api(`/api/timetable-mgmt/class/${selectedDivId}`)
      .then((d) => setData(d))
      .catch((e) => setErr(e.message))
  }, [selectedDivId])

  function exportCsv() {
    if (!data) return
    const lines = ['Day,Start,End,Subject,Teacher,Room,Changed']
    for (const s of data.slots || []) {
      const ch = s.changed_info ? `Sub: ${s.changed_info.substitute_teacher_name} (${s.changed_info.sub_date})` : ''
      lines.push(`${s.day_of_week},${s.start_time},${s.end_time},"${s.subject_name}","${s.teacher_name}","${s.room_name}","${ch}"`)
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(data.division?.class_label || 'class').replace(/\s+/g, '_')}_timetable.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const days = data?.days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const periods = data?.periods || []
  const slots = data?.slots || []

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            {!lockToDivision && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <strong>Standard:</strong>
                  <select
                    value={selectedStd}
                    onChange={(e) => {
                      const std = e.target.value
                      setSelectedStd(std)
                      const first = divisions.find((d) => String(d.std_number) === std)
                      setSelectedDivId(first ? String(first.id) : '')
                    }}
                  >
                    {standards.map((s) => <option key={s.std_number} value={s.std_number}>{s.label}</option>)}
                  </select>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <strong>Division:</strong>
                  <select value={selectedDivId} onChange={(e) => setSelectedDivId(e.target.value)}>
                    {divsForStd.map((d) => <option key={d.id} value={d.id}>{d.division_name}</option>)}
                  </select>
                </label>
              </>
            )}
            {data?.division && (
              <strong style={{ fontSize: 16, color: '#60402F' }}>{data.division.class_label} Weekly Timetable</strong>
            )}
          </div>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={exportCsv}><Download size={14} /> Download CSV</button>
            <button type="button" className="btn btn-sm" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </div>

      {/* Complete Weekly Grid (includes Break rows + Changed/Substituted highlights) */}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table style={{ minWidth: 820 }}>
          <thead>
            <tr>
              <th style={{ width: 120 }}>Period / Time</th>
              {days.map((d) => <th key={d} style={{ textAlign: 'center' }}>{d.slice(0, 3)}</th>)}
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => {
              if (p.is_break === 1) {
                return (
                  <tr key={p.id} style={{ background: 'rgba(112, 44, 50, 0.08)' }}>
                    <td colSpan={days.length + 1} style={{ textAlign: 'center', fontWeight: 700, color: '#60402F', padding: '8px 10px' }}>
                      {p.label} · {p.start_time} – {p.end_time}
                    </td>
                  </tr>
                )
              }
              return (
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
                        <td key={day} style={{ textAlign: 'center', verticalAlign: 'middle', fontSize: 11, background: 'rgba(112,44,50,0.02)' }}>
                          <span className="muted">—</span>
                        </td>
                      )
                    }
                    return (
                      <td key={day} style={{ padding: 4, verticalAlign: 'top' }}>
                        {matched.map((s) => {
                          const cs = getCardStyle(s.subject_name)
                          return (
                            <div
                              key={s.id}
                              style={{
                                background: cs.bg,
                                borderLeft: `4px solid ${cs.border}`,
                                borderRadius: 6,
                                padding: '6px 8px',
                                marginBottom: 4,
                                fontSize: 11.5,
                              }}
                            >
                              <div style={{ fontWeight: 700, color: '#60402F' }}>{s.subject_name}</div>
                              <div style={{ fontSize: 11 }}>{s.room_name}</div>
                              <div className="muted" style={{ fontSize: 11 }}>{s.teacher_name}</div>
                              {s.changed_info && (
                                <span className="badge badge-red" style={{ marginTop: 3, fontSize: 10 }}>
                                  Changed: {s.changed_info.substitute_teacher_name}
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
