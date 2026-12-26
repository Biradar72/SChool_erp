import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Schedule() {
  const [data, setData] = useState({ standard: '', schedule: [] })
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/erp/schedule')
      .then(setData)
      .catch((e) => setError(e.message))
  }, [])

  return (
    <div>
      <div className="page-header">
        <h1>Weekly Schedule {data.standard ? `(Standard ${data.standard})` : ''}</h1>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <table>
          <thead>
            <tr><th>Day</th><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th></tr>
          </thead>
          <tbody>
            {data.schedule.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.day}</strong></td>
                <td>{row.start_time} – {row.end_time}</td>
                <td>{row.subject}</td>
                <td>{row.teacher_name}</td>
                <td>{row.room}</td>
              </tr>
            ))}
            {!data.schedule.length && (
              <tr><td colSpan="5" className="muted">No schedule entries found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
