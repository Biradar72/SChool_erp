import React, { useEffect, useState } from 'react'
import { CheckCircle2, FileText, Plus, Send, Trash2, Upload } from 'lucide-react'
import { api } from '../api.js'

const HOMEWORK_TYPES = [
  'Written work',
  'Textbook questions',
  'Maths problems',
  'Reading activity',
  'Project work',
  'Worksheet',
  'Practical activity',
  'Drawing activity',
  'Research assignment',
]

export default function CreateHomeworkPage({ view = 'tp-hw-create', prefill }) {
  const [meta, setMeta] = useState({ academic_years: [], divisions: [], subjects: [], chapters: [], topics: [] })
  const [list, setList] = useState([])
  const [form, setForm] = useState({
    title: '',
    academic_year_id: '',
    division_id: prefill?.division_id || '',
    subject_id: prefill?.subject_id || '',
    chapter_id: '',
    topic_id: '',
    homework_type: 'Written work',
    instructions: '',
    assigned_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    max_marks: '10',
    difficulty: 'Medium',
    allow_file_submission: true,
    file_id: null,
    file_name: '',
  })
  const [questions, setQuestions] = useState([{ question_text: '', marks: '5' }])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function load() {
    api('/api/teacher-portal/homework/meta').then((m) => {
      setMeta(m)
      setForm((f) => ({
        ...f,
        academic_year_id: f.academic_year_id || String(m.active_year_id || m.academic_years?.[0]?.id || ''),
        division_id: f.division_id || String(m.divisions?.[0]?.id || ''),
        subject_id: f.subject_id || String(m.subjects?.[0]?.id || ''),
      }))
    }).catch(() => {})
    api('/api/teacher-portal/homework').then((d) => setList(d.homework || [])).catch(() => {})
  }

  useEffect(load, [])

  const selectedDiv = meta.divisions.find((d) => String(d.id) === String(form.division_id))
  const availChapters = meta.chapters.filter((c) =>
    (!selectedDiv || c.standard_id === selectedDiv.standard_id) &&
    (!form.subject_id || String(c.subject_id) === String(form.subject_id))
  )
  const availTopics = meta.topics.filter((t) => form.chapter_id && String(t.chapter_id) === String(form.chapter_id))

  async function onFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setMsg(''); setErr('')
    try {
      const b64 = await new Promise((res) => {
        const r = new FileReader()
        r.onload = () => res(String(r.result).split(',')[1] || '')
        r.readAsDataURL(file)
      })
      const up = await api('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mime_type: file.type || 'application/octet-stream',
          entity_type: 'homework',
          content_base64: b64,
        }),
      })
      setForm((f) => ({ ...f, file_id: up.file_id, file_name: up.original_name || file.name }))
      setMsg(`Attached securely: ${up.original_name || file.name}`)
    } catch (e2) { setErr(e2.message) }
  }

  async function submitHomework(status) {
    setMsg(''); setErr('')
    try {
      const r = await api('/api/teacher-portal/homework', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          academic_year_id: Number(form.academic_year_id) || null,
          division_id: Number(form.division_id),
          subject_id: Number(form.subject_id),
          chapter_id: form.chapter_id ? Number(form.chapter_id) : null,
          topic_id: form.topic_id ? Number(form.topic_id) : null,
          max_marks: Number(form.max_marks || 0),
          status,
          questions: questions.filter((q) => q.question_text.trim()),
        }),
      })
      setMsg(status === 'Draft'
        ? `Homework saved as Draft (${r.questions_saved} question(s)).`
        : `Homework Published (${r.questions_saved} question(s))!`)
      setForm((f) => ({ ...f, title: '', instructions: '', chapter_id: '', topic_id: '', file_id: null, file_name: '' }))
      setQuestions([{ question_text: '', marks: '5' }])
      load()
    } catch (e2) { setErr(e2.message) }
  }

  async function publishDraft(id) {
    setMsg(''); setErr('')
    try {
      await api(`/api/teacher-portal/homework/${id}/publish`, { method: 'PATCH' })
      setMsg('Draft homework published to students & parents!')
      load()
    } catch (e2) { setErr(e2.message) }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileText size={24} /> {view === 'tp-hw-mine' ? 'My Homework (Drafts & Published)' : 'Create Homework'}
          </h1>
          <div className="muted">Create rich homework with attachments (PDF, Word, Images), inline questions, marks, difficulty &amp; draft publishing.</div>
        </div>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {view !== 'tp-hw-mine' && (
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          <div className="form-row">
            <label style={{ flex: 2, display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Homework Title *</span>
              <input placeholder="e.g. Chapter 4 Practice Worksheet" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Academic Year</span>
              <select value={form.academic_year_id} onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}>
                {meta.academic_years.map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Standard &amp; Division *</span>
              <select value={form.division_id} onChange={(e) => setForm({ ...form, division_id: e.target.value, chapter_id: '', topic_id: '' })}>
                {meta.divisions.map((d) => <option key={d.id} value={d.id}>{d.class_label}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Subject *</span>
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value, chapter_id: '', topic_id: '' })}>
                {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Chapter</span>
              <select value={form.chapter_id} onChange={(e) => setForm({ ...form, chapter_id: e.target.value, topic_id: '' })}>
                <option value="">Select Chapter (optional)</option>
                {availChapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Topic</span>
              <select value={form.topic_id} onChange={(e) => setForm({ ...form, topic_id: e.target.value })}>
                <option value="">Select Topic (optional)</option>
                {availTopics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Homework Type</span>
              <select value={form.homework_type} onChange={(e) => setForm({ ...form, homework_type: e.target.value })}>
                {HOMEWORK_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Assigned Date</span>
              <input type="date" value={form.assigned_date} onChange={(e) => setForm({ ...form, assigned_date: e.target.value })} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Submission Deadline *</span>
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Maximum Marks</span>
              <input type="number" min="0" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 11 }}>Difficulty</span>
              <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                <option>Easy</option><option>Medium</option><option>Hard</option>
              </select>
            </label>
          </div>

          <label style={{ display: 'grid', gap: 4 }}>
            <span className="muted" style={{ fontSize: 11 }}>Description &amp; Instructions</span>
            <textarea rows={3} placeholder="Explain what students need to complete…" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} style={{ width: '100%' }} />
          </label>

          {/* Inline Questions Builder */}
          <div style={{ padding: 12, borderRadius: 10, background: 'rgba(112,44,50,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Questions Added Directly on Platform ({questions.length})</strong>
              <button type="button" className="btn btn-sm" onClick={() => setQuestions((q) => [...q, { question_text: '', marks: '2' }])}>
                <Plus size={13} /> Add Question
              </button>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {questions.map((q, idx) => (
                <div key={idx} className="row-gap" style={{ alignItems: 'center' }}>
                  <input
                    style={{ flex: 1 }}
                    placeholder={`Question ${idx + 1}…`}
                    value={q.question_text}
                    onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, question_text: e.target.value } : it)))}
                  />
                  <input
                    type="number"
                    min="0"
                    style={{ width: 80 }}
                    placeholder="Marks"
                    value={q.marks}
                    onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, marks: e.target.value } : it)))}
                  />
                  {questions.length > 1 && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="row-gap" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <Upload size={14} /> Attachment (PDF / Word / Image):
                <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" onChange={onFileChange} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input type="checkbox" checked={form.allow_file_submission} onChange={(e) => setForm({ ...form, allow_file_submission: e.target.checked })} />
                Allow student photo/PDF submissions
              </label>
            </div>
            <div className="row-gap">
              <button type="button" className="btn btn-sm" onClick={() => submitHomework('Draft')}>Save as Draft</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => submitHomework('Published')}><Send size={13} /> Publish Homework</button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher's Created Homework List (Draft + Published) */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>My Created Homework ({list.length})</h3>
        <table>
          <thead><tr><th>Title / Type</th><th>Class / Subject</th><th>Deadline</th><th>Marks / Difficulty</th><th>Questions</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {list.map((h) => (
              <tr key={h.id}>
                <td>
                  <strong>{h.title}</strong>
                  <div className="muted" style={{ fontSize: 11 }}>{h.homework_type || 'Written work'}{h.file_name ? ` · ${h.file_name}` : ''}</div>
                </td>
                <td>{h.class_label} · {h.subject_name}</td>
                <td>{h.due_date}</td>
                <td>{h.max_marks || 0} marks · {h.difficulty || 'Medium'}</td>
                <td>{h.questions?.length || 0}</td>
                <td><span className={`badge ${h.status === 'Published' ? 'badge-green' : 'badge-gold'}`}>{h.status || 'Published'}</span></td>
                <td>
                  {h.status === 'Draft' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => publishDraft(h.id)}>
                      <CheckCircle2 size={12} /> Publish
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={7} className="muted">No homework created yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
