import React, { useEffect, useState } from 'react'
import { Award, CheckCircle2, Globe, Lock, Plus, RefreshCw, Sparkles, Trophy } from 'lucide-react'
import { api } from '../api.js'

const TITLES = {
  'top-dashboard': 'Toppers Dashboard',
  'top-overall': 'Overall School Toppers',
  'top-standard': 'Standard-wise Toppers',
  'top-division': 'Division-wise Toppers',
  'top-subject': 'Subject-wise Toppers',
  'top-exam': 'Examination-wise Toppers',
  'top-year': 'Academic Year-wise Toppers',
  'top-merit': 'Merit List',
  'top-achievements': 'Student Achievements',
  'top-review': 'Review & Verification',
  'top-publish': 'Public Website Publication',
  'top-published': 'Published Toppers',
  'top-archived': 'Archived Toppers',
  'top-reports': 'Toppers Reports',
  'top-settings': 'Toppers Settings',
}

export default function ToppersManagementPage({ view = 'top-dashboard', user, onNavigate }) {
  const isRoot = Boolean(user?.is_root_admin)
  const [rows, setRows] = useState([])
  const [settings, setSettings] = useState({
    public_toppers_enabled: 'false',
    internal_visible_to_teachers: 'true',
    internal_visible_to_parents: 'true',
    min_percentage: '60',
    public_show_percentage: 'false',
    public_show_photo: 'true',
    public_show_class: 'true',
  })
  const [students, setStudents] = useState([])
  const [form, setForm] = useState({ student_id: '', category: 'Achievement', rank_no: '1', percentage: '', description: '', photo_url: '', parent_consent: false })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll() {
    api('/api/toppers/admin/all').then((d) => {
      setRows(d.toppers || [])
      if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings }))
    }).catch(() => {})
    api('/api/student-mgmt/students').then((d) => setStudents(d.students || [])).catch(() => {})
  }
  useEffect(loadAll, [view])

  async function calculateToppers() {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/toppers/admin/calculate', { method: 'POST' })
      setMsg(`Calculated toppers from verified marks: ${r.created} new pending record(s) created (shared ranks used for ties).`)
      loadAll()
    } catch (e) { setErr(e.message) }
  }

  async function addAchievement(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/toppers/admin/add', { method: 'POST', body: JSON.stringify(form) })
      setMsg('Achievement record added for review.')
      setForm({ student_id: '', category: 'Achievement', rank_no: '1', percentage: '', description: '', photo_url: '', parent_consent: false })
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function updateRecord(id, patch, okText) {
    setMsg(''); setErr('')
    try {
      await api(`/api/toppers/admin/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      setMsg(okText)
      loadAll()
    } catch (e) { setErr(e.message) }
  }

  async function saveSettings(next) {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/toppers/admin/settings', { method: 'PUT', body: JSON.stringify({ settings: next }) })
      setSettings(r.settings)
      setMsg('Toppers settings updated!')
    } catch (e) { setErr(e.message) }
  }

  const publicEnabled = settings.public_toppers_enabled === 'true'
  const approvedCount = rows.filter((r) => r.review_status === 'Approved').length
  const pendingCount = rows.filter((r) => r.review_status === 'Pending').length
  const pubCount = rows.filter((r) => r.is_published_public === 1 && r.review_status === 'Approved').length

  const filtered = rows.filter((r) => {
    if (view === 'top-review') return r.review_status === 'Pending'
    if (view === 'top-published') return r.is_published_public === 1 && r.review_status === 'Approved'
    if (view === 'top-archived') return r.review_status === 'Archived'
    if (view === 'top-overall') return r.category === 'Overall' && r.review_status !== 'Archived'
    if (view === 'top-standard') return r.category === 'Standard' && r.review_status !== 'Archived'
    if (view === 'top-division') return r.category === 'Division' && r.review_status !== 'Archived'
    if (view === 'top-subject') return r.category === 'Subject' && r.review_status !== 'Archived'
    if (view === 'top-exam') return r.category === 'Examination' && r.review_status !== 'Archived'
    if (view === 'top-achievements') return r.category === 'Achievement' && r.review_status !== 'Archived'
    return r.review_status !== 'Archived'
  })

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={24} /> {TITLES[view] || 'Toppers Management'}
          </h1>
          <div className="muted">
            Public Website Visibility: <strong>{publicEnabled ? 'ENABLED (Published Records Only)' : 'DISABLED (Private to School Portal)'}</strong>
          </div>
        </div>
        <div className="row-gap">
          <button type="button" className="btn btn-primary btn-sm" onClick={calculateToppers}>
            <Sparkles size={14} /> Auto-Calculate Toppers
          </button>
          <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* Master Public Publication Control Card */}
      {['top-dashboard', 'top-publish', 'top-settings'].includes(view) && (
        <div className="card" style={{ borderLeft: `4px solid ${publicEnabled ? '#1b5e20' : '#b71c1c'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                {publicEnabled ? <Globe size={18} color="#1b5e20" /> : <Lock size={18} color="#b71c1c" />}
                Public Website Topper Publication
              </h3>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {publicEnabled
                  ? 'Only Approved + Consent-Confirmed + Explicitly Published records appear on the public website.'
                  : 'Disabled — all topper records remain strictly private inside the school portal.'}
              </div>
            </div>
            {isRoot && (
              <button
                type="button"
                className={`btn btn-sm ${publicEnabled ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => saveSettings({ ...settings, public_toppers_enabled: publicEnabled ? 'false' : 'true' })}
              >
                {publicEnabled ? 'Disable Public Visibility' : 'Enable Public Visibility'}
              </button>
            )}
          </div>
          {isRoot && (
            <div className="row-gap" style={{ flexWrap: 'wrap', marginTop: 12, fontSize: 12.5 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input type="checkbox" checked={settings.public_show_class === 'true'} onChange={(e) => saveSettings({ ...settings, public_show_class: e.target.checked ? 'true' : 'false' })} />
                Show Class publicly
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input type="checkbox" checked={settings.public_show_percentage === 'true'} onChange={(e) => saveSettings({ ...settings, public_show_percentage: e.target.checked ? 'true' : 'false' })} />
                Show Percentage publicly
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input type="checkbox" checked={settings.public_show_photo === 'true'} onChange={(e) => saveSettings({ ...settings, public_show_photo: e.target.checked ? 'true' : 'false' })} />
                Show Authorised Photos publicly
              </label>
            </div>
          )}
        </div>
      )}

      {view === 'top-dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
          <Kpi label="Total Records" value={rows.length} />
          <Kpi label="Pending Review" value={pendingCount} color="#8a6d00" />
          <Kpi label="Approved (Internal)" value={approvedCount} color="#1b5e20" />
          <Kpi label="Published Publicly" value={pubCount} color="#1d4ed8" />
        </div>
      )}

      {/* Manual Achievement Entry */}
      {['top-achievements', 'top-dashboard'].includes(view) && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Add Student Achievement / Topper Record</h3>
          <form onSubmit={addAchievement} className="form-row">
            <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} required>
              <option value="">Select Student</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.class_label})</option>)}
            </select>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option>Overall</option><option>Standard</option><option>Division</option><option>Subject</option>
              <option>Examination</option><option>Improvement</option><option>Perfect Attendance</option><option>Achievement</option>
            </select>
            <input type="number" min="1" placeholder="Rank" value={form.rank_no} onChange={(e) => setForm({ ...form, rank_no: e.target.value })} style={{ width: 70 }} />
            <input type="number" placeholder="%" value={form.percentage} onChange={(e) => setForm({ ...form, percentage: e.target.value })} style={{ width: 75 }} />
            <input placeholder="Description / Award" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <input type="checkbox" checked={form.parent_consent} onChange={(e) => setForm({ ...form, parent_consent: e.target.checked })} />
              Parent Consent
            </label>
            <button className="btn btn-primary btn-sm"><Plus size={13} /> Add Record</button>
          </form>
        </div>
      )}

      {/* Records Table */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>{TITLES[view] || 'Toppers List'} ({filtered.length})</h3>
        <table>
          <thead><tr><th>Rank</th><th>Student / Class</th><th>Category</th><th>%</th><th>Consent</th><th>Status</th><th>Public</th><th>Actions</th></tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td><strong>#{r.rank_no}</strong></td>
                <td><strong>{r.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{r.class_label} · {r.description}</div></td>
                <td>{r.category}</td>
                <td>{r.percentage}%</td>
                <td>
                  <button type="button" className={`btn btn-sm ${r.parent_consent ? 'btn-primary' : ''}`} onClick={() => updateRecord(r.id, { parent_consent: !r.parent_consent }, 'Consent status updated.')}>
                    {r.parent_consent ? 'Verified' : 'No Consent'}
                  </button>
                </td>
                <td><span className={`badge ${r.review_status === 'Approved' ? 'badge-green' : r.review_status === 'Archived' ? 'badge-red' : 'badge-gold'}`}>{r.review_status}</span></td>
                <td><span className={`badge ${r.is_published_public ? 'badge-blue' : 'badge-gold'}`}>{r.is_published_public ? 'Public' : 'Internal'}</span></td>
                <td className="row-gap" style={{ flexWrap: 'wrap' }}>
                  {r.review_status === 'Pending' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => updateRecord(r.id, { review_status: 'Approved' }, 'Topper approved for internal view.')}>
                      <CheckCircle2 size={12} /> Approve
                    </button>
                  )}
                  {isRoot && r.review_status === 'Approved' && (
                    <button
                      type="button"
                      className={`btn btn-sm ${r.is_published_public ? 'btn-danger' : 'btn-primary'}`}
                      onClick={() => updateRecord(r.id, { is_published_public: !r.is_published_public }, r.is_published_public ? 'Unpublished from website.' : 'Published to public website!')}
                    >
                      {r.is_published_public ? 'Unpublish' : 'Publish Publicly'}
                    </button>
                  )}
                  {r.review_status !== 'Archived' && (
                    <button type="button" className="btn btn-sm" onClick={() => updateRecord(r.id, { review_status: 'Archived', is_published_public: false }, 'Archived.')}>Archive</button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={8} className="muted">No records found. Click <strong>Auto-Calculate Toppers</strong> or add an achievement above.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function InternalToppersView() {
  const [rows, setRows] = useState([])
  useEffect(() => {
    api('/api/toppers/internal').then((d) => setRows(d.toppers || [])).catch(() => {})
  }, [])
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Award size={24} /> School Toppers &amp; Achievers</h1>
          <div className="muted">Approved internal achievements — B.T. Shahani Navin Hind English Primary School</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        {rows.map((r) => (
          <div key={r.id} className="card" style={{ textAlign: 'center', borderTop: '4px solid #702C32' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#702C32' }}>Rank #{r.rank_no} · {r.category}</div>
            <h3 style={{ margin: '6px 0 2px' }}>{r.student_name}</h3>
            <div className="muted" style={{ fontSize: 12 }}>{r.class_label}</div>
            {r.description && <div style={{ fontSize: 12, marginTop: 6 }}>{r.description}</div>}
          </div>
        ))}
        {rows.length === 0 && <div className="card muted">No approved topper records published internally yet.</div>}
      </div>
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
