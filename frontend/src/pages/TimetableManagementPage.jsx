import React, { useEffect, useState } from 'react'
import {
  BarChart3,
  Bell,
  Calendar,
  Clock,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  Users,
} from 'lucide-react'
import { api } from '../api.js'
import TeacherTimetableView from './TeacherTimetableView.jsx'
import ClassTimetableView from './ClassTimetableView.jsx'

const TITLES = {
  'tt-dashboard': 'Timetable Dashboard',
  'tt-create': 'Create Timetable',
  'tt-teacher': 'Teacher-wise Timetable',
  'tt-student': 'Student / Class-wise Timetable',
  'tt-my': 'My Teaching Timetable',
  'tt-class': 'Class & Division Timetable',
  'tt-subject': 'Subject-wise Timetable',
  'tt-periods': 'Periods & Time Slots',
  'tt-substitution': 'Substitution Management',
  'tt-allocation': 'Teacher & Classroom Allocation',
  'tt-weekly': 'Weekly / Monthly View',
  'tt-notifications': 'Timetable Notifications',
  'tt-reports': 'Timetable Reports',
  'tt-settings': 'Timetable Settings',
}

export default function TimetableManagementPage({ view = 'tt-dashboard', user, onNavigate }) {
  const isAdmin = user?.role === 'Admin'
  const [overview, setOverview] = useState({ kpis: {}, slots: [], my_slots: [], days: [] })
  const [meta, setMeta] = useState({ academic_years: [], semesters: [], standards: [], divisions: [], subjects: [], teachers: [], rooms: [], periods: [], days: [] })
  const [selectedSemesterId, setSelectedSemesterId] = useState('')
  const [calendarEvents, setCalendarEvents] = useState([])
  const [eventForm, setEventForm] = useState({ title: '', event_type: 'Holiday', event_date: new Date().toISOString().slice(0, 10), description: '' })
  const [calYear, setCalYear] = useState(new Date().getFullYear())
  const [calMonth, setCalMonth] = useState(new Date().getMonth() + 1)
  const [calDivisionId, setCalDivisionId] = useState('')
  const [calTeacherId, setCalTeacherId] = useState('')
  const [monthData, setMonthData] = useState({ days: [] })
  const [selectedCalDay, setSelectedCalDay] = useState(null)
  const [ayForm, setAyForm] = useState({ name: '2027-28', start_date: '2027-06-15', end_date: '2028-04-30' })
  const [divideForm, setDivideForm] = useState({ academic_year_id: '', count: 2, label_prefix: 'Semester' })
  const [divForm, setDivForm] = useState({ standard_id: '', name: '' })
  const [substitutions, setSubstitutions] = useState([])
  const [absentPlan, setAbsentPlan] = useState({ date: new Date().toISOString().slice(0, 10), day_name: '', absent_teachers: [], affected_periods: [] })
  const [notifications, setNotifications] = useState([])
  const [parentNotices, setParentNotices] = useState([])
  const [conflictAlerts, setConflictAlerts] = useState([])
  const [reports, setReports] = useState(null)
  const [settings, setSettings] = useState({
    school_start_time: '09:00',
    school_end_time: '14:20',
    period_duration_minutes: '45',
    working_days: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday',
    notify_minutes_before: '5',
    prevent_clashes: 'true',
  })

  const [filterTeacher, setFilterTeacher] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterSubject, setFilterSubject] = useState('')
  const [calendarMode, setCalendarMode] = useState('weekly')
  const [quickPanel, setQuickPanel] = useState('today')
  const [rootTeacher, setRootTeacher] = useState({ profile: { teacher_role_enabled: false, availability_status: 'Available', specialization: '' }, today_classes: [], assigned_rooms: [], today_name: '' })

  const [slotForm, setSlotForm] = useState({
    academic_year_id: '', semester_id: '', standard_id: '', division_id: '', subject_id: '',
    teacher_user_id: '', room_id: '', day_of_week: 'Monday', period_id: '',
    start_time: '09:00', end_time: '09:45',
  })
  const [periodForm, setPeriodForm] = useState({
    period_no: 9, label: '', start_time: '14:20', end_time: '15:05',
    slot_type: 'Class Period', schedule_profile: 'Regular', is_break: false,
  })
  const [periodProfileFilter, setPeriodProfileFilter] = useState('')
  const [subForm, setSubForm] = useState({ timetable_id: '', sub_date: new Date().toISOString().slice(0, 10), substitute_teacher_id: '', reason: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll(semId = selectedSemesterId) {
    const q = semId ? `?semester_id=${semId}` : ''
    api(`/api/timetable-mgmt/overview${q}`).then((d) => setOverview(d)).catch(() => {})
    api('/api/timetable-mgmt/meta').then((d) => {
      setMeta(d)
      if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings }))
    }).catch(() => {})
    api('/api/timetable-mgmt/calendar/events').then((d) => setCalendarEvents(d.events || [])).catch(() => {})
    const calQs = new URLSearchParams({ year: String(calYear), month: String(calMonth) })
    if (calDivisionId) calQs.set('division_id', calDivisionId)
    if (calTeacherId) calQs.set('teacher_id', calTeacherId)
    api(`/api/timetable-mgmt/calendar/month?${calQs.toString()}`).then((d) => setMonthData(d)).catch(() => {})
    api('/api/timetable-mgmt/substitutions').then((d) => setSubstitutions(d.substitutions || [])).catch(() => {})
    api(`/api/timetable-mgmt/substitutions/absent-plan?date=${subForm.sub_date}`).then((d) => setAbsentPlan(d)).catch(() => {})
    api('/api/timetable-mgmt/notifications').then((d) => {
      setNotifications(d.notifications || [])
      setParentNotices(d.parent_notices || [])
      setConflictAlerts(d.conflict_alerts || [])
    }).catch(() => {})
    api('/api/timetable-mgmt/reports').then((d) => setReports(d)).catch(() => {})
    if (isAdmin) {
      api('/api/timetable-mgmt/root-teacher/profile').then((d) => setRootTeacher(d)).catch(() => {})
    }
  }

  async function saveRootTeacherProfile(patch) {
    setMsg(''); setErr('')
    const next = { ...rootTeacher.profile, ...patch }
    try {
      const r = await api('/api/timetable-mgmt/root-teacher/profile', {
        method: 'PUT',
        body: JSON.stringify(next),
      })
      setRootTeacher((prev) => ({ ...prev, profile: r.profile }))
      setMsg(`Teaching profile updated (${r.profile.teacher_role_enabled ? 'Enabled' : 'Disabled'} · ${r.profile.availability_status}).`)
    } catch (error) { setErr(error.message) }
  }

  async function addCalendarEvent(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/timetable-mgmt/calendar/events', { method: 'POST', body: JSON.stringify(eventForm) })
      setCalendarEvents(r.events || [])
      setEventForm({ title: '', event_type: 'Holiday', event_date: new Date().toISOString().slice(0, 10), description: '' })
      setMsg('Holiday / event added to school calendar.')
    } catch (error) { setErr(error.message) }
  }

  async function deleteCalendarEvent(id) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/timetable-mgmt/calendar/events/${id}`, { method: 'DELETE' })
      setCalendarEvents(r.events || [])
      setMsg('Calendar event removed.')
    } catch (error) { setErr(error.message) }
  }

  async function createAcademicYear(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/timetable-mgmt/academic-years', { method: 'POST', body: JSON.stringify(ayForm) })
      setMsg(`Academic year ${ayForm.name} created.`)
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function divideYearIntoSemesters(e) {
    e.preventDefault(); setMsg(''); setErr('')
    const ayId = divideForm.academic_year_id || meta.academic_years?.[0]?.id
    if (!ayId) return
    try {
      const r = await api(`/api/timetable-mgmt/academic-years/${ayId}/divide-semesters`, {
        method: 'POST',
        body: JSON.stringify({ count: Number(divideForm.count), label_prefix: divideForm.label_prefix }),
      })
      setMsg(`Divided ${r.academic_year} into ${r.semesters.length} ${divideForm.label_prefix}(s) on the calendar.`)
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function addDivision(e) {
    e.preventDefault(); setMsg(''); setErr('')
    const stdId = divForm.standard_id || meta.standards?.[0]?.id
    if (!stdId) return
    try {
      const r = await api('/api/timetable-mgmt/divisions', {
        method: 'POST',
        body: JSON.stringify({ standard_id: Number(stdId), name: divForm.name }),
      })
      setMeta((m) => ({ ...m, divisions: r.divisions || [] }))
      setDivForm({ ...divForm, name: '' })
      setMsg(`Added division ${r.label}.`)
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function removeDivision(id) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/timetable-mgmt/divisions/${id}`, { method: 'DELETE' })
      setMeta((m) => ({ ...m, divisions: r.divisions || [] }))
      setMsg('Division removed.')
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  useEffect(() => { loadAll(selectedSemesterId) }, [view, selectedSemesterId, calYear, calMonth, calDivisionId, calTeacherId])

  async function createSlot(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/timetable-mgmt/slots', { method: 'POST', body: JSON.stringify(slotForm) })
      setMsg('Timetable slot created (clash-free).')
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function deleteSlot(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/timetable-mgmt/slots/${id}`, { method: 'DELETE' })
      setMsg('Timetable slot deleted.')
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function addPeriod(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api('/api/timetable-mgmt/periods', { method: 'POST', body: JSON.stringify(periodForm) })
      setMeta((m) => ({ ...m, periods: r.periods || [] }))
      setPeriodForm({ period_no: (r.periods?.length || 0) + 1, label: '', start_time: '14:20', end_time: '15:05', is_break: false })
      setMsg('Period slot saved.')
    } catch (error) { setErr(error.message) }
  }

  async function deletePeriod(id) {
    try {
      const r = await api(`/api/timetable-mgmt/periods/${id}`, { method: 'DELETE' })
      setMeta((m) => ({ ...m, periods: r.periods || [] }))
    } catch (error) { setErr(error.message) }
  }

  async function assignSub(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/timetable-mgmt/substitutions', { method: 'POST', body: JSON.stringify(subForm) })
      setMsg('Substitute teacher assigned.')
      setSubForm({ ...subForm, reason: '' })
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function publishTimetable() {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/timetable-mgmt/publish', { method: 'POST' })
      setMsg(r.message || 'Timetable published and notifications sent.')
      loadAll()
    } catch (error) { setErr(error.message) }
  }

  async function saveSettings(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/timetable-mgmt/settings', { method: 'PUT', body: JSON.stringify({ settings }) })
      setMsg('Timetable settings saved.')
    } catch (error) { setErr(error.message) }
  }

  const k = overview.kpis || {}
  const slots = overview.slots || []
  const filteredSlots = slots.filter((s) => {
    if (view === 'tt-my') return s.teacher_user_id === user?.id
    if (filterTeacher && String(s.teacher_user_id) !== filterTeacher) return false
    if (filterClass && String(s.division_id) !== filterClass) return false
    if (filterSubject && String(s.subject_id) !== filterSubject) return false
    return true
  })
  const days = meta.days?.length ? meta.days : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Calendar size={25} /> {TITLES[view] || 'Timetable Management'}
          </h1>
          <div className="muted">Clash-free scheduling across classes, divisions, teachers, subjects, rooms, and substitutions.</div>
        </div>
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <select
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            title="Filter timetable by Semester"
          >
            <option value="">All Semesters</option>
            {(meta.semesters || []).map((sem) => (
              <option key={sem.id} value={sem.id}>{sem.name}</option>
            ))}
          </select>
          <button type="button" className="btn btn-sm" onClick={() => loadAll()}><RefreshCw size={14} /> Refresh</button>
          {isAdmin && view !== 'tt-create' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('tt-create')}>
              <Plus size={14} /> Create Timetable
            </button>
          )}
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* 1. TIMETABLE DASHBOARD */}
      {view === 'tt-dashboard' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <Kpi label="Total Teachers" value={k.total_teachers ?? 0} onClick={() => setQuickPanel('availability')} />
            <Kpi label="Classes / Divisions" value={k.total_divisions ?? 0} onClick={() => setQuickPanel('unassigned')} />
            <Kpi label="Timetable Completed" value={`${k.timetable_completed_pct ?? 0}%`} onClick={() => onNavigate?.('tt-weekly')} />
            <Kpi label="Scheduling Conflicts" value={k.scheduling_conflicts ?? 0} onClick={() => setQuickPanel('conflicts')} />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Quick Actions</h3>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {isAdmin && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('tt-create')}>
                  <Plus size={14} /> Create New Timetable
                </button>
              )}
              <button type="button" className={`btn btn-sm ${quickPanel === 'today' ? 'btn-primary' : ''}`} onClick={() => setQuickPanel('today')}>
                View Today&apos;s Timetable ({overview.today_name || 'Today'})
              </button>
              <button type="button" className={`btn btn-sm ${quickPanel === 'availability' ? 'btn-primary' : ''}`} onClick={() => setQuickPanel('availability')}>
                Check Teacher Availability
              </button>
              <button type="button" className={`btn btn-sm ${quickPanel === 'unassigned' ? 'btn-primary' : ''}`} onClick={() => setQuickPanel('unassigned')}>
                Find Unassigned Periods ({(overview.unassigned_divisions || []).length})
              </button>
              <button type="button" className={`btn btn-sm ${quickPanel === 'conflicts' ? 'btn-primary' : ''}`} onClick={() => setQuickPanel('conflicts')}>
                Resolve Scheduling Conflicts ({k.scheduling_conflicts ?? 0})
              </button>
            </div>
          </div>

          {quickPanel === 'today' && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Today&apos;s Timetable — {overview.today_name || 'Today'} ({(overview.today_slots || []).length})</h3>
              <SlotTable slots={overview.today_slots || []} isAdmin={isAdmin} onDelete={deleteSlot} />
            </div>
          )}

          {quickPanel === 'availability' && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Teacher Availability</h3>
              <table>
                <thead><tr><th>Teacher</th><th>Weekly Periods</th><th>Today</th><th>Status</th></tr></thead>
                <tbody>
                  {(overview.teacher_availability || []).map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.full_name}</strong></td>
                      <td>{t.weekly_periods}</td>
                      <td>{t.today_periods}</td>
                      <td><span className={`badge ${t.today_periods === 0 ? 'badge-green' : 'badge-gold'}`}>{t.status}</span></td>
                    </tr>
                  ))}
                  {(overview.teacher_availability || []).length === 0 && <tr><td colSpan={4} className="muted">No active teachers found.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {quickPanel === 'unassigned' && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Unassigned Classes / Divisions ({(overview.unassigned_divisions || []).length})</h3>
              {(overview.unassigned_divisions || []).length === 0 ? (
                <div className="alert alert-ok">Every class and division has timetable periods assigned!</div>
              ) : (
                <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                  {(overview.unassigned_divisions || []).map((d) => (
                    <button key={d.id} type="button" className="btn btn-sm" onClick={() => onNavigate?.('tt-create')}>
                      {d.class_label} (Unassigned)
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {quickPanel === 'conflicts' && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Scheduling Conflicts ({(overview.conflicts || []).length})</h3>
              {(overview.conflicts || []).length === 0 ? (
                <div className="alert alert-ok">No teacher or classroom scheduling conflicts detected.</div>
              ) : (
                <table>
                  <thead><tr><th>Type</th><th>Day</th><th>Conflict Details</th>{isAdmin && <th>Resolve</th>}</tr></thead>
                  <tbody>
                    {(overview.conflicts || []).map((c, idx) => (
                      <tr key={idx}>
                        <td><span className="badge badge-red">{c.type}</span></td>
                        <td>{c.day}</td>
                        <td style={{ fontSize: 12 }}>{c.detail}</td>
                        {isAdmin && (
                          <td>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteSlot(c.slot_b_id)}>
                              Remove Conflict Slot
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. CREATE TIMETABLE */}
      {view === 'tt-create' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Timetable (10 Fields + 6 Automatic Conflict Checks)</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
              Automatically checks: teacher clash, class occupancy, classroom availability, teacher availability, weekly workload limit, and overlapping periods.
            </div>
            <form onSubmit={createSlot} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Academic Year</span>
                <select value={slotForm.academic_year_id} onChange={(e) => setSlotForm({ ...slotForm, academic_year_id: e.target.value })}>
                  <option value="">Select Academic Year</option>
                  {(meta.academic_years || []).map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Semester *</span>
                <select value={slotForm.semester_id} onChange={(e) => setSlotForm({ ...slotForm, semester_id: e.target.value })} required>
                  <option value="">Select Semester</option>
                  {(meta.semesters || []).map((sem) => <option key={sem.id} value={sem.id}>{sem.name}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Standard</span>
                <select
                  value={slotForm.standard_id}
                  onChange={(e) => setSlotForm({ ...slotForm, standard_id: e.target.value, division_id: '' })}
                >
                  <option value="">Select Standard (1–12)</option>
                  {(meta.standards || []).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Division *</span>
                <select value={slotForm.division_id} onChange={(e) => setSlotForm({ ...slotForm, division_id: e.target.value })} required>
                  <option value="">Select Division</option>
                  {(meta.divisions || [])
                    .filter((d) => !slotForm.standard_id || String(d.standard_id) === slotForm.standard_id)
                    .map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Subject *</span>
                <select value={slotForm.subject_id} onChange={(e) => setSlotForm({ ...slotForm, subject_id: e.target.value })} required>
                  <option value="">Select Subject</option>
                  {(meta.subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Teacher *</span>
                <select value={slotForm.teacher_user_id} onChange={(e) => setSlotForm({ ...slotForm, teacher_user_id: e.target.value })} required>
                  <option value="">Assign Teacher</option>
                  {(meta.teachers || []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Day *</span>
                <select value={slotForm.day_of_week} onChange={(e) => setSlotForm({ ...slotForm, day_of_week: e.target.value })}>
                  {days.map((d) => <option key={d}>{d}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Period (auto-fills time)</span>
                <select
                  value={slotForm.period_id}
                  onChange={(e) => {
                    const pid = e.target.value
                    const p = (meta.periods || []).find((x) => String(x.id) === pid)
                    setSlotForm({
                      ...slotForm,
                      period_id: pid,
                      start_time: p ? p.start_time : slotForm.start_time,
                      end_time: p ? p.end_time : slotForm.end_time,
                    })
                  }}
                >
                  <option value="">Custom Time</option>
                  {(meta.periods || []).filter((p) => p.is_break === 0).map((p) => (
                    <option key={p.id} value={p.id}>{p.label} ({p.start_time}–{p.end_time})</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Start Time *</span>
                <input type="time" value={slotForm.start_time} onChange={(e) => setSlotForm({ ...slotForm, start_time: e.target.value })} required />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>End Time *</span>
                <input type="time" value={slotForm.end_time} onChange={(e) => setSlotForm({ ...slotForm, end_time: e.target.value })} required />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11 }}>Classroom</span>
                <select value={slotForm.room_id} onChange={(e) => setSlotForm({ ...slotForm, room_id: e.target.value })}>
                  <option value="">Select Classroom (Optional)</option>
                  {(meta.rooms || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <div style={{ display: 'flex', alignItems: 'end' }}>
                <button className="btn btn-primary" style={{ width: '100%' }}>Validate &amp; Add Slot</button>
              </div>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>All Scheduled Slots ({slots.length})</h3>
            <SlotTable slots={slots} isAdmin={isAdmin} onDelete={deleteSlot} />
          </div>
        </div>
      )}

      {/* 3 & 5. TEACHER-WISE & MY TEACHING TIMETABLE (Dual interface for Root Admin under ONE account) */}
      {view === 'tt-teacher' && (
        <TeacherTimetableView user={user} meta={meta} isSelfOnly={false} />
      )}

      {view === 'tt-my' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {user?.is_root_admin && (
            <div className="card" style={{ borderLeft: '4px solid var(--maroon)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0 }}>My Teaching Timetable — Root Admin Dual Mode</h3>
                  <div className="muted" style={{ fontSize: 12 }}>
                    One login account, two separate interfaces: School Management (Root Admin Dashboard) &amp; Personal Teaching Schedule.
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('dashboard')}>
                  Switch to Root Admin Dashboard
                </button>
              </div>
              <div className="row-gap" style={{ marginTop: 12, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(rootTeacher.profile?.teacher_role_enabled)}
                    onChange={(e) => saveRootTeacherProfile({ teacher_role_enabled: e.target.checked })}
                  />
                  <strong>Enable my Teacher Role</strong>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <span>Availability:</span>
                  <select
                    value={rootTeacher.profile?.availability_status || 'Available'}
                    onChange={(e) => saveRootTeacherProfile({ availability_status: e.target.value })}
                  >
                    <option>Available</option>
                    <option>Busy</option>
                    <option>In Meeting</option>
                    <option>On Leave</option>
                  </select>
                </label>
                <span className="badge badge-blue">
                  Today ({rootTeacher.today_name || 'Today'}): {(rootTeacher.today_classes || []).length} class(es)
                </span>
                <span className="badge badge-gold">
                  Rooms: {(rootTeacher.assigned_rooms || []).join(', ') || 'None yet'}
                </span>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('tt-substitution')}>
                  Manage Substitutions
                </button>
              </div>
            </div>
          )}

          {(!user?.is_root_admin || rootTeacher.profile?.teacher_role_enabled) ? (
            <TeacherTimetableView user={user} meta={meta} isSelfOnly={true} />
          ) : (
            <div className="card">
              <div className="muted">
                Your personal Teacher Role is currently <strong>disabled</strong>. Toggle <strong>Enable my Teacher Role</strong> above to assign yourself subjects, standards, divisions, and teaching periods under your single Root Admin login.
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4 & 6. STUDENT / CLASS & DIVISION TIMETABLE (Visual Weekly Grid + Breaks + Changed Periods) */}
      {(view === 'tt-student' || view === 'tt-class') && (
        <ClassTimetableView meta={meta} />
      )}

      {/* 7 & 10. FILTERED TIMETABLE VIEWS */}
      {['tt-subject', 'tt-allocation'].includes(view) && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>{TITLES[view]} ({filteredSlots.length})</h3>
            {view !== 'tt-my' && (
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <select value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)}>
                  <option value="">All Teachers</option>
                  {(meta.teachers || []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
                <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
                  <option value="">All Classes &amp; Divisions</option>
                  {(meta.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
                <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                  <option value="">All Subjects</option>
                  {(meta.subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
          </div>
          <SlotTable slots={filteredSlots} isAdmin={isAdmin} onDelete={deleteSlot} />
        </div>
      )}

      {/* 8. PERIODS & TIME SLOTS */}
      {view === 'tt-periods' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={18} /> Add Period / Assembly / Break / Exam Slot</h3>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                Configure Regular, Saturday, standard-specific (Primary, Upper Primary, Secondary, Higher Secondary), or special Examination schedules.
              </div>
              <form onSubmit={addPeriod} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <input type="number" min="1" value={periodForm.period_no} onChange={(e) => setPeriodForm({ ...periodForm, period_no: Number(e.target.value) })} placeholder="#" />
                <input placeholder="Label (e.g. Morning Assembly)" value={periodForm.label} onChange={(e) => setPeriodForm({ ...periodForm, label: e.target.value })} required />
                <select value={periodForm.slot_type} onChange={(e) => setPeriodForm({ ...periodForm, slot_type: e.target.value, is_break: e.target.value !== 'Class Period' })}>
                  <option>Class Period</option>
                  <option>Assembly</option>
                  <option>Short Break</option>
                  <option>Lunch Break</option>
                  <option>Exam Slot</option>
                </select>
                <select value={periodForm.schedule_profile} onChange={(e) => setPeriodForm({ ...periodForm, schedule_profile: e.target.value })}>
                  <option>Regular</option>
                  <option>Saturday</option>
                  <option>Primary (1-5)</option>
                  <option>Upper Primary (6-8)</option>
                  <option>Secondary (9-10)</option>
                  <option>Higher Secondary (11-12)</option>
                  <option>Examination</option>
                </select>
                <input type="time" value={periodForm.start_time} onChange={(e) => setPeriodForm({ ...periodForm, start_time: e.target.value })} required />
                <input type="time" value={periodForm.end_time} onChange={(e) => setPeriodForm({ ...periodForm, end_time: e.target.value })} required />
                <button className="btn btn-primary">Save Slot</button>
              </form>
            </div>
          )}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Configured Periods &amp; Schedules</h3>
              <select value={periodProfileFilter} onChange={(e) => setPeriodProfileFilter(e.target.value)}>
                <option value="">All Schedule Profiles</option>
                <option>Regular</option>
                <option>Saturday</option>
                <option>Primary (1-5)</option>
                <option>Upper Primary (6-8)</option>
                <option>Secondary (9-10)</option>
                <option>Higher Secondary (11-12)</option>
                <option>Examination</option>
              </select>
            </div>
            <table>
              <thead><tr><th>#</th><th>Label</th><th>Profile</th><th>Start</th><th>End</th><th>Type</th>{isAdmin && <th>Action</th>}</tr></thead>
              <tbody>
                {(meta.periods || [])
                  .filter((p) => !periodProfileFilter || (p.schedule_profile || 'Regular') === periodProfileFilter)
                  .map((p) => (
                    <tr key={p.id}>
                      <td>{p.period_no}</td>
                      <td><strong>{p.label}</strong></td>
                      <td><span className="badge badge-blue">{p.schedule_profile || 'Regular'}</span></td>
                      <td>{p.start_time}</td>
                      <td>{p.end_time}</td>
                      <td><span className={`badge ${p.is_break ? 'badge-gold' : 'badge-green'}`}>{p.slot_type || (p.is_break ? 'Break' : 'Class Period')}</span></td>
                      {isAdmin && <td><button type="button" className="btn btn-danger btn-sm" onClick={() => deletePeriod(p.id)}><Trash2 size={13} /> Delete</button></td>}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 9. SUBSTITUTION MANAGEMENT */}
      {view === 'tt-substitution' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Absent Teachers &amp; Affected Periods ({absentPlan.day_name || absentPlan.date})</h3>
              <input
                type="date"
                value={subForm.sub_date}
                onChange={(e) => {
                  const dt = e.target.value
                  setSubForm({ ...subForm, sub_date: dt })
                  api(`/api/timetable-mgmt/substitutions/absent-plan?date=${dt}`).then((d) => setAbsentPlan(d)).catch(() => {})
                }}
              />
            </div>
            {(absentPlan.absent_teachers || []).length === 0 ? (
              <div className="muted">No teachers marked Absent or On Leave on {absentPlan.date}.</div>
            ) : (
              <>
                <div className="row-gap" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
                  <strong>Absent / On Leave:</strong>
                  {absentPlan.absent_teachers.map((t) => (
                    <span key={t.id} className="badge badge-red">{t.full_name} ({t.reason_status})</span>
                  ))}
                </div>
                <table>
                  <thead><tr><th>Time</th><th>Class &amp; Subject</th><th>Absent Teacher</th><th>Available Substitutes</th><th>Action</th></tr></thead>
                  <tbody>
                    {(absentPlan.affected_periods || []).map((p) => (
                      <tr key={p.id}>
                        <td>{p.start_time}–{p.end_time}</td>
                        <td><strong>{p.class_label}</strong><div className="muted" style={{ fontSize: 11 }}>{p.subject_name}</div></td>
                        <td>{p.teacher_name}</td>
                        <td style={{ fontSize: 12 }}>{(p.available_substitutes || []).map((a) => a.full_name).join(', ') || 'None free'}</td>
                        <td>
                          {p.assigned_substitute_id ? (
                            <span className="badge badge-green">Covered</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => setSubForm({
                                ...subForm,
                                timetable_id: String(p.id),
                                substitute_teacher_id: String(p.available_substitutes?.[0]?.id || ''),
                                reason: 'Teacher absent',
                              })}
                            >
                              Select Slot
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(absentPlan.affected_periods || []).length === 0 && (
                      <tr><td colSpan={5} className="muted">No scheduled classes affected on {absentPlan.day_name}.</td></tr>
                    )}
                  </tbody>
                </table>
              </>
            )}
          </div>

          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Users size={18} /> Assign Substitute Teacher (Auto-Notifies Affected Teachers)</h3>
              <form onSubmit={assignSub} className="form-row">
                <select value={subForm.timetable_id} onChange={(e) => setSubForm({ ...subForm, timetable_id: e.target.value })} required>
                  <option value="">Select Class Slot</option>
                  {slots.map((s) => <option key={s.id} value={s.id}>{s.day_of_week} {s.start_time} · {s.class_label} ({s.subject_name})</option>)}
                </select>
                <input type="date" value={subForm.sub_date} onChange={(e) => setSubForm({ ...subForm, sub_date: e.target.value })} required />
                <select value={subForm.substitute_teacher_id} onChange={(e) => setSubForm({ ...subForm, substitute_teacher_id: e.target.value })} required>
                  <option value="">Substitute Teacher</option>
                  {(meta.teachers || []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
                <input placeholder="Reason" value={subForm.reason} onChange={(e) => setSubForm({ ...subForm, reason: e.target.value })} />
                <button className="btn btn-primary">Assign &amp; Notify</button>
              </form>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Substitution Log ({substitutions.length})</h3>
            <table>
              <thead><tr><th>Date</th><th>Class / Subject</th><th>Original Teacher</th><th>Substitute</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {substitutions.map((s) => (
                  <tr key={s.id}>
                    <td>{s.sub_date}</td>
                    <td><strong>{s.class_label}</strong><div className="muted" style={{ fontSize: 11 }}>{s.subject_name} · {s.start_time}–{s.end_time}</div></td>
                    <td>{s.original_teacher_name || '—'}</td>
                    <td><strong>{s.substitute_teacher_name}</strong></td>
                    <td>{s.reason || '—'}</td>
                    <td><span className="badge badge-green">{s.status}</span></td>
                  </tr>
                ))}
                {substitutions.length === 0 && <tr><td colSpan={6} className="muted">No substitutions assigned yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 11. WEEKLY / MONTHLY VIEW + HOLIDAY & EVENT CALENDAR */}
      {view === 'tt-weekly' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{calendarMode === 'weekly' ? 'Weekly Timetable Grid' : 'Monthly Schedule Overview'}</h3>
              <div className="row-gap">
                <button type="button" className={`btn btn-sm ${calendarMode === 'weekly' ? 'btn-primary' : ''}`} onClick={() => setCalendarMode('weekly')}>Weekly</button>
                <button type="button" className={`btn btn-sm ${calendarMode === 'monthly' ? 'btn-primary' : ''}`} onClick={() => setCalendarMode('monthly')}>Monthly</button>
              </div>
            </div>
            {calendarMode === 'weekly' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                {days.map((day) => {
                  const daySlots = slots.filter((s) => s.day_of_week === day)
                  return (
                    <div key={day} style={{ background: 'rgba(112,44,50,0.05)', padding: 10, borderRadius: 10 }}>
                      <strong style={{ color: '#60402F' }}>{day} ({daySlots.length})</strong>
                      <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                        {daySlots.map((s) => (
                          <div key={s.id} style={{ background: '#FFF8F0', padding: 8, borderRadius: 8, border: '1px solid rgba(112,44,50,0.12)', fontSize: 12 }}>
                            <div><strong>{s.start_time}–{s.end_time}</strong> · {s.class_label}</div>
                            <div>{s.subject_name}</div>
                            <div className="muted">{s.teacher_name} · {s.room_name}</div>
                          </div>
                        ))}
                        {daySlots.length === 0 && <div className="muted" style={{ fontSize: 12 }}>No classes</div>}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                Monthly view repeats the active weekly schedule across the month ({slots.length} weekly slots × ~4 weeks = <strong>{slots.length * 4}</strong> scheduled sessions/month).
                <div style={{ marginTop: 10 }}>
                  <SlotTable slots={slots} isAdmin={isAdmin} onDelete={deleteSlot} />
                </div>
              </div>
            )}
          </div>

          {user?.is_root_admin && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Academic Years &amp; Divide into Semesters (Root Admin)</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                <form onSubmit={createAcademicYear} style={{ display: 'grid', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Add Academic Year</strong>
                  <div className="form-row">
                    <input placeholder="e.g. 2027-28" value={ayForm.name} onChange={(e) => setAyForm({ ...ayForm, name: e.target.value })} required style={{ width: 110 }} />
                    <input type="date" value={ayForm.start_date} onChange={(e) => setAyForm({ ...ayForm, start_date: e.target.value })} required />
                    <input type="date" value={ayForm.end_date} onChange={(e) => setAyForm({ ...ayForm, end_date: e.target.value })} required />
                    <button className="btn btn-primary btn-sm">Add Year</button>
                  </div>
                </form>
                <form onSubmit={divideYearIntoSemesters} style={{ display: 'grid', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Divide Year into Semesters / Terms</strong>
                  <div className="form-row">
                    <select value={divideForm.academic_year_id} onChange={(e) => setDivideForm({ ...divideForm, academic_year_id: e.target.value })}>
                      {(meta.academic_years || []).map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
                    </select>
                    <select value={divideForm.count} onChange={(e) => setDivideForm({ ...divideForm, count: Number(e.target.value) })}>
                      <option value={2}>2 Parts</option>
                      <option value={3}>3 Parts</option>
                      <option value={4}>4 Parts</option>
                    </select>
                    <input value={divideForm.label_prefix} onChange={(e) => setDivideForm({ ...divideForm, label_prefix: e.target.value })} placeholder="Semester / Term" style={{ width: 110 }} />
                    <button className="btn btn-primary btn-sm">Auto-Divide</button>
                  </div>
                </form>
              </div>
              <div className="row-gap" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                {(meta.semesters || []).map((sem) => (
                  <span key={sem.id} className="badge badge-blue">
                    {sem.name}: {sem.start_date || '—'} → {sem.end_date || '—'}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>
                Built-in Calendar — {new Date(calYear, calMonth - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}
              </h3>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <select value={calDivisionId} onChange={(e) => setCalDivisionId(e.target.value)} title="Filter calendar timetable by class">
                  <option value="">All Classes</option>
                  {(meta.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
                <select value={calTeacherId} onChange={(e) => setCalTeacherId(e.target.value)} title="Filter calendar timetable by teacher">
                  <option value="">All Teachers</option>
                  {(meta.teachers || []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
                <button type="button" className="btn btn-sm" onClick={() => {
                  if (calMonth === 1) { setCalMonth(12); setCalYear((y) => y - 1) } else setCalMonth((m) => m - 1)
                }}>← Prev</button>
                <button type="button" className="btn btn-sm" onClick={() => {
                  if (calMonth === 12) { setCalMonth(1); setCalYear((y) => y + 1) } else setCalMonth((m) => m + 1)
                }}>Next →</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} style={{ textAlign: 'center', fontWeight: 700, fontSize: 11, color: '#60402F', padding: 4 }}>{d}</div>
              ))}
              {Array.from({ length: new Date(calYear, calMonth - 1, 1).getDay() }).map((_, i) => <div key={`pad-${i}`} />)}
              {(monthData.days || []).map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => { setSelectedCalDay(day); setEventForm((f) => ({ ...f, event_date: day.date })) }}
                  style={{
                    textAlign: 'left',
                    padding: 6,
                    borderRadius: 8,
                    border: selectedCalDay?.date === day.date ? '2px solid #702C32' : '1px solid rgba(112,44,50,0.14)',
                    background: day.is_holiday ? '#FBE4E6' : '#FFF8F0',
                    cursor: 'pointer',
                    minHeight: 68,
                    display: 'grid',
                    alignContent: 'start',
                    gap: 2,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: '#60402F' }}>
                    <span>{day.day}</span>
                    {!day.is_holiday && day.class_count > 0 && <span style={{ fontSize: 10, color: '#702C32' }}>{day.class_count} cls</span>}
                  </div>
                  {day.semester && <div style={{ fontSize: 9.5, color: '#60402F', opacity: 0.75 }}>{day.semester.name}</div>}
                  {day.events?.map((ev) => (
                    <div key={ev.id} style={{ fontSize: 9.5, fontWeight: 700, color: ev.event_type === 'Holiday' || ev.event_type === 'Vacation' ? '#b71c1c' : '#1d4ed8' }}>
                      {ev.title}
                    </div>
                  ))}
                  {day.dow === 0 && day.events?.length === 0 && <div style={{ fontSize: 9.5, color: '#b71c1c' }}>Sunday</div>}
                </button>
              ))}
            </div>
            {selectedCalDay && (
              <div style={{ marginTop: 12, padding: 12, background: 'rgba(112,44,50,0.05)', borderRadius: 8, fontSize: 12 }}>
                <div style={{ marginBottom: 6 }}>
                  <strong>{selectedCalDay.date} ({selectedCalDay.weekday})</strong>
                  {selectedCalDay.academic_year && <> · {selectedCalDay.academic_year}</>}
                  {selectedCalDay.semester && <> · {selectedCalDay.semester.name}</>}
                </div>
                {selectedCalDay.is_holiday ? (
                  <span className="badge badge-red">Holiday / No Classes Scheduled</span>
                ) : (selectedCalDay.classes || []).length === 0 ? (
                  <div className="muted">No timetable classes scheduled for this date / semester / filter.</div>
                ) : (
                  <table>
                    <thead><tr><th>Time</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead>
                    <tbody>
                      {selectedCalDay.classes.map((c) => (
                        <tr key={c.id}>
                          <td>{c.start_time}–{c.end_time}</td>
                          <td><strong>{c.class_label}</strong></td>
                          <td>{c.subject_name}</td>
                          <td>
                            {c.teacher_name}
                            {c.substitute_teacher_name && <span className="badge badge-red" style={{ marginLeft: 6 }}>Sub: {c.substitute_teacher_name}</span>}
                          </td>
                          <td>{c.room_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>School Holiday &amp; Event Calendar</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
              Both Root Admin and Sub Admins / Admins can add holidays, festivals, vacations, half-days, and exam dates to the shared calendar.
            </div>
            {isAdmin && (
              <form onSubmit={addCalendarEvent} className="form-row" style={{ marginBottom: 12 }}>
                <input placeholder="Holiday / Event Title *" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} required />
                <select value={eventForm.event_type} onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value })}>
                  <option>Holiday</option>
                  <option>Festival</option>
                  <option>Vacation</option>
                  <option>Exam</option>
                  <option>Half-Day</option>
                  <option>Event</option>
                </select>
                <input type="date" value={eventForm.event_date} onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })} required />
                <input placeholder="Description (optional)" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
                <button className="btn btn-primary">Add to Calendar</button>
              </form>
            )}
            <table>
              <thead><tr><th>Date</th><th>Title</th><th>Type</th><th>Description</th>{isAdmin && <th>Action</th>}</tr></thead>
              <tbody>
                {calendarEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td><strong>{ev.event_date}</strong></td>
                    <td>{ev.title}</td>
                    <td><span className={`badge ${ev.event_type === 'Holiday' || ev.event_type === 'Vacation' ? 'badge-red' : 'badge-blue'}`}>{ev.event_type}</span></td>
                    <td style={{ fontSize: 12 }}>{ev.description || '—'}</td>
                    {isAdmin && <td><button type="button" className="btn btn-danger btn-sm" onClick={() => deleteCalendarEvent(ev.id)}><Trash2 size={13} /> Delete</button></td>}
                  </tr>
                ))}
                {calendarEvents.length === 0 && <tr><td colSpan={isAdmin ? 5 : 4} className="muted">No holidays or events scheduled yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 12. TIMETABLE NOTIFICATIONS */}
      {view === 'tt-notifications' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0 }}>Broadcast Published Timetable</h3>
                <div className="muted" style={{ fontSize: 12 }}>
                  Notifies all scheduled teachers in their Notification Bell and posts a school notice for students &amp; parents.
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={publishTimetable}>
                <Bell size={15} /> Publish &amp; Notify All
              </button>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Bell size={18} /> Teacher Alerts (Substitutions, Changed Periods &amp; Published Schedules)</h3>
            <table>
              <thead><tr><th>Teacher</th><th>Title</th><th>Message</th><th>Status</th><th>Time (UTC)</th></tr></thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td><strong>{n.teacher_name}</strong></td>
                    <td>{n.title}</td>
                    <td style={{ fontSize: 12 }}>{n.body}</td>
                    <td><span className={`badge ${n.is_read ? 'badge-blue' : 'badge-gold'}`}>{n.is_read ? 'Read' : 'Unread'}</span></td>
                    <td style={{ fontSize: 12 }}>{n.created_at}</td>
                  </tr>
                ))}
                {notifications.length === 0 && <tr><td colSpan={5} className="muted">No teacher notifications yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Student &amp; Parent Timetable Notices ({parentNotices.length})</h3>
            <table>
              <thead><tr><th>Title</th><th>Message</th><th>Scope</th><th>Time (UTC)</th></tr></thead>
              <tbody>
                {parentNotices.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.title}</strong></td>
                    <td style={{ fontSize: 12 }}>{p.body}</td>
                    <td><span className="badge badge-blue">{p.scope}</span></td>
                    <td style={{ fontSize: 12 }}>{p.created_at}</td>
                  </tr>
                ))}
                {parentNotices.length === 0 && <tr><td colSpan={4} className="muted">No parent/student timetable notices posted yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Root Admin Scheduling Conflict Alerts ({conflictAlerts.length})</h3>
            <table>
              <thead><tr><th>Alert</th><th>Details</th><th>Time (UTC)</th></tr></thead>
              <tbody>
                {conflictAlerts.map((c) => (
                  <tr key={c.id}>
                    <td><span className="badge badge-red">{c.action}</span></td>
                    <td style={{ fontSize: 12 }}>{c.details}</td>
                    <td style={{ fontSize: 12 }}>{c.created_at}</td>
                  </tr>
                ))}
                {conflictAlerts.length === 0 && <tr><td colSpan={3} className="muted">No scheduling conflict alerts recorded.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 13. TIMETABLE REPORTS (All 8 reports + Excel CSV & PDF Print export) */}
      {view === 'tt-reports' && reports && (() => {
        function downloadExcel(filename, headers, rows) {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
          const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `${filename}.csv`
          a.click()
          URL.revokeObjectURL(url)
        }
        return (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0 }}>Timetable Reports Center</h3>
                <div className="muted" style={{ fontSize: 12 }}>Export any report to Excel (CSV) or save as PDF using Print → Save as PDF.</div>
              </div>
              <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => downloadExcel(
                    'complete_timetable_report',
                    ['Day', 'Start', 'End', 'Class', 'Subject', 'Teacher', 'Room'],
                    slots.map((s) => [s.day_of_week, s.start_time, s.end_time, s.class_label, s.subject_name, s.teacher_name, s.room_name])
                  )}
                >
                  Export Master Excel
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                  Export PDF / Print
                </button>
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>Teacher Workload &amp; Free-Period Report</h3>
                <div className="row-gap">
                  <button type="button" className="btn btn-sm" onClick={() => downloadExcel(
                    'teacher_workload_free_periods',
                    ['Teacher', 'Periods/Wk', 'Hours/Wk', 'Free Periods', 'Max Limit', 'Status'],
                    (reports.workload || []).map((w) => [w.name, w.periods, w.weekly_hours, w.free_periods, w.max_periods, w.status])
                  )}>Excel</button>
                  <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('tt-teacher')}>Individual Teacher Timetable</button>
                </div>
              </div>
              <table>
                <thead><tr><th>Teacher</th><th>Periods/Wk</th><th>Hours/Wk</th><th>Free Periods</th><th>Status</th></tr></thead>
                <tbody>
                  {(reports.workload || []).map((w) => (
                    <tr key={w.teacher_id}>
                      <td><strong>{w.name}</strong></td>
                      <td>{w.periods} / {w.max_periods}</td>
                      <td>{w.weekly_hours} hrs</td>
                      <td>{w.free_periods}</td>
                      <td><span className={`badge ${w.status === 'Overloaded' ? 'badge-red' : 'badge-green'}`}>{w.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>Classroom Utilisation Report</h3>
                <div className="row-gap">
                  <button type="button" className="btn btn-sm" onClick={() => downloadExcel(
                    'classroom_utilisation',
                    ['Room', 'Capacity', 'Periods Used', 'Weekly Slots', 'Utilisation %'],
                    (reports.room_utilisation || []).map((r) => [r.name, r.capacity, r.periods_used, r.total_slots, `${r.utilisation_pct}%`])
                  )}>Excel</button>
                  <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('tt-class')}>Individual Class Timetable</button>
                </div>
              </div>
              <table>
                <thead><tr><th>Room / Lab</th><th>Capacity</th><th>Periods Used</th><th>Weekly Capacity</th><th>Utilisation</th></tr></thead>
                <tbody>
                  {(reports.room_utilisation || []).map((r) => (
                    <tr key={r.room_id}>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.capacity}</td>
                      <td>{r.periods_used}</td>
                      <td>{r.total_slots}</td>
                      <td><span className="badge badge-blue">{r.utilisation_pct}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              <MiniTable title="Subject-wise Timetable" rows={reports.by_subject || []} icon={BarChart3} />
              <MiniTable title="Class-wise Summary" rows={reports.by_class || []} icon={BarChart3} />
              <MiniTable title="By Teacher" rows={reports.by_teacher || []} icon={BarChart3} />
              <MiniTable title="By Day" rows={reports.by_day || []} icon={BarChart3} />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ margin: 0 }}>Substitution Report ({(reports.substitutions || []).length})</h3>
                <button type="button" className="btn btn-sm" onClick={() => downloadExcel(
                  'substitution_report',
                  ['Date', 'Day', 'Time', 'Class', 'Subject', 'Original Teacher', 'Substitute', 'Reason', 'Status'],
                  (reports.substitutions || []).map((s) => [s.sub_date, s.day_of_week, `${s.start_time}-${s.end_time}`, s.class_label, s.subject_name, s.original_teacher_name, s.substitute_teacher_name, s.reason, s.status])
                )}>Excel</button>
              </div>
              <table>
                <thead><tr><th>Date</th><th>Class / Subject</th><th>Original</th><th>Substitute</th><th>Reason</th></tr></thead>
                <tbody>
                  {(reports.substitutions || []).map((s, idx) => (
                    <tr key={idx}>
                      <td>{s.sub_date}</td>
                      <td>{s.class_label} ({s.subject_name})</td>
                      <td>{s.original_teacher_name || '—'}</td>
                      <td><strong>{s.substitute_teacher_name}</strong></td>
                      <td>{s.reason || '—'}</td>
                    </tr>
                  ))}
                  {(reports.substitutions || []).length === 0 && <tr><td colSpan={5} className="muted">No substitutions recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Timetable Conflict Report ({(reports.conflicts || []).length})</h3>
              {(reports.conflicts || []).length === 0 ? (
                <div className="alert alert-ok">Zero scheduling conflicts found across the entire school timetable.</div>
              ) : (
                <table>
                  <thead><tr><th>Type</th><th>Day</th><th>Details</th></tr></thead>
                  <tbody>
                    {reports.conflicts.map((c, idx) => (
                      <tr key={idx}><td><span className="badge badge-red">{c.type}</span></td><td>{c.day}</td><td>{c.detail}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )
      })()}

      {/* 14. TIMETABLE SETTINGS */}
      {view === 'tt-settings' && (
        <div style={{ display: 'grid', gap: 16 }}>
          {isAdmin && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Manage / Increase Divisions per Standard</h3>
              <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                Add new divisions (C, D, E, …) to any Standard 1–12. Leave name blank to auto-assign the next available letter.
              </div>
              <form onSubmit={addDivision} className="form-row" style={{ marginBottom: 12 }}>
                <select value={divForm.standard_id} onChange={(e) => setDivForm({ ...divForm, standard_id: e.target.value })}>
                  {(meta.standards || []).map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
                <input
                  placeholder="Name (optional, auto C/D/E…)"
                  value={divForm.name}
                  onChange={(e) => setDivForm({ ...divForm, name: e.target.value })}
                  style={{ width: 200 }}
                />
                <button className="btn btn-primary btn-sm"><Plus size={14} /> Add Division</button>
              </form>
              <div style={{ display: 'grid', gap: 8 }}>
                {(meta.standards || []).map((st) => {
                  const stdDivs = (meta.divisions || []).filter((d) => d.standard_id === st.id)
                  return (
                    <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
                      <strong style={{ minWidth: 100 }}>{st.label}:</strong>
                      {stdDivs.map((d) => (
                        <span key={d.id} className="badge badge-blue" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {d.division_name}
                          <button
                            type="button"
                            onClick={() => removeDivision(d.id)}
                            title={`Delete ${d.label}`}
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Settings size={18} /> Timetable Settings</h3>
          <form onSubmit={saveSettings} style={{ display: 'grid', gap: 12, maxWidth: 460 }}>
            <label><div className="muted" style={{ fontSize: 12 }}>School Start Time</div><input type="time" value={settings.school_start_time} onChange={(e) => setSettings({ ...settings, school_start_time: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>School End Time</div><input type="time" value={settings.school_end_time} onChange={(e) => setSettings({ ...settings, school_end_time: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Period Duration (minutes)</div><input type="number" min="20" max="90" value={settings.period_duration_minutes} onChange={(e) => setSettings({ ...settings, period_duration_minutes: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Notify Teachers Before Class (minutes)</div><input type="number" min="1" max="60" value={settings.notify_minutes_before} onChange={(e) => setSettings({ ...settings, notify_minutes_before: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Number of Periods per Day</div><input type="number" min="1" max="12" value={settings.periods_per_day || '6'} onChange={(e) => setSettings({ ...settings, periods_per_day: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Max Weekly Periods per Teacher</div><input type="number" min="1" max="60" value={settings.max_weekly_periods_per_teacher || '30'} onChange={(e) => setSettings({ ...settings, max_weekly_periods_per_teacher: e.target.value })} style={{ width: '100%' }} /></label>
            <label><div className="muted" style={{ fontSize: 12 }}>Saturday End Time</div><input type="time" value={settings.saturday_end_time || '12:30'} onChange={(e) => setSettings({ ...settings, saturday_end_time: e.target.value })} style={{ width: '100%' }} /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={settings.saturday_enabled !== 'false'} onChange={(e) => setSettings({ ...settings, saturday_enabled: e.target.checked ? 'true' : 'false' })} />
              <span>Enable Saturday Schedule</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={settings.prevent_clashes === 'true'} onChange={(e) => setSettings({ ...settings, prevent_clashes: e.target.checked ? 'true' : 'false' })} />
              <span>Prevent teacher &amp; classroom clashes automatically</span>
            </label>
            {isAdmin && <button className="btn btn-primary">Save Timetable Settings</button>}
          </form>
          </div>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, onClick }) {
  return (
    <button type="button" className="card" onClick={onClick} style={{ textAlign: 'left', cursor: 'pointer', border: '1px solid rgba(112,44,50,0.12)' }}>
      <div className="muted" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: '#60402F' }}>{value}</div>
    </button>
  )
}

function SlotTable({ slots, isAdmin, onDelete }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead>
          <tr><th>Day</th><th>Time</th><th>Class &amp; Division</th><th>Subject</th><th>Teacher</th><th>Room</th>{isAdmin && <th>Action</th>}</tr>
        </thead>
        <tbody>
          {slots.map((s) => (
            <tr key={s.id}>
              <td><strong>{s.day_of_week}</strong></td>
              <td>{s.start_time}–{s.end_time}</td>
              <td>{s.class_label}</td>
              <td>{s.subject_name}</td>
              <td>{s.teacher_name}</td>
              <td>{s.room_name}</td>
              {isAdmin && <td><button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete(s.id)}><Trash2 size={13} /> Delete</button></td>}
            </tr>
          ))}
          {slots.length === 0 && <tr><td colSpan={isAdmin ? 7 : 6} className="muted">No timetable slots found.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function MiniTable({ title, rows, icon: Icon }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Icon size={16} /> {title}</h3>
      <table>
        <thead><tr><th>Name</th><th>Periods</th></tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.name}><td>{r.name}</td><td><strong>{r.count}</strong></td></tr>)}
          {rows.length === 0 && <tr><td colSpan={2} className="muted">No data yet.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
