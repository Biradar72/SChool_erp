import React, { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  Layers,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { api } from '../api.js'

function formatUptime(sec) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export default function RootDashboard({ onNavigate }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  function load() {
    setLoading(true)
    setErr('')
    api('/api/root-admin/dashboard')
      .then((d) => setData(d))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  if (loading && !data) {
    return <div className="muted">Loading Root Admin executive dashboard…</div>
  }
  if (err) {
    return <div className="alert alert-error">{err}</div>
  }
  if (!data) return null

  const {
    counts,
    attendance,
    fees,
    upcoming_exams,
    academic_performance,
    learning_academy,
    ai_teacher,
    textbook_status,
    pending_approvals,
    recent_activities,
    system_health,
  } = data

  const feeTotal = Math.max((fees.collected || 0) + (fees.pending || 0), 1)
  const feePct = Math.round(((fees.collected || 0) / feeTotal) * 100)
  const lessonsApprovedPct = textbook_status.daily_lessons_total > 0
    ? Math.round((textbook_status.daily_lessons_approved / textbook_status.daily_lessons_total) * 100)
    : 0

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={26} /> Root Admin Overview
          </h1>
          <div className="muted">
            Live school-wide intelligence across people, academics, fees, Smart Learning, AI Teacher, approvals, and system health.
          </div>
        </div>
        <div className="row-gap">
          <button type="button" className="btn btn-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('root-admin')}>
            <ShieldCheck size={14} /> Admin Management
          </button>
        </div>
      </div>

      {/* System Alerts Strip */}
      {system_health.alerts?.length > 0 && (
        <div className="card" style={{ marginBottom: 16, borderLeft: '4px solid var(--maroon)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <AlertTriangle size={17} />
            <strong>System Alerts ({system_health.alerts.length})</strong>
            <span className={`badge ${system_health.status === 'Healthy' ? 'badge-green' : 'badge-gold'}`} style={{ marginLeft: 'auto' }}>
              {system_health.status}
            </span>
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            {system_health.alerts.map((al, i) => (
              <div key={i} style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`badge ${al.level === 'danger' ? 'badge-red' : al.level === 'warning' ? 'badge-gold' : al.level === 'ok' ? 'badge-green' : 'badge-blue'}`}>
                  {al.level.toUpperCase()}
                </span>
                <span>{al.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1. People Counts */}
      <div className="kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
        <KpiCard icon={Users} label="Total Students" value={counts.total_students} sub={`${counts.active_students} active`} onClick={() => onNavigate?.('students')} />
        <KpiCard icon={GraduationCap} label="Teachers" value={counts.total_teachers} sub="Assigned staff" onClick={() => onNavigate?.('staff')} />
        <KpiCard icon={Users} label="Parents" value={counts.total_parents} sub="Linked accounts" onClick={() => onNavigate?.('students')} />
        <KpiCard icon={ShieldCheck} label="Sub Admins" value={counts.total_sub_admins} sub="Delegated admins" onClick={() => onNavigate?.('root-admin')} />
        <KpiCard icon={Layers} label="Standards" value={counts.total_standards} sub="Maharashtra Board" onClick={() => onNavigate?.('timetable')} />
        <KpiCard icon={Layers} label="Divisions" value={counts.total_divisions} sub="Active sections" onClick={() => onNavigate?.('timetable')} />
        <KpiCard icon={BookOpen} label="Subjects" value={counts.total_subjects} sub="Configured catalog" onClick={() => onNavigate?.('manage-learning')} />
        <KpiCard
          icon={CheckCircle2}
          label={attendance.is_fallback ? `Attendance (${attendance.date})` : "Today's Attendance"}
          value={`${attendance.percentage}%`}
          sub={`${attendance.present_count}/${attendance.total_marked} marked`}
          onClick={() => onNavigate?.('attendance')}
        />
      </div>

      {/* 2. Fees + Pending Approvals + Textbook Status */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <CreditCard size={18} /> Fees Overview
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('fees')}>View</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Collected</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#1b5e20' }}>₹{Number(fees.collected || 0).toLocaleString('en-IN')}</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12 }}>Pending ({fees.pending_invoices} inv.)</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#702C32' }}>₹{Number(fees.pending || 0).toLocaleString('en-IN')}</div>
            </div>
          </div>
          <ProgressBar label={`Collection rate (${feePct}%)`} pct={feePct} />
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <ClipboardCheck size={18} /> Pending Approvals ({pending_approvals.total})
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('content-hub')}>Review</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12, fontSize: 13 }}>
            <StatRow label="Content Hub" value={pending_approvals.breakdown.content_hub} />
            <StatRow label="Daily News" value={pending_approvals.breakdown.daily_news} />
            <StatRow label="GK Items" value={pending_approvals.breakdown.gk_items} />
            <StatRow label="Admissions" value={pending_approvals.breakdown.admissions} />
            <StatRow label="Attendance Fixes" value={pending_approvals.breakdown.attendance_corrections} />
            <StatRow label="Staff Leaves" value={pending_approvals.breakdown.staff_leaves} />
            <StatRow label="Mistake Reports" value={pending_approvals.breakdown.content_reports} />
          </div>
        </div>

        <div className="card">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
            <BookOpen size={18} /> Textbook &amp; Syllabus Status
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
            <StatRow label="Chapters" value={textbook_status.chapters_total} />
            <StatRow label="Topics" value={textbook_status.topics_total} />
            <StatRow label="Completed Ch." value={textbook_status.chapters_completed} />
            <StatRow label="Uploaded PDFs" value={textbook_status.uploaded_files} />
            <StatRow label="Daily Lessons" value={textbook_status.daily_lessons_total} />
            <StatRow label="Pending Review" value={textbook_status.daily_lessons_pending} />
          </div>
          <ProgressBar label={`Approved daily lessons (${lessonsApprovedPct}%)`} pct={lessonsApprovedPct} />
        </div>
      </div>

      {/* 3. Academic Performance + Upcoming Examinations */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <GraduationCap size={18} /> Student Academic Performance
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('marks')}>Exams</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
            <MiniStat label="Average" value={`${academic_performance.avg_pct}%`} />
            <MiniStat label="Highest" value={`${academic_performance.highest_pct}%`} />
            <MiniStat label="Lowest" value={`${academic_performance.lowest_pct}%`} />
          </div>
          {academic_performance.by_subject?.length > 0 ? (
            <div style={{ display: 'grid', gap: 8 }}>
              {academic_performance.by_subject.map((s) => (
                <ProgressBar key={s.subject} label={`${s.subject} (${s.avg_pct}%)`} pct={s.avg_pct} />
              ))}
            </div>
          ) : (
            <div className="muted">No examination marks recorded yet.</div>
          )}
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <Calendar size={18} /> {upcoming_exams.is_recent_fallback ? 'Scheduled / Recent Exams' : 'Upcoming Examinations'}
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('marks')}>Manage</button>
          </div>
          {upcoming_exams.items?.length > 0 ? (
            <table>
              <thead><tr><th>Examination</th><th>Type</th><th>Start Date</th></tr></thead>
              <tbody>
                {upcoming_exams.items.map((ex) => (
                  <tr key={ex.id}>
                    <td><strong>{ex.name}</strong></td>
                    <td>{ex.exam_type}</td>
                    <td>{ex.start_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="muted">No examinations scheduled yet.</div>
          )}
        </div>
      </div>

      {/* 4. Learning Academy Activity + AI Teacher Usage + System Health */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div className="card">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
            <Sparkles size={18} /> Learning Academy Activity
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
            <StatRow label="Abacus Attempts" value={learning_academy.abacus_attempts} />
            <StatRow label="Vedic Maths" value={learning_academy.vedic_sessions} />
            <StatRow label="Brain Gym Plays" value={learning_academy.brain_gym_scores} />
            <StatRow label="Lessons Done" value={learning_academy.daily_lessons_completed} />
            <StatRow label="Quiz Attempts" value={learning_academy.quiz_attempts} />
            <StatRow label="Writing Posts" value={learning_academy.writing_submissions} />
            <StatRow label="Maths Stars" value={learning_academy.total_maths_stars} />
            <StatRow label="GK Correct" value={learning_academy.total_gk_correct} />
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <Bot size={18} /> AI Teacher Usage
            </h3>
            <span className="badge badge-blue">{ai_teacher.total_queries} sessions</span>
          </div>
          {ai_teacher.by_character?.length > 0 ? (
            <div style={{ display: 'grid', gap: 6, marginBottom: 12, fontSize: 13 }}>
              {ai_teacher.by_character.map((c) => (
                <StatRow key={c.character_key} label={c.character_key} value={`${c.queries} queries`} />
              ))}
            </div>
          ) : (
            <div className="muted" style={{ marginBottom: 10 }}>No AI Teacher sessions yet.</div>
          )}
          {ai_teacher.recent?.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(96,64,47,0.12)', paddingTop: 8 }}>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Recent topics</div>
              {ai_teacher.recent.slice(0, 3).map((q) => (
                <div key={q.id} style={{ fontSize: 12, marginBottom: 3 }}>
                  <strong>{q.character_key}:</strong> {q.topic_query}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
            <Server size={18} /> System Health
          </h3>
          <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
            <StatRow label="API Status" value={system_health.status} />
            <StatRow label="Database" value={system_health.db_connected ? `Connected (${system_health.db_size_kb} KB)` : 'Offline'} />
            <StatRow label="Server Uptime" value={formatUptime(system_health.uptime_seconds)} />
            <StatRow label="Memory (RSS)" value={`${system_health.memory_mb} MB`} />
            <StatRow label="Node Runtime" value={system_health.node_version} />
            <StatRow label="Disabled Accounts" value={system_health.disabled_accounts} />
            <StatRow label="Section Locks" value={system_health.section_locks_enforced ? 'Enforced' : 'Off'} />
          </div>
        </div>
      </div>

      {/* 5. Recent Administrative Activities */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Activity size={18} /> Recent Administrative Activities
          </h3>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('audit')}>Full Audit Log</button>
        </div>
        {recent_activities?.length > 0 ? (
          <table>
            <thead>
              <tr><th>Time (UTC)</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr>
            </thead>
            <tbody>
              {recent_activities.map((a) => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{a.created_at}</td>
                  <td><strong>{a.full_name || 'System'}</strong></td>
                  <td>{a.role_name || '—'}</td>
                  <td><span className="badge badge-blue">{a.action}</span></td>
                  <td style={{ fontSize: 12 }}>{a.details || `${a.entity_type}${a.entity_id ? ` #${a.entity_id}` : ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="muted">No recent administrative activity.</div>
        )}
      </div>
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, sub, onClick }) {
  return (
    <button
      type="button"
      className="card"
      onClick={onClick}
      style={{
        textAlign: 'left',
        cursor: 'pointer',
        border: '1px solid rgba(112, 44, 50, 0.12)',
        display: 'grid',
        gap: 4,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--maroon)' }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
        <Icon size={16} />
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#60402F' }}>{value}</div>
      <div className="muted" style={{ fontSize: 11 }}>{sub}</div>
    </button>
  )
}

function StatRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px dashed rgba(96,64,47,0.12)' }}>
      <span className="muted">{label}</span>
      <strong style={{ color: '#60402F' }}>{value}</strong>
    </div>
  )
}

function MiniStat({ label, value }) {
  return (
    <div style={{ background: 'rgba(112, 44, 50, 0.06)', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: '#60402F' }}>{value}</div>
    </div>
  )
}

function ProgressBar({ label, pct }) {
  const safePct = Math.max(0, Math.min(100, Number(pct) || 0))
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
        <span className="muted">{label}</span>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: 'rgba(112, 44, 50, 0.14)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${safePct}%`, background: '#702C32', borderRadius: 99 }} />
      </div>
    </div>
  )
}
