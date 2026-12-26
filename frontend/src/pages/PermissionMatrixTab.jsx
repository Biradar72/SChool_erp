import React, { useEffect, useState } from 'react'
import { CheckSquare, Save, ShieldCheck } from 'lucide-react'
import { api } from '../api.js'

const ACTION_LABELS = {
  view: 'View',
  add: 'Add',
  edit: 'Edit',
  delete: 'Delete',
  approve: 'Approve',
}

export default function PermissionMatrixTab({ subAdmins }) {
  const [catalog, setCatalog] = useState({
    modules: [],
    actions: [],
    standards: [],
    divisions: [],
    subjects: [],
    academic_years: [],
    departments: [],
  })
  const [selectedId, setSelectedId] = useState('')
  const [matrix, setMatrix] = useState({})
  const [scopes, setScopes] = useState({
    all_standards: true,
    all_divisions: true,
    all_subjects: true,
    all_academic_years: true,
    all_departments: true,
    standard_ids: [],
    division_ids: [],
    subject_ids: [],
    academic_year_ids: [],
    department_names: [],
    can_export_reports: false,
    can_approve_publish_content: false,
    can_access_financials: false,
  })
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    api('/api/root-admin/scope-catalog').then((d) => setCatalog(d)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedId && subAdmins.length > 0) {
      setSelectedId(String(subAdmins[0].id))
    }
  }, [subAdmins, selectedId])

  useEffect(() => {
    if (!selectedId) return
    setLoading(true); setMsg(''); setErr('')
    api(`/api/root-admin/sub-admins/${selectedId}/permissions`)
      .then((d) => {
        setMatrix(d.matrix || {})
        setScopes(d.scopes || {})
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false))
  }, [selectedId])

  function toggleCell(modKey, action) {
    setMatrix((prev) => ({
      ...prev,
      [modKey]: {
        ...(prev[modKey] || {}),
        [action]: !prev[modKey]?.[action],
      },
    }))
  }

  function setRowAll(modKey, val) {
    setMatrix((prev) => {
      const nextRow = {}
      for (const a of catalog.actions) nextRow[a] = val
      return { ...prev, [modKey]: nextRow }
    })
  }

  function toggleScopeId(field, id) {
    setScopes((prev) => {
      const list = Array.isArray(prev[field]) ? prev[field] : []
      return {
        ...prev,
        [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      }
    })
  }

  async function save() {
    if (!selectedId) return
    setMsg(''); setErr('')
    try {
      await api(`/api/root-admin/sub-admins/${selectedId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ matrix, scopes }),
      })
      setMsg('Module-action permissions and data scope saved.')
    } catch (e) {
      setErr(e.message)
    }
  }

  if (subAdmins.length === 0) {
    return (
      <div className="card">
        <h3>Permission Matrix</h3>
        <div className="muted">Create a Sub Admin account first to configure module-level permissions and data scopes.</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} /> Module × Action Permission Matrix
            </h3>
            <div className="muted" style={{ fontSize: 12 }}>
              Control exact View, Add, Edit, Delete, and Approve rights plus standard/division/subject scope for each Sub Admin.
            </div>
          </div>
          <div className="row-gap">
            <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              {subAdmins.map((sa) => (
                <option key={sa.id} value={sa.id}>{sa.full_name} ({sa.department || sa.email})</option>
              ))}
            </select>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={loading}>
              <Save size={14} /> Save Permissions
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table>
            <thead>
              <tr>
                <th>Module</th>
                {catalog.actions.map((a) => (
                  <th key={a} style={{ textAlign: 'center' }}>{ACTION_LABELS[a] || a}</th>
                ))}
                <th style={{ textAlign: 'center' }}>Quick</th>
              </tr>
            </thead>
            <tbody>
              {catalog.modules.map((m) => (
                <tr key={m.key}>
                  <td><strong>{m.label}</strong></td>
                  {catalog.actions.map((a) => (
                    <td key={a} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(matrix[m.key]?.[a])}
                        onChange={() => toggleCell(m.key, a)}
                        aria-label={`${m.label} ${a}`}
                      />
                    </td>
                  ))}
                  <td style={{ textAlign: 'center' }}>
                    <div className="row-gap" style={{ justifyContent: 'center' }}>
                      <button type="button" className="btn btn-sm" onClick={() => setRowAll(m.key, true)}>All</button>
                      <button type="button" className="btn btn-sm" onClick={() => setRowAll(m.key, false)}>None</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckSquare size={18} /> Special Controls
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(scopes.can_export_reports)}
              onChange={(e) => setScopes({ ...scopes, can_export_reports: e.target.checked })}
            />
            <span>Can export reports</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(scopes.can_approve_publish_content)}
              onChange={(e) => setScopes({ ...scopes, can_approve_publish_content: e.target.checked })}
            />
            <span>Can approve or publish content</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(scopes.can_access_financials)}
              onChange={(e) => setScopes({ ...scopes, can_access_financials: e.target.checked })}
            />
            <span>Can access financial information</span>
          </label>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <ScopeBox
          title="Standards Scope"
          allChecked={Boolean(scopes.all_standards)}
          onToggleAll={(v) => setScopes({ ...scopes, all_standards: v })}
          items={catalog.standards.map((s) => ({ id: s.id, label: s.label }))}
          selectedIds={scopes.standard_ids || []}
          onToggleItem={(id) => toggleScopeId('standard_ids', id)}
        />
        <ScopeBox
          title="Divisions Scope"
          allChecked={Boolean(scopes.all_divisions)}
          onToggleAll={(v) => setScopes({ ...scopes, all_divisions: v })}
          items={catalog.divisions.map((d) => ({ id: d.id, label: `${d.standard_label}-${d.name}` }))}
          selectedIds={scopes.division_ids || []}
          onToggleItem={(id) => toggleScopeId('division_ids', id)}
        />
        <ScopeBox
          title="Subjects Scope"
          allChecked={Boolean(scopes.all_subjects)}
          onToggleAll={(v) => setScopes({ ...scopes, all_subjects: v })}
          items={catalog.subjects.map((s) => ({ id: s.id, label: s.name }))}
          selectedIds={scopes.subject_ids || []}
          onToggleItem={(id) => toggleScopeId('subject_ids', id)}
        />
        <ScopeBox
          title="Academic Years Scope"
          allChecked={scopes.all_academic_years !== false}
          onToggleAll={(v) => setScopes({ ...scopes, all_academic_years: v })}
          items={(catalog.academic_years || []).map((ay) => ({ id: ay.id, label: ay.name }))}
          selectedIds={scopes.academic_year_ids || []}
          onToggleItem={(id) => toggleScopeId('academic_year_ids', id)}
        />
        <ScopeBox
          title="Departments Scope"
          allChecked={scopes.all_departments !== false}
          onToggleAll={(v) => setScopes({ ...scopes, all_departments: v })}
          items={(catalog.departments || []).map((d) => ({ id: d, label: d }))}
          selectedIds={scopes.department_names || []}
          onToggleItem={(id) => toggleScopeId('department_names', id)}
        />
      </div>

      <div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={loading}>
          <Save size={15} /> Save Permission Matrix &amp; Scope
        </button>
      </div>
    </div>
  )
}

function ScopeBox({ title, allChecked, onToggleAll, items, selectedIds, onToggleItem }) {
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input type="checkbox" checked={allChecked} onChange={(e) => onToggleAll(e.target.checked)} />
          <span>Allow All</span>
        </label>
      </div>
      {allChecked ? (
        <div className="muted" style={{ fontSize: 12 }}>Unrestricted — this Sub Admin can access all items.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(115px, 1fr))', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
          {items.map((it) => (
            <label key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={selectedIds.includes(it.id)}
                onChange={() => onToggleItem(it.id)}
              />
              <span>{it.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
