import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function PrivacyCenter({ activeChild }) {
  const [consent, setConsent] = useState(null)
  const [guarantees, setGuarantees] = useState([])
  const [myData, setMyData] = useState(null)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState('')

  function load() {
    if (!activeChild) return
    api(`/api/plus/privacy/consent?student_id=${activeChild.id}`).then((d) => {
      setConsent(d.consent)
      setGuarantees(d.guarantees || [])
    }).catch(() => {})
    api(`/api/plus/privacy/my-data?student_id=${activeChild.id}`).then(setMyData).catch(() => {})
  }
  useEffect(load, [activeChild?.id])

  async function saveConsent(nextAi, nextVoice) {
    await api('/api/plus/privacy/consent', {
      method: 'PUT',
      body: JSON.stringify({ student_id: activeChild.id, consent_ai_learning: nextAi, consent_voice_transient: nextVoice }),
    })
    setMsg('Parental consent preferences saved and logged.')
    load()
  }

  async function requestDeletion(e) {
    e.preventDefault()
    const r = await api('/api/plus/privacy/deletion-request', {
      method: 'POST',
      body: JSON.stringify({ student_id: activeChild.id, reason }),
    })
    setReason('')
    setMsg(r.message)
  }

  if (!activeChild) return <div className="card muted">Select a linked child to manage privacy &amp; consent.</div>

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>🔒 Child Privacy &amp; Parental Consent — {activeChild.full_name}</h1>
          <div className="muted">Built with Indian DPDP Act &amp; child-safety principles in mind (have qualified legal counsel review before launch).</div>
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Child-Safety Guarantees</h3>
          <ul>
            {guarantees.map((g, i) => <li key={i}>{g}</li>)}
          </ul>
        </div>

        <div className="card">
          <h3>Parental Consent Controls</h3>
          {consent && (
            <>
              <label className="row-gap" style={{ marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={Boolean(consent.consent_ai_learning)}
                  onChange={(e) => saveConsent(e.target.checked, Boolean(consent.consent_voice_transient))}
                  style={{ width: 18, height: 18 }}
                />
                <span>Allow RAG-grounded AI learning assistant &amp; writing explanations</span>
              </label>
              <label className="row-gap">
                <input
                  type="checkbox"
                  checked={Boolean(consent.consent_voice_transient)}
                  onChange={(e) => saveConsent(Boolean(consent.consent_ai_learning), e.target.checked)}
                  style={{ width: 18, height: 18 }}
                />
                <span>Allow transient browser voice input (no recordings stored)</span>
              </label>
              {consent.updated_at && <div className="muted" style={{ marginTop: 10 }}>Last updated: {consent.updated_at}</div>}
            </>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Stored Data Summary (Parent Access)</h3>
          {myData && (
            <ul>
              <li><strong>Profile:</strong> {myData.student?.full_name} ({myData.student?.reg_no})</li>
              <li><strong>Learning Stars:</strong> {myData.progress?.maths_stars || 0}</li>
              <li><strong>GK Correct:</strong> {myData.progress?.gk_correct || 0}</li>
              <li><strong>Abacus Sessions:</strong> {myData.abacus_attempts}</li>
              <li><strong>Writing Submissions:</strong> {myData.writing_submissions}</li>
              <li><strong>AI Topic History Entries:</strong> {myData.ai_history_count}</li>
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Data Retention / Deletion Request</h3>
          <p className="muted">Submit a logged request to the School Administrator to review or delete optional learning records.</p>
          <form onSubmit={requestDeletion}>
            <textarea rows="2" placeholder="Optional reason or note" value={reason} onChange={(e) => setReason(e.target.value)} style={{ marginBottom: 8 }} />
            <button className="btn btn-danger btn-sm">Submit Request</button>
          </form>
        </div>
      </div>
    </div>
  )
}
