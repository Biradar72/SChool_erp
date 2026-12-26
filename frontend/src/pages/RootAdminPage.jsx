import React, { useEffect, useState } from 'react'
import {
  Activity,
  Archive,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import { api } from '../api.js'
import PermissionMatrixTab from './PermissionMatrixTab.jsx'

const DEFAULT_NEW_PERMS = ['manage_students', 'manage_academics', 'manage_comms']
const DEFAULT_NEW_SECTIONS = ['dashboard', 'students', 'timetable', 'attendance', 'homework', 'marks', 'comms']
const DEPARTMENTS = [
  'Administration',
  'Academics',
  'Finance & Accounts',
  'Admissions',
  'Examinations',
  'Operations & Transport',
  'Library',
  'IT & Smart Learning',
]

function emptySubAdminForm() {
  return {
    full_name: '',
    email: '',
    phone: '',
    username: '',
    department: 'Administration',
    designation: '',
    employee_id: '',
    profile_photo_url: '',
    account_status: 'Invited',
    permissions: DEFAULT_NEW_PERMS,
    allowed_sections: DEFAULT_NEW_SECTIONS,
  }
}

export default function RootAdminPage({ view = 'admin-overview', onNavigate }) {
  const [tab, setTab] = useState('overview')
  const [users, setUsers] = useState([])
  const [catalog, setCatalog] = useState({ permissions: [], sections: [] })
  const [roleTemplates, setRoleTemplates] = useState([])
  const [tplForm, setTplForm] = useState({ name: '', department: '', description: '', permissions: [], allowed_sections: [] })
  const [editingTplId, setEditingTplId] = useState(null)
  const [assigningTpl, setAssigningTpl] = useState(null)
  const [assignUserIds, setAssignUserIds] = useState([])
  const [activities, setActivities] = useState([])
  const [monitoringSummary, setMonitoringSummary] = useState([])
  const [securityAlertCount, setSecurityAlertCount] = useState(0)
  const [activityCategory, setActivityCategory] = useState('all')
  const [activityScope, setActivityScope] = useState('sub_admins')
  const [activityUserId, setActivityUserId] = useState('')
  const [settings, setSettings] = useState({
    school_name: '',
    allow_sub_admin_exports: 'false',
    maintenance_mode: 'false',
    session_timeout_hours: '8',
    enforce_sub_admin_section_locks: 'true',
    require_admin_2fa: 'false',
    password_min_length: '8',
    password_require_uppercase: 'true',
    password_require_number: 'true',
    password_require_symbol: 'false',
  })
  const [activeSessions, setActiveSessions] = useState([])

  const [form, setForm] = useState(emptySubAdminForm)
  const [showCreateAccess, setShowCreateAccess] = useState(true)
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState(null)
  const [viewingProfile, setViewingProfile] = useState(null)
  const [inviteBanner, setInviteBanner] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadUsers(includeArchived = showArchived) {
    const q = includeArchived ? '?include_archived=true' : ''
    api(`/api/root-admin/users${q}`).then((d) => setUsers(d.users || [])).catch((e) => setErr(e.message))
  }
  function loadCatalog() {
    api('/api/root-admin/catalog').then((d) => {
      setCatalog({ permissions: d.permissions || [], sections: d.sections || [] })
      setRoleTemplates(d.role_templates || [])
    }).catch(() => {})
  }

  function applyRoleTemplate(templateId, setter) {
    const tpl = roleTemplates.find((t) => String(t.id) === String(templateId))
    if (!tpl) return
    setter((prev) => ({
      ...prev,
      department: tpl.department,
      designation: tpl.name,
      permissions: [...tpl.permissions],
      allowed_sections: [...tpl.allowed_sections],
    }))
  }

  async function saveRoleTemplate(e) {
    e.preventDefault()
    if (editingTplId) {
      const current = roleTemplates.find((t) => t.id === editingTplId)
      const note = current?.assigned_count > 0
        ? ` (${current.assigned_count} Sub Admin(s) currently use this role.)`
        : ''
      if (!window.confirm(`Confirm updating role "${tplForm.name}"?${note} This change will be recorded in the audit log.`)) return
    }
    setMsg(''); setErr('')
    try {
      const url = editingTplId
        ? `/api/root-admin/role-templates/${editingTplId}`
        : '/api/root-admin/role-templates'
      const method = editingTplId ? 'PATCH' : 'POST'
      const r = await api(url, { method, body: JSON.stringify(tplForm) })
      setRoleTemplates(r.role_templates || [])
      setMsg(editingTplId ? `Updated custom role: ${tplForm.name}` : `Created custom role: ${tplForm.name}`)
      setTplForm({ name: '', department: '', description: '', permissions: [], allowed_sections: [] })
      setEditingTplId(null)
    } catch (error) { setErr(error.message) }
  }

  async function duplicateRoleTemplate(t) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/role-templates/${t.id}/duplicate`, { method: 'POST' })
      setRoleTemplates(r.role_templates || [])
      setMsg(`Duplicated role: ${r.name}`)
    } catch (error) { setErr(error.message) }
  }

  async function bulkAssignRoleTemplate() {
    if (!assigningTpl || assignUserIds.length === 0) return
    if (!window.confirm(`Assign role "${assigningTpl.name}" to ${assignUserIds.length} selected Sub Admin(s)? This updates their department, designation, permissions, and sections and is logged in the audit log.`)) return
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/role-templates/${assigningTpl.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ user_ids: assignUserIds }),
      })
      setRoleTemplates(r.role_templates || [])
      setMsg(`Assigned "${assigningTpl.name}" to ${r.assigned} Sub Admin(s).`)
      setAssigningTpl(null)
      setAssignUserIds([])
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  function editRoleTemplate(t) {
    setEditingTplId(t.id)
    setTplForm({
      name: t.name,
      department: t.department,
      description: t.description || '',
      permissions: [...(t.permissions || [])],
      allowed_sections: [...(t.allowed_sections || [])],
    })
  }

  async function deleteRoleTemplate(t) {
    if (!window.confirm(`Delete custom role "${t.name}"?`)) return
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/role-templates/${t.id}`, { method: 'DELETE' })
      setRoleTemplates(r.role_templates || [])
      if (editingTplId === t.id) {
        setEditingTplId(null)
        setTplForm({ name: '', department: '', description: '', permissions: [], allowed_sections: [] })
      }
      setMsg(`Deleted role template: ${t.name}`)
    } catch (error) { setErr(error.message) }
  }
  function loadActivities(scope = activityScope, uid = activityUserId, category = activityCategory) {
    const qs = new URLSearchParams({ scope, category, limit: '120' })
    if (uid) qs.set('user_id', uid)
    api(`/api/root-admin/monitoring?${qs.toString()}`)
      .then((d) => {
        setActivities(d.activities || [])
        setMonitoringSummary(d.summary || [])
        setSecurityAlertCount(d.security_alert_count || 0)
      })
      .catch((e) => setErr(e.message))
  }
  function loadSettings() {
    api('/api/root-admin/settings')
      .then((d) => { if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings })) })
      .catch((e) => setErr(e.message))
    api('/api/root-admin/sessions')
      .then((d) => setActiveSessions(d.sessions || []))
      .catch(() => {})
  }

  async function revokeOneSession(s) {
    setMsg(''); setErr('')
    try {
      await api(`/api/root-admin/sessions/${s.id}`, { method: 'DELETE' })
      setMsg(`Revoked session: ${s.full_name} (${s.device_label})`)
      loadSettings()
    } catch (error) { setErr(error.message) }
  }

  useEffect(() => {
    loadCatalog()
    loadUsers()
    loadSettings()
  }, [])

  useEffect(() => {
    const map = {
      'admin-overview': 'overview',
      'admin-create': 'create',
      'admin-all': 'accounts',
      'admin-departments': 'roles',
      'admin-permissions': 'matrix',
      'admin-logs': 'activities',
      'admin-sessions': 'sessions',
      'admin-invitations': 'invitations',
      'admin-suspended': 'suspended',
      'admin-settings': 'settings',
    }
    if (map[view]) setTab(map[view])
    if (view === 'admin-suspended') loadUsers(true)
    if (view === 'admin-invitations' || view === 'admin-all' || view === 'admin-overview') loadUsers(showArchived)
    if (view === 'admin-sessions' || view === 'admin-logs' || view === 'admin-overview') {
      loadActivities(activityScope, activityUserId, activityCategory)
    }
    if (view === 'admin-sessions' || view === 'admin-settings' || view === 'admin-overview') {
      loadSettings()
    }
  }, [view])

  useEffect(() => {
    if (tab === 'activities' || tab === 'sessions') loadActivities(activityScope, activityUserId, activityCategory)
  }, [tab, activityScope, activityUserId, activityCategory])

  function toggleListItem(list, item) {
    return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
  }

  function handlePhotoUpload(e, onPick) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErr('Profile photo must be PNG, JPEG, or WebP.')
      return
    }
    if (file.size > 500 * 1024) {
      setErr('Profile photo must be 500 KB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => onPick(String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text)
      setMsg('Invitation link copied to clipboard.')
    } catch {
      setMsg('Select and copy the invitation link manually.')
    }
  }

  async function createSubAdmin(e) {
    e.preventDefault()
    setMsg(''); setErr(''); setInviteBanner(null)
    try {
      const r = await api('/api/root-admin/sub-admins', {
        method: 'POST',
        body: JSON.stringify(form),
      })
      setMsg(`Sub Admin invited: ${r.full_name} (${r.email}) — they will set their own password via the secure link.`)
      setInviteBanner({
        email: r.email,
        link: r.invitation?.link,
        expires_at: r.invitation?.expires_at,
        delivery_mode: r.invitation?.delivery_mode,
      })
      setForm(emptySubAdminForm())
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function viewProfile(u) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/sub-admins/${u.id}`)
      setViewingProfile(r.profile)
    } catch (error) { setErr(error.message) }
  }

  async function suspendAccount(u) {
    const reason = window.prompt(`Security reason for suspending ${u.full_name}:`, 'Suspended for security review')
    if (reason === null) return
    setMsg(''); setErr('')
    try {
      await api(`/api/root-admin/sub-admins/${u.id}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
      setMsg(`Suspended ${u.email} and logged out all devices.`)
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function revokeSessions(u) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/sub-admins/${u.id}/revoke-sessions`, { method: 'POST' })
      setMsg(r.message || `All active sessions revoked for ${u.email}.`)
    } catch (error) { setErr(error.message) }
  }

  function startEdit(u) {
    setViewingProfile(null)
    setMsg(''); setErr('')
    setEditing({
      id: u.id,
      full_name: u.full_name || '',
      email: u.email || '',
      phone: u.phone || '',
      username: u.username || u.email || '',
      department: u.department || 'Administration',
      designation: u.designation || '',
      employee_id: u.employee_id || '',
      profile_photo_url: u.profile_photo_url || '',
      account_status: u.account_status || (u.is_active ? 'Active' : 'Disabled'),
      permissions: Array.isArray(u.permissions) ? [...u.permissions] : [],
      allowed_sections: Array.isArray(u.allowed_sections) ? [...u.allowed_sections] : [],
    })
  }

  async function saveEdit(e) {
    e.preventDefault()
    if (!editing) return
    setMsg(''); setErr('')
    try {
      await api(`/api/root-admin/sub-admins/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editing),
      })
      setMsg(`Updated Sub Admin: ${editing.full_name}`)
      setEditing(null)
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function resetAccess(u) {
    setMsg(''); setErr(''); setInviteBanner(null)
    try {
      const r = await api(`/api/root-admin/sub-admins/${u.id}/reset-access`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setInviteBanner({
        email: r.email,
        link: r.invitation?.link,
        expires_at: r.invitation?.expires_at,
        delivery_mode: r.invitation?.delivery_mode,
      })
      setMsg(`Secure recovery link issued for ${r.email}. Previous sessions revoked.`)
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function toggleActive(u) {
    setMsg(''); setErr('')
    try {
      await api(`/api/root-admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      })
      setMsg(`${u.email} is now ${u.is_active ? 'deactivated (sessions revoked)' : 'activated'}.`)
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function removeUser(u) {
    const label = u.role_name === 'Admin' ? `revoke access and archive ${u.email}` : `delete ${u.email}`
    if (!window.confirm(`Are you sure you want to ${label}?`)) return
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/root-admin/users/${u.id}`, { method: 'DELETE' })
      setMsg(r.archived ? `Access revoked & archived: ${u.email}` : `Deleted ${u.email}`)
      if (editing?.id === u.id) setEditing(null)
      if (viewingProfile?.id === u.id) setViewingProfile(null)
      loadUsers()
    } catch (error) { setErr(error.message) }
  }

  async function saveSettings(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      await api('/api/root-admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      })
      setMsg('System settings saved.')
    } catch (error) { setErr(error.message) }
  }

  const subAdmins = users.filter((u) => u.role_name === 'Admin' && u.is_root_admin !== 1)

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={26} /> Admin Management
          </h1>
          <div className="muted">
            Create, invite, configure, control, and monitor all Sub Admin accounts. Sub Admins set their own password via a secure one-time invitation link — Root Admin never sees their password.
          </div>
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {inviteBanner && (
        <div className="card" style={{ marginBottom: 16, borderLeft: '4px solid #1b5e20' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Mail size={16} /> Secure One-Time Invitation for {inviteBanner.email}
              </strong>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Expires: {inviteBanner.expires_at} UTC · Mode: {inviteBanner.delivery_mode === 'email' ? 'Sent via Email' : 'Local Preview (share link securely)'}
              </div>
              <div style={{ marginTop: 8, wordBreak: 'break-all', fontSize: 12, background: 'rgba(112,44,50,0.06)', padding: 8, borderRadius: 6 }}>
                <code>{inviteBanner.link}</code>
              </div>
            </div>
            <div className="row-gap">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => copyText(inviteBanner.link)}>
                <Copy size={13} /> Copy Invite Link
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setInviteBanner(null)}>Dismiss</button>
            </div>
          </div>
        </div>
      )}

      <div className="row-gap" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <button type="button" className={`btn btn-sm ${tab === 'overview' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-overview') : setTab('overview'))}>
          Admin Overview
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'create' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-create') : setTab('create'))}>
          Create Sub Admin
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'accounts' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-all') : setTab('accounts'))}>
          All Sub Admins
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'roles' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-departments') : setTab('roles'))}>
          Departments &amp; Assignments
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'matrix' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-permissions') : setTab('matrix'))}>
          Roles &amp; Permissions
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'activities' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-logs') : setTab('activities'))}>
          Activity Logs
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'sessions' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-sessions') : setTab('sessions'))}>
          Login &amp; Sessions
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'invitations' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-invitations') : setTab('invitations'))}>
          Pending Invitations
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'suspended' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-suspended') : setTab('suspended'))}>
          Suspended / Deactivated
        </button>
        <button type="button" className={`btn btn-sm ${tab === 'settings' ? 'btn-primary' : ''}`} onClick={() => (onNavigate ? onNavigate('admin-settings') : setTab('settings'))}>
          Admin Settings
        </button>
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-all')}>
              <div className="muted" style={{ fontSize: 12 }}>Total Sub Admins</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{subAdmins.filter((u) => u.account_status !== 'Archived').length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-all')}>
              <div className="muted" style={{ fontSize: 12 }}>Active Sub Admins</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#1b5e20' }}>{subAdmins.filter((u) => (u.account_status || (u.is_active ? 'Active' : 'Disabled')) === 'Active').length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-invitations')}>
              <div className="muted" style={{ fontSize: 12 }}>Pending Invitations</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#8a6d00' }}>{subAdmins.filter((u) => u.account_status === 'Invited').length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-suspended')}>
              <div className="muted" style={{ fontSize: 12 }}>Suspended / Disabled</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#702C32' }}>{subAdmins.filter((u) => ['Suspended', 'Disabled'].includes(u.account_status)).length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-departments')}>
              <div className="muted" style={{ fontSize: 12 }}>Role Templates</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{roleTemplates.length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-sessions')}>
              <div className="muted" style={{ fontSize: 12 }}>Active Sessions</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{activeSessions.length}</div>
            </div>
            <div className="card" style={{ cursor: 'pointer' }} onClick={() => onNavigate?.('admin-logs')}>
              <div className="muted" style={{ fontSize: 12 }}>Security Alerts</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: securityAlertCount > 0 ? '#b71c1c' : '#1b5e20' }}>{securityAlertCount}</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Quick Admin Actions</h3>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('admin-create')}>
                <Plus size={14} /> Create Sub Admin
              </button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('admin-departments')}>
                Departments &amp; Assignments
              </button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('admin-permissions')}>
                Roles &amp; Permissions
              </button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('admin-sessions')}>
                Login &amp; Session History
              </button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('admin-settings')}>
                Admin Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'invitations' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Sub Admin Invitations</h3>
          {subAdmins.filter((u) => u.account_status === 'Invited').length === 0 ? (
            <div className="muted">No pending invitations right now.</div>
          ) : (
            <table>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Department</th><th>Invite Expires (UTC)</th><th>Action</th></tr>
              </thead>
              <tbody>
                {subAdmins.filter((u) => u.account_status === 'Invited').map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.full_name}</strong></td>
                    <td>{u.email}</td>
                    <td>{u.department || '—'}</td>
                    <td style={{ fontSize: 12 }}>{u.pending_invite_expires_at || 'Expired / Missing'}</td>
                    <td>
                      <div className="row-gap">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => resetAccess(u)}>
                          <KeyRound size={13} /> Resend / Reset Invite
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => removeUser(u)}>
                          <Archive size={13} /> Revoke
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'suspended' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Suspended / Deactivated / Archived Sub Admins</h3>
          {subAdmins.filter((u) => ['Suspended', 'Disabled', 'Archived'].includes(u.account_status)).length === 0 ? (
            <div className="muted">No suspended, deactivated, or archived Sub Admins.</div>
          ) : (
            <table>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Status</th><th>Reason / Archived</th><th>Action</th></tr>
              </thead>
              <tbody>
                {subAdmins.filter((u) => ['Suspended', 'Disabled', 'Archived'].includes(u.account_status)).map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.full_name}</strong></td>
                    <td>{u.email}</td>
                    <td><span className="badge badge-red">{u.account_status}</span></td>
                    <td style={{ fontSize: 12 }}>{u.suspension_reason || (u.archived_at ? `Archived ${u.archived_at}` : 'Temporarily disabled')}</td>
                    <td>
                      <div className="row-gap">
                        <button type="button" className="btn btn-sm" onClick={() => viewProfile(u)}>
                          <Eye size={13} /> Profile
                        </button>
                        {u.account_status !== 'Archived' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => toggleActive(u)}>
                            <UserCheck size={13} /> Activate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'sessions' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Active Devices &amp; Sessions ({activeSessions.length})</h3>
              <button type="button" className="btn btn-sm" onClick={loadSettings}>
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
            {activeSessions.length === 0 ? (
              <div className="muted">No active device sessions tracked yet.</div>
            ) : (
              <table>
                <thead>
                  <tr><th>User</th><th>Role</th><th>Device</th><th>IP</th><th>Last Seen (UTC)</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {activeSessions.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.email}</div></td>
                      <td>{s.is_root_admin === 1 ? 'Root Admin' : s.role_name}</td>
                      <td>{s.device_label}</td>
                      <td style={{ fontSize: 12 }}>{s.ip_address || '—'}</td>
                      <td style={{ fontSize: 12 }}>{s.last_seen_at}</td>
                      <td>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => revokeOneSession(s)}>
                          <LogOut size={13} /> Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Sub Admin Login Summary</h3>
            <table>
              <thead>
                <tr><th>Sub Admin</th><th>Department</th><th>Status</th><th>Last Login</th><th>Logins</th><th>Failed Attempts</th></tr>
              </thead>
              <tbody>
                {monitoringSummary.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.email}</div></td>
                    <td>{s.department || '—'}</td>
                    <td><span className={`badge ${s.account_status === 'Active' ? 'badge-green' : 'badge-gold'}`}>{s.account_status}</span></td>
                    <td style={{ fontSize: 12 }}>{s.last_login || 'Never'}</td>
                    <td>{s.login_count}</td>
                    <td><span className={`badge ${s.failed_logins > 0 ? 'badge-red' : 'badge-green'}`}>{s.failed_logins}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === 'create' || tab === 'accounts') && (
        <>
          {tab === 'create' && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Plus size={18} /> Create Sub Admin (Secure Invitation)
            </h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
              No password is entered here. The system creates a one-time encrypted invitation link so the Sub Admin sets their own password privately.
            </div>

            <form onSubmit={createSubAdmin}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                <Field label="Apply Role Template (optional)">
                  <select defaultValue="" onChange={(e) => applyRoleTemplate(e.target.value, setForm)}>
                    <option value="">-- Choose custom / example role --</option>
                    {roleTemplates.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({t.department})</option>
                    ))}
                  </select>
                </Field>
                <Field label="Full Name *">
                  <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="e.g. Sunita Deshmukh" required />
                </Field>
                <Field label="Email Address *">
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="subadmin@school.local" required />
                </Field>
                <Field label="Mobile Number">
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="98XXXXXXXX" />
                </Field>
                <Field label="Username or Login Email">
                  <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="Defaults to email if blank" />
                </Field>
                <Field label="Department">
                  <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </Field>
                <Field label="Designation">
                  <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Academic Coordinator" />
                </Field>
                <Field label="Employee ID (optional)">
                  <input value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} placeholder="e.g. EMP-104" />
                </Field>
                <Field label="Initial Account Status">
                  <select value={form.account_status} onChange={(e) => setForm({ ...form, account_status: e.target.value })}>
                    <option value="Invited">Invited (Pending Password Setup)</option>
                    <option value="Disabled">Disabled</option>
                  </select>
                </Field>
                <Field label="Profile Photo (optional, ≤500 KB)">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handlePhotoUpload(e, (url) => setForm((f) => ({ ...f, profile_photo_url: url })))}
                    />
                    {form.profile_photo_url && (
                      <img src={form.profile_photo_url} alt="Preview" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />
                    )}
                  </div>
                </Field>
              </div>

              <div className="row-gap" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-sm" onClick={() => setShowCreateAccess((v) => !v)}>
                  {showCreateAccess ? 'Hide Permissions & Sections' : 'Configure Permissions & Sections'}
                </button>
                <button className="btn btn-primary">
                  <Mail size={15} /> Create &amp; Generate Secure Invite
                </button>
              </div>

              {showCreateAccess && (
                <AccessSelector
                  catalog={catalog}
                  permissions={form.permissions}
                  sections={form.allowed_sections}
                  onChangePermissions={(p) => setForm({ ...form, permissions: p })}
                  onChangeSections={(s) => setForm({ ...form, allowed_sections: s })}
                  toggleListItem={toggleListItem}
                />
              )}
            </form>
          </div>
          )}

          {editing && (
            <div className="card" style={{ marginBottom: 16, border: '2px solid var(--maroon)' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Edit3 size={18} /> Edit Sub Admin: {editing.full_name}
              </h3>
              <form onSubmit={saveEdit}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                  <Field label="Apply Role Template (optional)">
                    <select defaultValue="" onChange={(e) => applyRoleTemplate(e.target.value, setEditing)}>
                      <option value="">-- Keep current or apply template --</option>
                      {roleTemplates.map((t) => (
                        <option key={t.id} value={t.id}>{t.name} ({t.department})</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Full Name *">
                    <input value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} required />
                  </Field>
                  <Field label="Email Address *">
                    <input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} required />
                  </Field>
                  <Field label="Mobile Number">
                    <input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
                  </Field>
                  <Field label="Username">
                    <input value={editing.username} onChange={(e) => setEditing({ ...editing, username: e.target.value })} />
                  </Field>
                  <Field label="Department">
                    <select value={editing.department} onChange={(e) => setEditing({ ...editing, department: e.target.value })}>
                      {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </Field>
                  <Field label="Designation">
                    <input value={editing.designation} onChange={(e) => setEditing({ ...editing, designation: e.target.value })} />
                  </Field>
                  <Field label="Employee ID">
                    <input value={editing.employee_id} onChange={(e) => setEditing({ ...editing, employee_id: e.target.value })} />
                  </Field>
                  <Field label="Account Status">
                    <select value={editing.account_status} onChange={(e) => setEditing({ ...editing, account_status: e.target.value })}>
                      <option value="Active">Active</option>
                      <option value="Invited">Invited</option>
                      <option value="Disabled">Disabled</option>
                    </select>
                  </Field>
                  <Field label="Profile Photo (optional)">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handlePhotoUpload(e, (url) => setEditing((ed) => ({ ...ed, profile_photo_url: url })))}
                      />
                      {editing.profile_photo_url && (
                        <img src={editing.profile_photo_url} alt="Preview" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />
                      )}
                    </div>
                  </Field>
                </div>

                <AccessSelector
                  catalog={catalog}
                  permissions={editing.permissions}
                  sections={editing.allowed_sections}
                  onChangePermissions={(p) => setEditing({ ...editing, permissions: p })}
                  onChangeSections={(s) => setEditing({ ...editing, allowed_sections: s })}
                  toggleListItem={toggleListItem}
                />

                <div className="row-gap" style={{ marginTop: 12 }}>
                  <button className="btn btn-primary">Save Changes</button>
                  <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            </div>
          )}

          {viewingProfile && (
            <div className="card" style={{ marginBottom: 16, border: '2px solid #60402F' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {viewingProfile.profile_photo_url ? (
                    <img src={viewingProfile.profile_photo_url} alt="" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(112,44,50,0.14)', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700, color: '#702C32' }}>
                      {(viewingProfile.full_name || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 style={{ margin: 0 }}>{viewingProfile.full_name}</h3>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {viewingProfile.email} · @{viewingProfile.username || viewingProfile.email}
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {[viewingProfile.designation, viewingProfile.department, viewingProfile.employee_id].filter(Boolean).join(' · ') || 'No department details'}
                    </div>
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => setViewingProfile(null)}>Close</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 14, fontSize: 13 }}>
                <div><strong>Status:</strong> {viewingProfile.account_status}</div>
                <div><strong>Mobile:</strong> {viewingProfile.phone || '—'}</div>
                <div><strong>Created:</strong> {viewingProfile.created_at}</div>
                <div><strong>Pending Invite:</strong> {viewingProfile.pending_invite ? `Expires ${viewingProfile.pending_invite.expires_at}` : 'None'}</div>
                {viewingProfile.suspension_reason && <div><strong>Suspension Reason:</strong> {viewingProfile.suspension_reason}</div>}
                {viewingProfile.archived_at && <div><strong>Archived At:</strong> {viewingProfile.archived_at}</div>}
              </div>
              <div style={{ marginTop: 12, fontSize: 13 }}>
                <strong>Permissions ({viewingProfile.permissions?.length || 0}):</strong>{' '}
                <span className="muted">{viewingProfile.permissions?.join(', ') || 'None'}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 13 }}>
                <strong>Dashboard Sections ({viewingProfile.allowed_sections?.length || 0}):</strong>{' '}
                <span className="muted">{viewingProfile.allowed_sections?.join(', ') || 'None'}</span>
              </div>
              {viewingProfile.recent_activity?.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <strong>Recent Activity</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12 }}>
                    {viewingProfile.recent_activity.map((a) => (
                      <li key={a.id}><strong>{a.action}</strong> — {a.details || a.entity_type} <span className="muted">({a.created_at})</span></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>All Admin &amp; User Accounts</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => { setShowArchived(e.target.checked); loadUsers(e.target.checked) }}
                />
                <span>Show Archived</span>
              </label>
            </div>
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Department / ID</th>
                  <th>Role</th>
                  <th>Access</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isRoot = u.is_root_admin === 1
                  const isSubAdmin = u.role_name === 'Admin' && !isRoot
                  const statusLabel = isRoot ? 'Active' : (u.account_status || (u.is_active ? 'Active' : 'Disabled'))
                  const isArchived = statusLabel === 'Archived'
                  const statusClass = statusLabel === 'Active' ? 'badge-green' : statusLabel === 'Invited' ? 'badge-gold' : 'badge-red'
                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {u.profile_photo_url ? (
                            <img src={u.profile_photo_url} alt="" style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'rgba(112,44,50,0.12)', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, color: '#702C32' }}>
                              {(u.full_name || 'U').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <strong>{u.full_name}</strong>{' '}
                            {isRoot && <span className="badge badge-blue">Root Protected</span>}
                            {isSubAdmin && <span className="badge badge-gold">Sub Admin</span>}
                            <div className="muted" style={{ fontSize: 11 }}>{u.email}{u.phone ? ` · ${u.phone}` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div>{u.designation || '—'}</div>
                        <div className="muted">{[u.department, u.employee_id].filter(Boolean).join(' · ') || '—'}</div>
                      </td>
                      <td>{u.role_name}</td>
                      <td className="muted" style={{ fontSize: 12 }}>
                        {isRoot
                          ? 'Full System Control'
                          : isSubAdmin
                            ? `${u.permissions?.length || 0} perms · ${u.allowed_sections?.length || 0} sections`
                            : 'Role Default'}
                      </td>
                      <td>
                        <span className={`badge ${statusClass}`}>{statusLabel}</span>
                      </td>
                      <td>
                        {isRoot ? (
                          <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Lock size={13} /> System Locked
                          </span>
                        ) : (
                          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                            {isSubAdmin && (
                              <button type="button" className="btn btn-sm" onClick={() => viewProfile(u)} title="View complete profile">
                                <Eye size={13} /> Profile
                              </button>
                            )}
                            {isSubAdmin && !isArchived && (
                              <button type="button" className="btn btn-sm" onClick={() => startEdit(u)}>
                                <Edit3 size={13} /> Edit
                              </button>
                            )}
                            {!isArchived && (
                              <>
                                <button type="button" className="btn btn-sm" onClick={() => toggleActive(u)}>
                                  {u.is_active ? <><UserX size={13} /> Deactivate</> : <><UserCheck size={13} /> Activate</>}
                                </button>
                                {isSubAdmin && statusLabel !== 'Suspended' && (
                                  <button type="button" className="btn btn-sm" onClick={() => suspendAccount(u)} title="Suspend for security reasons">
                                    <ShieldAlert size={13} /> Suspend
                                  </button>
                                )}
                                <button type="button" className="btn btn-sm" onClick={() => resetAccess(u)} title="Send secure recovery link & revoke sessions">
                                  <KeyRound size={13} /> Reset Access
                                </button>
                                <button type="button" className="btn btn-sm" onClick={() => revokeSessions(u)} title="Log out from all devices">
                                  <LogOut size={13} /> Revoke Sessions
                                </button>
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => removeUser(u)} title="Revoke access & archive record">
                                  <Archive size={13} /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'roles' && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>
              {editingTplId ? `Edit Custom Role: ${tplForm.name}` : 'Create Custom Department Role'}
            </h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
              Pre-loaded roles (Academic Admin, Student Admin, Finance Admin, etc.) are editable examples — create, customize, or delete any role anytime.
            </div>
            <form onSubmit={saveRoleTemplate}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <Field label="Role Name *">
                  <input
                    value={tplForm.name}
                    onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                    placeholder="e.g. Transport Admin"
                    required
                  />
                </Field>
                <Field label="Department *">
                  <input
                    value={tplForm.department}
                    onChange={(e) => setTplForm({ ...tplForm, department: e.target.value })}
                    placeholder="e.g. Operations & Transport"
                    required
                  />
                </Field>
                <Field label="Responsibilities">
                  <input
                    value={tplForm.description}
                    onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })}
                    placeholder="Short summary of duties"
                  />
                </Field>
              </div>
              <AccessSelector
                catalog={catalog}
                permissions={tplForm.permissions}
                sections={tplForm.allowed_sections}
                onChangePermissions={(p) => setTplForm({ ...tplForm, permissions: p })}
                onChangeSections={(s) => setTplForm({ ...tplForm, allowed_sections: s })}
                toggleListItem={toggleListItem}
              />
              <div className="row-gap" style={{ marginTop: 12 }}>
                <button className="btn btn-primary">{editingTplId ? 'Save Role Changes' : 'Create Custom Role'}</button>
                {editingTplId && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setEditingTplId(null)
                      setTplForm({ name: '', department: '', description: '', permissions: [], allowed_sections: [] })
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {assigningTpl && (
            <div className="card" style={{ marginBottom: 16, border: '2px solid var(--maroon)' }}>
              <h3 style={{ marginTop: 0 }}>Assign "{assigningTpl.name}" to Multiple Sub Admins</h3>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                Selected Sub Admins will receive department <strong>{assigningTpl.department}</strong> and the role&apos;s default permissions &amp; dashboard sections.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginBottom: 12 }}>
                {subAdmins.filter((u) => u.account_status !== 'Archived').map((sa) => (
                  <label key={sa.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={assignUserIds.includes(sa.id)}
                      onChange={() => setAssignUserIds((prev) => prev.includes(sa.id) ? prev.filter((x) => x !== sa.id) : [...prev, sa.id])}
                    />
                    <span>{sa.full_name} <span className="muted">({sa.email})</span></span>
                  </label>
                ))}
              </div>
              <div className="row-gap">
                <button type="button" className="btn btn-primary btn-sm" onClick={bulkAssignRoleTemplate}>Confirm Assign</button>
                <button type="button" className="btn btn-sm" onClick={() => { setAssigningTpl(null); setAssignUserIds([]) }}>Cancel</button>
              </div>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Configured Roles &amp; Departments ({roleTemplates.length})</h3>
            <table>
              <thead>
                <tr><th>Role</th><th>Department</th><th>Responsibility</th><th>Assigned To</th><th>Defaults</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {roleTemplates.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.name}</strong></td>
                    <td>{t.department}</td>
                    <td style={{ fontSize: 12 }}>{t.description || '—'}</td>
                    <td style={{ fontSize: 12 }}>
                      <strong>{t.assigned_count || 0}</strong>
                      {t.assigned_users?.length > 0 && (
                        <div className="muted" style={{ fontSize: 11 }}>
                          {t.assigned_users.map((u) => u.full_name).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="muted" style={{ fontSize: 12 }}>
                      {t.permissions?.length || 0} perms · {t.allowed_sections?.length || 0} sections
                    </td>
                    <td>
                      <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm" onClick={() => editRoleTemplate(t)}>
                          <Edit3 size={13} /> Edit
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => duplicateRoleTemplate(t)}>
                          <Copy size={13} /> Duplicate
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => { setAssigningTpl(t); setAssignUserIds([]) }}>
                          <Users size={13} /> Assign
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteRoleTemplate(t)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'matrix' && (
        <PermissionMatrixTab subAdmins={subAdmins.filter((u) => u.account_status !== 'Archived')} />
      )}

      {tab === 'activities' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Sub Admin Login &amp; Security Summary</h3>
              <span className={`badge ${securityAlertCount > 0 ? 'badge-red' : 'badge-green'}`}>
                {securityAlertCount} security alert(s)
              </span>
            </div>
            <table>
              <thead>
                <tr><th>Sub Admin</th><th>Department</th><th>Status</th><th>Last Login</th><th>Logins</th><th>Failed Attempts</th><th>Perm. Changes</th></tr>
              </thead>
              <tbody>
                {monitoringSummary.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.email}</div></td>
                    <td>{s.department || '—'}</td>
                    <td><span className={`badge ${s.account_status === 'Active' ? 'badge-green' : 'badge-gold'}`}>{s.account_status}</span></td>
                    <td style={{ fontSize: 12 }}>{s.last_login || 'Never'}</td>
                    <td>{s.login_count}</td>
                    <td><span className={`badge ${s.failed_logins > 0 ? 'badge-red' : 'badge-green'}`}>{s.failed_logins}</span></td>
                    <td>{s.permission_changes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Admin Activity History</h3>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <select value={activityCategory} onChange={(e) => setActivityCategory(e.target.value)}>
                  <option value="all">All Activities</option>
                  <option value="logins">Login History</option>
                  <option value="failed_logins">Failed Login Attempts</option>
                  <option value="status_changes">Account Status Changes</option>
                  <option value="permissions">Permission &amp; Role Changes</option>
                  <option value="exports">Data Exports</option>
                  <option value="deleted_archived">Deleted / Archived Records</option>
                  <option value="approvals">Content Approvals</option>
                  <option value="security_alerts">Security Alerts</option>
                </select>
                <select value={activityScope} onChange={(e) => { setActivityScope(e.target.value); setActivityUserId('') }}>
                  <option value="sub_admins">Sub Admins Only</option>
                  <option value="all">All System Users</option>
                </select>
                <select value={activityUserId} onChange={(e) => setActivityUserId(e.target.value)}>
                  <option value="">All Accounts in Scope</option>
                  {subAdmins.map((sa) => (
                    <option key={sa.id} value={sa.id}>{sa.full_name} ({sa.email})</option>
                  ))}
                </select>
                <button type="button" className="btn btn-sm" onClick={() => loadActivities()}>
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>
            </div>

            {activities.length === 0 ? (
              <div className="muted">No activity recorded yet for this filter.</div>
            ) : (
              <table>
                <thead>
                  <tr><th>Time (UTC)</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr>
                </thead>
                <tbody>
                  {activities.map((a) => (
                    <tr key={a.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{a.created_at}</td>
                      <td>
                        <strong>{a.full_name || 'System'}</strong>
                        {a.email && <div className="muted" style={{ fontSize: 11 }}>{a.email}</div>}
                      </td>
                      <td><span className="badge badge-blue">{a.action}</span></td>
                      <td>{a.entity_type}{a.entity_id ? ` #${a.entity_id}` : ''}</td>
                      <td style={{ fontSize: 12 }}>{a.details || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3>Security, Password Policy &amp; System Settings (Root Admin Exclusive)</h3>
            <div className="muted" style={{ marginBottom: 14 }}>
              Only the system-protected Root Admin can view or modify these global settings.
            </div>
            <form onSubmit={saveSettings} style={{ display: 'grid', gap: 12, maxWidth: 560 }}>
              <label>
                <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>School Display Name</div>
                <input
                  value={settings.school_name}
                  onChange={(e) => setSettings({ ...settings, school_name: e.target.value })}
                  style={{ width: '100%' }}
                />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Session Expiration (hours)</div>
                  <input
                    type="number"
                    min="1"
                    max="72"
                    value={settings.session_timeout_hours}
                    onChange={(e) => setSettings({ ...settings, session_timeout_hours: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </label>
                <label>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Minimum Password Length</div>
                  <input
                    type="number"
                    min="8"
                    max="32"
                    value={settings.password_min_length}
                    onChange={(e) => setSettings({ ...settings, password_min_length: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </label>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.require_admin_2fa === 'true'}
                  onChange={(e) => setSettings({ ...settings, require_admin_2fa: e.target.checked ? 'true' : 'false' })}
                />
                <span><strong>Require Two-Factor Authentication (2FA)</strong> for all Admin &amp; Root Admin logins</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.password_require_uppercase === 'true'}
                  onChange={(e) => setSettings({ ...settings, password_require_uppercase: e.target.checked ? 'true' : 'false' })}
                />
                <span>Password policy: Require uppercase letter (A–Z)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.password_require_number === 'true'}
                  onChange={(e) => setSettings({ ...settings, password_require_number: e.target.checked ? 'true' : 'false' })}
                />
                <span>Password policy: Require number (0–9)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.password_require_symbol === 'true'}
                  onChange={(e) => setSettings({ ...settings, password_require_symbol: e.target.checked ? 'true' : 'false' })}
                />
                <span>Password policy: Require special symbol (!@#$…)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.enforce_sub_admin_section_locks === 'true'}
                  onChange={(e) => setSettings({ ...settings, enforce_sub_admin_section_locks: e.target.checked ? 'true' : 'false' })}
                />
                <span>Enforce Sub Admin dashboard section locks</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.allow_sub_admin_exports === 'true'}
                  onChange={(e) => setSettings({ ...settings, allow_sub_admin_exports: e.target.checked ? 'true' : 'false' })}
                />
                <span>Allow Sub Admins to export school data</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={settings.maintenance_mode === 'true'}
                  onChange={(e) => setSettings({ ...settings, maintenance_mode: e.target.checked ? 'true' : 'false' })}
                />
                <span>Maintenance mode flag</span>
              </label>
              <div>
                <button className="btn btn-primary">Save Security &amp; System Settings</button>
              </div>
            </form>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Active Devices &amp; Sessions ({activeSessions.length})</h3>
              <button type="button" className="btn btn-sm" onClick={loadSettings}>
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
            {activeSessions.length === 0 ? (
              <div className="muted">No tracked device sessions yet.</div>
            ) : (
              <table>
                <thead>
                  <tr><th>User</th><th>Role</th><th>Device</th><th>IP</th><th>Last Seen (UTC)</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {activeSessions.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.full_name}</strong><div className="muted" style={{ fontSize: 11 }}>{s.email}</div></td>
                      <td>{s.is_root_admin === 1 ? 'Root Admin' : s.role_name}</td>
                      <td>{s.device_label}</td>
                      <td style={{ fontSize: 12 }}>{s.ip_address || '—'}</td>
                      <td style={{ fontSize: 12 }}>{s.last_seen_at}</td>
                      <td>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => revokeOneSession(s)}>
                          <LogOut size={13} /> Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'grid', gap: 4 }}>
      <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
      {children}
    </label>
  )
}

function AccessSelector({
  catalog,
  permissions,
  sections,
  onChangePermissions,
  onChangeSections,
  toggleListItem,
}) {
  const allPermKeys = catalog.permissions.map((p) => p.key)
  const allSectionIds = catalog.sections.map((s) => s.id)

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginTop: 14 }}>
      <div style={{ background: 'rgba(112, 44, 50, 0.05)', padding: 12, borderRadius: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong>Assigned Permissions ({permissions.length}/{allPermKeys.length})</strong>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={() => onChangePermissions(allPermKeys)}>All</button>
            <button type="button" className="btn btn-sm" onClick={() => onChangePermissions([])}>None</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          {catalog.permissions.map((p) => (
            <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={permissions.includes(p.key)}
                onChange={() => onChangePermissions(toggleListItem(permissions, p.key))}
              />
              <span>{p.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div style={{ background: 'rgba(112, 44, 50, 0.05)', padding: 12, borderRadius: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong>Dashboard Sections ({sections.length}/{allSectionIds.length})</strong>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={() => onChangeSections(allSectionIds)}>All</button>
            <button type="button" className="btn btn-sm" onClick={() => onChangeSections([])}>None</button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
          {catalog.sections.map((s) => (
            <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={sections.includes(s.id)}
                onChange={() => onChangeSections(toggleListItem(sections, s.id))}
              />
              <span>{s.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
