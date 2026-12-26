import React, { useEffect, useState } from 'react'
import {
  Archive,
  Bell,
  CalendarPlus,
  CalendarCheck2,
  ClipboardList,
  Copy,
  Edit3,
  Megaphone,
  Send,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react'
import { api } from '../api.js'

const ACTION_BUTTONS = [
  { key: 'Event', title: '+ Add Event', sub: 'Create a school event', icon: CalendarPlus, bg: '#1E5AA8' },
  { key: 'Holiday', title: '+ Add Holiday', sub: 'Declare school holidays', icon: CalendarCheck2, bg: '#1F6B3A' },
  { key: 'Examination', title: '+ Add Examination', sub: 'Schedule exams and results', icon: ClipboardList, bg: '#6A2FB3' },
  { key: 'Announcement', title: '+ School Announcement', sub: 'Notify the school community', icon: Megaphone, bg: '#B9471A' },
  { key: 'Parent Meeting', title: '+ Parent Meeting', sub: 'Schedule parent meetings', icon: Users, bg: '#702C32' },
  { key: 'Activity', title: '+ Activity / Event', sub: 'Sports and cultural events', icon: Trophy, bg: '#60402F' },
  { key: 'Staff Meeting', title: '+ Staff Meeting', sub: 'Staff meetings and training', icon: Users, bg: '#3A5A78' },
  { key: 'Notification', title: '+ Send Notification', sub: 'Send a platform-wide notice', icon: Bell, bg: '#7D5A1B' },
]

const AUDIENCES = [
  { value: 'entire_school', label: 'Entire School (all admins, teachers, parents & students)' },
  { value: 'teachers', label: 'All Teachers' },
  { value: 'parents', label: 'All Parents' },
  { value: 'students', label: 'All Students (via linked parents)' },
  { value: 'staff', label: 'Staff (Teaching & Non-Teaching)' },
  { value: 'standards', label: 'Specific Standard(s)' },
  { value: 'divisions', label: 'Specific Division(s)' },
  { value: 'selected_users', label: 'Selected User Accounts' },
]

function emptyForm(category = 'Event') {
  const today = new Date().toISOString().slice(0, 10)
  return {
    title: '',
    event_type: category,
    event_date: today,
    end_date: today,
    is_all_day: true,
    start_time: '09:00',
    end_time: '10:00',
    description: '',
    location: '',
    organizer: '',
    recurrence: 'none',
    reminder_minutes: 60,
    audience_type: category === 'Staff Meeting' ? 'staff' : category === 'Parent Meeting' ? 'parents' : 'entire_school',
    standard_ids: [],
    division_ids: [],
    user_ids: [],
    attachment_file_id: null,
    publish_across_platform: true,
  }
}

export default function SchoolCalendarActions({ user }) {
  const isAdmin = user?.role === 'Admin'
  const [meta, setMeta] = useState({ standards: [], divisions: [], users: [] })
  const [events, setEvents] = useState([])
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [statusModal, setStatusModal] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/calendar-platform/events').then((d) => setEvents(d.events || [])).catch(() => {})
    if (isAdmin) {
      api('/api/calendar-platform/meta').then((d) => setMeta(d)).catch(() => {})
    }
  }

  useEffect(load, [isAdmin])

  function toggleId(field, id) {
    setForm((prev) => {
      const list = prev[field] || []
      return { ...prev, [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }
    })
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true); setErr('')
    try {
      const b64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '')
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const r = await api('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mime_type: file.type,
          entity_type: 'calendar_event',
          content_base64: b64,
        }),
      })
      setForm((prev) => ({ ...prev, attachment_file_id: r.file_id }))
      setMsg(`Attached: ${r.original_name}`)
    } catch (error) {
      setErr(error.message)
    } finally {
      setUploading(false)
    }
  }

  async function submitForm(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      if (editingId) {
        await api(`/api/calendar-platform/events/${editingId}`, { method: 'PUT', body: JSON.stringify(form) })
        setMsg('Event updated.')
      } else {
        const r = await api('/api/calendar-platform/events', { method: 'POST', body: JSON.stringify(form) })
        setMsg(
          r.status === 'Published'
            ? `Published! Delivered in-app notifications to ${r.notifications_created} recipient(s).`
            : 'Saved as Draft.'
        )
      }
      setForm(null); setEditingId(null); load()
    } catch (error) { setErr(error.message) }
  }

  async function runAction(id, action, label) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/calendar-platform/events/${id}/${action}`, { method: 'POST' })
      setMsg(`${label}${r.notifications_created !== undefined ? ` (${r.notifications_created} notified)` : ''}.`)
      load()
    } catch (error) { setErr(error.message) }
  }

  async function viewStatus(ev) {
    setErr('')
    try {
      const r = await api(`/api/calendar-platform/events/${ev.id}/status`)
      setStatusModal({ event: ev, ...r })
    } catch (error) { setErr(error.message) }
  }

  return (
    <div style={{ display: 'grid', gap: 16, marginBottom: 16 }}>
      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {isAdmin && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>School Calendar Actions</h2>
            <span className="badge badge-blue">{user?.is_root_admin ? 'Root Admin' : 'Admin'}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {ACTION_BUTTONS.map(({ key, title, sub, icon: Icon, bg }) => (
              <button
                key={key}
                type="button"
                onClick={() => { setEditingId(null); setForm(emptyForm(key)); setMsg(''); setErr('') }}
                style={{
                  background: bg,
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: 12,
                  padding: '16px 16px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <Icon size={20} />
                <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
                <div style={{ fontSize: 12, opacity: 0.9 }}>{sub}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Event Form (Create / Edit) */}
      {isAdmin && form && (
        <div className="card" style={{ border: '2px solid var(--maroon)' }}>
          <h3 style={{ marginTop: 0 }}>{editingId ? `Edit ${form.event_type}` : `Create ${form.event_type}`}</h3>
          <form onSubmit={submitForm} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Event Title *</span>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="e.g. Annual Sports Day" />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Category</span>
                <select value={form.event_type} onChange={(e) => setForm({ ...form, event_type: e.target.value })}>
                  {ACTION_BUTTONS.map((b) => <option key={b.key} value={b.key}>{b.key}</option>)}
                  <option>Festival</option><option>Vacation</option><option>Half-Day</option>
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Start Date * (any year)</span>
                <input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} required />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>End Date</span>
                <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, alignSelf: 'end' }}>
                <input type="checkbox" checked={form.is_all_day} onChange={(e) => setForm({ ...form, is_all_day: e.target.checked })} />
                <span>All-day event</span>
              </label>
              {!form.is_all_day && (
                <>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span className="muted" style={{ fontSize: 11 }}>Start Time</span>
                    <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                  </label>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span className="muted" style={{ fontSize: 11 }}>End Time</span>
                    <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
                  </label>
                </>
              )}
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Location</span>
                <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="School Ground / Auditorium" />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Event Organiser</span>
                <input value={form.organizer} onChange={(e) => setForm({ ...form, organizer: e.target.value })} placeholder={user?.full_name || 'Principal'} />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Repeat Settings</span>
                <select value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value })}>
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Reminder (minutes before)</span>
                <input type="number" min="0" value={form.reminder_minutes} onChange={(e) => setForm({ ...form, reminder_minutes: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Upload Image, PDF or Circular</span>
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={handleFile} disabled={uploading} />
              </label>
            </div>

            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Description</span>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Details for recipients…" />
            </label>

            <div style={{ background: 'rgba(112,44,50,0.05)', padding: 12, borderRadius: 10, display: 'grid', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Audience Selection</strong>
              <select value={form.audience_type} onChange={(e) => setForm({ ...form, audience_type: e.target.value })}>
                {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>

              {form.audience_type === 'standards' && (
                <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                  {(meta.standards || []).map((s) => (
                    <label key={s.id} style={{ display: 'flex', gap: 5, fontSize: 12 }}>
                      <input type="checkbox" checked={form.standard_ids.includes(s.id)} onChange={() => toggleId('standard_ids', s.id)} />
                      {s.label}
                    </label>
                  ))}
                </div>
              )}
              {form.audience_type === 'divisions' && (
                <div className="row-gap" style={{ flexWrap: 'wrap', maxHeight: 120, overflowY: 'auto' }}>
                  {(meta.divisions || []).map((d) => (
                    <label key={d.id} style={{ display: 'flex', gap: 5, fontSize: 12 }}>
                      <input type="checkbox" checked={form.division_ids.includes(d.id)} onChange={() => toggleId('division_ids', d.id)} />
                      {d.label}
                    </label>
                  ))}
                </div>
              )}
              {form.audience_type === 'selected_users' && (
                <div className="row-gap" style={{ flexWrap: 'wrap', maxHeight: 120, overflowY: 'auto' }}>
                  {(meta.users || []).map((u) => (
                    <label key={u.id} style={{ display: 'flex', gap: 5, fontSize: 12 }}>
                      <input type="checkbox" checked={form.user_ids.includes(u.id)} onChange={() => toggleId('user_ids', u.id)} />
                      {u.full_name} ({u.role_name})
                    </label>
                  ))}
                </div>
              )}
            </div>

            {!editingId && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={form.publish_across_platform}
                  onChange={(e) => setForm({ ...form, publish_across_platform: e.target.checked })}
                />
                <strong>Publish this event across the platform &amp; send in-app notifications now</strong>
              </label>
            )}

            <div className="row-gap">
              <button className="btn btn-primary" disabled={uploading}>
                <Send size={14} /> {editingId ? 'Save Changes' : form.publish_across_platform ? 'Publish Event & Notify' : 'Save as Draft'}
              </button>
              <button type="button" className="btn" onClick={() => { setForm(null); setEditingId(null) }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Notification Delivery / Read Status Modal */}
      {statusModal && (
        <div className="card" style={{ border: '2px solid #1E5AA8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Notification Status: {statusModal.event.title}</h3>
            <button type="button" className="btn btn-sm" onClick={() => setStatusModal(null)}>Close</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginTop: 10 }}>
            <div><strong>Total Sent:</strong> {statusModal.total}</div>
            <div><strong>Read:</strong> {statusModal.read}</div>
            <div><strong>Unread:</strong> {statusModal.unread}</div>
          </div>
          <div className="row-gap" style={{ marginTop: 10, flexWrap: 'wrap', fontSize: 12 }}>
            <span className="badge badge-green">In-App: {statusModal.channels?.channel_in_app}</span>
            <span className="badge badge-gold">Email: {statusModal.channels?.channel_email}</span>
            <span className="badge badge-gold">SMS: {statusModal.channels?.channel_sms}</span>
            <span className="badge badge-gold">Push: {statusModal.channels?.channel_push}</span>
          </div>
        </div>
      )}

      {/* Events List */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Published &amp; Managed School Calendar Events ({events.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr><th>Date</th><th>Title / Category</th><th>Audience</th><th>Status</th><th>Reads</th>{isAdmin && <th>Controls</th>}</tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                    <strong>{ev.event_date}</strong>
                    {ev.end_date && ev.end_date !== ev.event_date && <div className="muted">to {ev.end_date}</div>}
                  </td>
                  <td>
                    <strong>{ev.title}</strong>
                    <div className="muted" style={{ fontSize: 11 }}>{ev.event_type}{ev.location ? ` · ${ev.location}` : ''}</div>
                  </td>
                  <td style={{ fontSize: 12 }}>{ev.audience_type || 'entire_school'}</td>
                  <td>
                    <span className={`badge ${ev.status === 'Published' ? 'badge-green' : ev.status === 'Cancelled' ? 'badge-red' : 'badge-gold'}`}>
                      {ev.status || 'Published'}
                    </span>
                  </td>
                  <td style={{ fontSize: 12 }}>{ev.notified_count ? `${ev.read_count}/${ev.notified_count}` : '—'}</td>
                  {isAdmin && (
                    <td>
                      <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                        {ev.status !== 'Published' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => runAction(ev.id, 'publish', 'Published')}>Publish</button>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => {
                          setEditingId(ev.id)
                          setForm({ ...emptyForm(ev.event_type), ...ev, is_all_day: Boolean(ev.is_all_day) })
                        }}><Edit3 size={12} /> Edit</button>
                        <button type="button" className="btn btn-sm" onClick={() => runAction(ev.id, 'remind', 'Reminder sent')}><Bell size={12} /> Remind</button>
                        <button type="button" className="btn btn-sm" onClick={() => viewStatus(ev)}>Status</button>
                        <button type="button" className="btn btn-sm" onClick={() => runAction(ev.id, 'duplicate', 'Duplicated as Draft')}><Copy size={12} /></button>
                        {ev.status !== 'Cancelled' && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => runAction(ev.id, 'cancel', 'Cancelled & notified')}><XCircle size={12} /></button>
                        )}
                        {ev.status !== 'Archived' && (
                          <button type="button" className="btn btn-sm" onClick={() => runAction(ev.id, 'archive', 'Archived')}><Archive size={12} /></button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {events.length === 0 && <tr><td colSpan={isAdmin ? 6 : 5} className="muted">No calendar events visible for your account yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
