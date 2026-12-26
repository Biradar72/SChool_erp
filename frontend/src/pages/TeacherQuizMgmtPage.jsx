import React, { useEffect, useState } from 'react'
import { CheckCircle2, ClipboardList, Download, Plus, Printer, RefreshCw, Send, Trash2, Upload } from 'lucide-react'
import { api } from '../api.js'

const TITLES = {
  'qz-dashboard': 'Quiz Dashboard',
  'qz-create': 'Create / Upload Quiz',
  'qz-mine': 'My Created Quizzes',
  'qz-assign-class': 'Assign Quiz to Class',
  'qz-assign-students': 'Assign Quiz to Selected Students',
  'qz-active': 'Active Quizzes',
  'qz-scheduled': 'Scheduled Quizzes',
  'qz-attempts': 'Student Quiz Attempts',
  'qz-results': 'Quiz Results & Marks',
  'qz-pending': 'Pending Quiz Attempts',
  'qz-reports': 'Quiz Performance Reports',
  'qz-settings': 'Quiz Settings',
}

const Q_TYPES = ['MCQ', 'True/False', 'Fill in the Blank', 'Short Answer', 'Long Answer', 'Match the Following']

function downloadCsv(filename, headers, rows) {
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

export default function TeacherQuizMgmtPage({ view = 'qz-dashboard', onNavigate }) {
  const [dash, setDash] = useState({ kpis: {} })
  const [quizzes, setQuizzes] = useState([])
  const [results, setResults] = useState([])
  const [meta, setMeta] = useState({ divisions: [], subjects: [] })
  const [students, setStudents] = useState([])

  const [form, setForm] = useState({
    title: '', description: '', division_id: '', subject_id: '',
    timer_enabled: false, duration_minutes: '20', allow_retakes: false,
    start_at: '', due_at: '', status: 'Draft', file_id: null, file_name: '',
  })
  const [questions, setQuestions] = useState([
    { question_type: 'MCQ', question_text: '', options: ['', '', '', ''], correct_answer: '', marks: '2' },
  ])
  const [previewQuiz, setPreviewQuiz] = useState(false)

  const [assignQuizId, setAssignQuizId] = useState('')
  const [selectedDivs, setSelectedDivs] = useState([])
  const [selectedStudents, setSelectedStudents] = useState([])
  const [notifyAssigned, setNotifyAssigned] = useState(true)

  const [evalTarget, setEvalTarget] = useState(null)
  const [evalMarks, setEvalMarks] = useState('0')
  const [evalComment, setEvalComment] = useState('')

  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll() {
    api('/api/quiz-mgmt/dashboard').then(setDash).catch(() => {})
    api('/api/quiz-mgmt/quizzes').then((d) => {
      setQuizzes(d.quizzes || [])
      if (!assignQuizId && d.quizzes?.[0]) setAssignQuizId(String(d.quizzes[0].id))
    }).catch(() => {})
    api('/api/quiz-mgmt/results').then((d) => setResults(d.results || [])).catch(() => {})
    api('/api/teacher-portal/homework/meta').then((m) => {
      setMeta(m)
      if (!form.division_id && m.divisions?.[0]) setForm((f) => ({ ...f, division_id: String(m.divisions[0].id) }))
      if (!form.subject_id && m.subjects?.[0]) setForm((f) => ({ ...f, subject_id: String(m.subjects[0].id) }))
    }).catch(() => {})
    api('/api/student-mgmt/students').then((d) => setStudents(d.students || [])).catch(() => {})
  }

  useEffect(loadAll, [view])

  async function uploadPaper(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const b64 = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] || '')
      r.readAsDataURL(file)
    })
    try {
      const up = await api('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, mime_type: file.type || 'application/octet-stream', entity_type: 'quiz', content_base64: b64 }),
      })
      setForm((f) => ({ ...f, file_id: up.file_id, file_name: up.original_name || file.name }))
      setMsg(`Question paper attached: ${up.original_name || file.name}`)
    } catch (e2) { setErr(e2.message) }
  }

  async function saveQuiz(status) {
    setMsg(''); setErr('')
    try {
      const cleanQuestions = questions.filter((q) => q.question_text.trim()).map((q) => ({
        ...q,
        marks: Number(q.marks || 1),
        options: q.question_type === 'MCQ' ? q.options.filter(Boolean) : q.question_type === 'True/False' ? ['True', 'False'] : [],
      }))
      const r = await api('/api/quiz-mgmt/quizzes', {
        method: 'POST',
        body: JSON.stringify({ ...form, status, questions: cleanQuestions }),
      })
      setMsg(`Quiz saved (${status}) with ${r.question_count} question(s), total ${r.total_marks} marks.`)
      setForm((f) => ({ ...f, title: '', description: '', file_id: null, file_name: '' }))
      setQuestions([{ question_type: 'MCQ', question_text: '', options: ['', '', '', ''], correct_answer: '', marks: '2' }])
      setPreviewQuiz(false)
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function assignQuiz(mode) {
    setMsg(''); setErr('')
    try {
      const r = await api(`/api/quiz-mgmt/quizzes/${assignQuizId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignment_mode: mode,
          division_ids: mode === 'class' ? selectedDivs : [],
          student_ids: mode === 'students' ? selectedStudents : [],
          notify: notifyAssigned,
        }),
      })
      setMsg(`Quiz assigned to ${r.recipients} student(s) (${mode === 'class' ? 'Entire Class' : 'Selected Students — Private'}). Notified: ${r.notified} parent(s).`)
      setSelectedDivs([])
      setSelectedStudents([])
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function saveEvaluation(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      const r = await api(`/api/quiz-mgmt/results/${evalTarget.id}/evaluate`, {
        method: 'PATCH',
        body: JSON.stringify({ manual_marks: Number(evalMarks), teacher_comment: evalComment }),
      })
      setMsg(`Evaluation published! Final score: ${r.obtained} (${r.percentage}%).`)
      setEvalTarget(null)
      loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  const k = dash.kpis || {}

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardList size={24} /> {TITLES[view] || 'Quiz Management'}
          </h1>
          <div className="muted">Standalone Quiz Management (separate from Homework) — optional timer, private selected-student quizzes &amp; auto MCQ grading.</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {/* QUIZ DASHBOARD */}
      {view === 'qz-dashboard' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <Kpi label="Total Quizzes" value={k.total_quizzes || 0} />
            <Kpi label="Active Quizzes" value={k.active_quizzes || 0} color="#1b5e20" />
            <Kpi label="Scheduled" value={k.scheduled_quizzes || 0} color="#1d4ed8" />
            <Kpi label="Drafts" value={k.drafts || 0} color="#8a6d00" />
            <Kpi label="Total Attempts" value={k.total_attempts || 0} color="#702C32" />
            <Kpi label="Pending Evals" value={k.pending_evals || 0} color="#b71c1c" />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Quick Actions</h3>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('qz-create')}><Plus size={14} /> Create / Upload Quiz</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('qz-assign-class')}>Assign to Entire Class</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('qz-assign-students')}>Assign to Selected Students</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('qz-results')}>Quiz Results &amp; Marks</button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / UPLOAD QUIZ */}
      {view === 'qz-create' && (
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          <div className="form-row">
            <input placeholder="Quiz title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={{ flex: 2 }} />
            <select value={form.division_id} onChange={(e) => setForm({ ...form, division_id: e.target.value })}>
              {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
            </select>
            <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
              {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <textarea rows={2} placeholder="Quiz description / instructions for students…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ width: '100%' }} />

          {/* Optional Timer Settings */}
          <div style={{ padding: 12, borderRadius: 10, background: 'rgba(112,44,50,0.05)', display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={form.timer_enabled} onChange={(e) => setForm({ ...form, timer_enabled: e.target.checked })} />
              Enable Timer ({form.timer_enabled ? 'Timed Quiz' : 'No timer — complete by deadline'})
            </label>
            {form.timer_enabled && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                Duration (mins):
                <input type="number" min="1" max="180" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} style={{ width: 70 }} />
              </label>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={form.allow_retakes} onChange={(e) => setForm({ ...form, allow_retakes: e.target.checked })} />
              Allow retakes
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              Due: <input type="date" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
            </label>
          </div>

          {/* Question Builder */}
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Questions ({questions.length})</strong>
              <button type="button" className="btn btn-sm" onClick={() => setQuestions((qs) => [...qs, { question_type: 'MCQ', question_text: '', options: ['', '', '', ''], correct_answer: '', marks: '2' }])}>
                <Plus size={13} /> Add Question
              </button>
            </div>
            {questions.map((q, idx) => (
              <div key={idx} style={{ padding: 10, borderRadius: 10, border: '1px solid var(--border)', display: 'grid', gap: 8 }}>
                <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                  <select value={q.question_type} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, question_type: e.target.value } : it)))}>
                    {Q_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <input style={{ flex: 1 }} placeholder={`Question ${idx + 1} text…`} value={q.question_text} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, question_text: e.target.value } : it)))} />
                  <input type="number" min="1" style={{ width: 70 }} placeholder="Marks" value={q.marks} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, marks: e.target.value } : it)))} />
                  {questions.length > 1 && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
                  )}
                </div>
                {q.question_type === 'MCQ' && (
                  <div className="form-row">
                    {[0, 1, 2, 3].map((oi) => (
                      <input key={oi} placeholder={`Option ${oi + 1}`} value={q.options[oi] || ''} onChange={(e) => setQuestions((prev) => prev.map((it, i) => {
                        if (i !== idx) return it
                        const nextOpts = [...it.options]; nextOpts[oi] = e.target.value
                        return { ...it, options: nextOpts }
                      }))} />
                    ))}
                  </div>
                )}
                {['MCQ', 'True/False', 'Fill in the Blank'].includes(q.question_type) && (
                  <input placeholder={q.question_type === 'True/False' ? 'Correct Answer: True or False' : 'Correct Answer (used for auto-marking)'} value={q.correct_answer} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, correct_answer: e.target.value } : it)))} />
                )}
              </div>
            ))}
          </div>

          <div className="row-gap" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <Upload size={14} /> Upload PDF / Word Paper:
              <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={uploadPaper} />
            </label>
            <div className="row-gap">
              <button type="button" className="btn btn-sm" onClick={() => setPreviewQuiz((v) => !v)}>Preview Quiz</button>
              <button type="button" className="btn btn-sm" onClick={() => saveQuiz('Draft')}>Save Draft</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => saveQuiz('Published')}><Send size={13} /> Publish Quiz</button>
            </div>
          </div>

          {previewQuiz && (
            <div className="alert alert-ok">
              <strong>Preview:</strong> {form.title || 'Untitled Quiz'} — {questions.filter((q) => q.question_text).length} question(s) · {form.timer_enabled ? `Timer: ${form.duration_minutes} mins` : 'No Timer'}.
            </div>
          )}
        </div>
      )}

      {/* LIST VIEWS: MY QUIZZES / ACTIVE / SCHEDULED */}
      {['qz-mine', 'qz-active', 'qz-scheduled'].includes(view) && (
        <div className="card">
          <table>
            <thead><tr><th>Title</th><th>Class / Subject</th><th>Timer</th><th>Questions / Marks</th><th>Attempts</th><th>Status</th></tr></thead>
            <tbody>
              {quizzes
                .filter((q) => view === 'qz-mine' ? true : view === 'qz-active' ? q.status === 'Published' : q.status === 'Scheduled')
                .map((q) => (
                  <tr key={q.id}>
                    <td><strong>{q.title}</strong></td>
                    <td>{q.class_label || '—'} · {q.subject_name || '—'}</td>
                    <td>{q.timer_enabled ? `${q.duration_minutes} mins` : 'No timer'}</td>
                    <td>{q.question_count} Qs · {q.total_marks} marks</td>
                    <td>{q.attempt_count}</td>
                    <td><span className={`badge ${q.status === 'Published' ? 'badge-green' : q.status === 'Scheduled' ? 'badge-blue' : 'badge-gold'}`}>{q.status}</span></td>
                  </tr>
                ))}
              {quizzes.length === 0 && <tr><td colSpan={6} className="muted">No quizzes created yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ASSIGN OPTION A (CLASS) / OPTION B (SELECTED STUDENTS) */}
      {['qz-assign-class', 'qz-assign-students'].includes(view) && (
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          <h3 style={{ marginTop: 0 }}>{view === 'qz-assign-class' ? 'Option A — Assign Quiz to Entire Class' : 'Option B — Assign Quiz to Selected Students (Private)'}</h3>
          <select value={assignQuizId} onChange={(e) => setAssignQuizId(e.target.value)} style={{ maxWidth: 420 }}>
            {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.total_marks} marks)</option>)}
          </select>

          {view === 'qz-assign-class' ? (
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {meta.divisions.map((d) => (
                <label key={d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, background: 'rgba(112,44,50,0.06)', fontSize: 12.5 }}>
                  <input type="checkbox" checked={selectedDivs.includes(d.id)} onChange={(e) => setSelectedDivs((p) => e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id))} />
                  {d.class_label}
                </label>
              ))}
            </div>
          ) : (
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {students.map((s) => (
                <label key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, background: 'rgba(29,78,216,0.07)', fontSize: 12.5 }}>
                  <input type="checkbox" checked={selectedStudents.includes(s.id)} onChange={(e) => setSelectedStudents((p) => e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id))} />
                  {s.full_name} ({s.class_label})
                </label>
              ))}
            </div>
          )}

          <div className="row-gap">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={notifyAssigned} onChange={(e) => setNotifyAssigned(e.target.checked)} />
              Notify assigned students &amp; parents
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!assignQuizId || (view === 'qz-assign-class' ? selectedDivs.length === 0 : selectedStudents.length === 0)}
              onClick={() => assignQuiz(view === 'qz-assign-class' ? 'class' : 'students')}
            >
              <Send size={13} /> Assign Quiz
            </button>
          </div>
        </div>
      )}

      {/* RESULTS, ATTEMPTS, PENDING & REPORTS */}
      {['qz-attempts', 'qz-results', 'qz-pending', 'qz-reports'].includes(view) && (
        <div style={{ display: 'grid', gap: 16 }}>
          {evalTarget && (
            <div className="card" style={{ border: '2px solid #702C32' }}>
              <h3 style={{ marginTop: 0 }}>Evaluate Descriptive Answers — {evalTarget.student_name} ({evalTarget.quiz_title})</h3>
              <form onSubmit={saveEvaluation} className="form-row">
                <input type="number" min="0" value={evalMarks} onChange={(e) => setEvalMarks(e.target.value)} placeholder="Manual Marks" required />
                <input style={{ flex: 2 }} value={evalComment} onChange={(e) => setEvalComment(e.target.value)} placeholder="Teacher comment / feedback" />
                <button className="btn btn-primary btn-sm"><CheckCircle2 size={13} /> Publish Result</button>
                <button type="button" className="btn btn-sm" onClick={() => setEvalTarget(null)}>Cancel</button>
              </form>
            </div>
          )}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>{TITLES[view]} ({results.length})</h3>
              <div className="row-gap">
                <button type="button" className="btn btn-sm" onClick={() => downloadCsv('quiz_results', ['Student', 'Roll', 'Quiz', 'Marks', 'Total', 'Pct', 'Status'], results.map((r) => [r.student_name, r.roll_no, r.quiz_title, (r.auto_marks || 0) + (r.manual_marks || 0), r.total_marks, `${r.percentage}%`, r.status]))}>
                  <Download size={13} /> Excel (CSV)
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={13} /> PDF / Print</button>
              </div>
            </div>
            <table>
              <thead><tr><th>Student / Roll</th><th>Quiz</th><th>Submitted</th><th>Marks</th><th>%</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {results
                  .filter((r) => view !== 'qz-pending' || r.status === 'Submitted')
                  .map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.student_name}</strong> (#{r.roll_no})</td>
                      <td>{r.quiz_title}</td>
                      <td style={{ fontSize: 11 }}>{r.submitted_at}</td>
                      <td><strong>{(r.auto_marks || 0) + (r.manual_marks || 0)}/{r.total_marks}</strong></td>
                      <td>{r.percentage}%</td>
                      <td><span className={`badge ${r.status === 'Evaluated' ? 'badge-green' : 'badge-gold'}`}>{r.status}</span></td>
                      <td>
                        <button type="button" className="btn btn-sm" onClick={() => { setEvalTarget(r); setEvalMarks(String(r.manual_marks || 0)); setEvalComment(r.teacher_comment || '') }}>
                          Evaluate
                        </button>
                      </td>
                    </tr>
                  ))}
                {results.length === 0 && <tr><td colSpan={7} className="muted">No quiz submissions yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QUIZ SETTINGS */}
      {view === 'qz-settings' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Quiz Privacy &amp; Default Settings</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, display: 'grid', gap: 6 }}>
            <li><strong>Teacher Privacy:</strong> You can view and manage only quizzes you created.</li>
            <li><strong>Selected-Student Privacy:</strong> Private student quizzes are invisible to unselected students.</li>
            <li><strong>Auto-Marking:</strong> MCQ, True/False &amp; Fill-in-the-Blank are scored automatically upon submission.</li>
            <li><strong>Timer Protection:</strong> Answers auto-save locally to survive disconnects and auto-submit on expiry.</li>
          </ul>
        </div>
      )}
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
