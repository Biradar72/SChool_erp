import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function DailyNews({ user }) {
  const isStaff = user.role === 'Admin' || user.role === 'Teacher'
  const [news, setNews] = useState([])
  const [cats, setCats] = useState([])
  const [results, setResults] = useState({})
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState({
    category_name: 'Space', language: 'English', difficulty_band: '6-7',
    headline: '', summary: '', why_it_matters: '', interesting_fact: '',
    vocab_word: '', vocab_meaning: '', comprehension_question: '',
    thinking_prompt: '', source_name: '', source_url: 'https://',
    pub_date: new Date().toISOString().slice(0, 10), opt1: '', opt2: '', opt3: '', correct_index: '0',
  })

  function load() {
    api(`/api/plus/news${isStaff ? '?all=1' : ''}`).then((d) => setNews(d.news || [])).catch(() => {})
    api('/api/plus/news/categories').then((d) => setCats(d.categories || [])).catch(() => {})
  }
  useEffect(load, [isStaff])

  async function check(newsId, optionId) {
    const r = await api(`/api/plus/news/${newsId}/check`, { method: 'POST', body: JSON.stringify({ option_id: optionId }) })
    setResults((prev) => ({ ...prev, [newsId]: { optionId, correct: r.correct } }))
  }

  async function submitNews(e) {
    e.preventDefault()
    const res = await api('/api/plus/news', {
      method: 'POST',
      body: JSON.stringify({ ...form, options: [form.opt1, form.opt2, form.opt3], correct_index: Number(form.correct_index) }),
    })
    setMsg(`Submitted with status: ${res.status}`)
    setForm((f) => ({ ...f, headline: '', summary: '', why_it_matters: '', interesting_fact: '', vocab_word: '', vocab_meaning: '', comprehension_question: '', thinking_prompt: '', opt1: '', opt2: '', opt3: '' }))
    load()
  }

  async function review(id, status) {
    await api(`/api/plus/news/${id}/review`, { method: 'PATCH', body: JSON.stringify({ status }) })
    load()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>📰 2-Minute Daily News (Standards 6–12)</h1>
          <div className="muted">Original 40–60 word summaries · Reputable sources · Admin-approved before publishing</div>
        </div>
      </div>
      {msg && <div className="alert alert-ok">{msg}</div>}

      {isStaff && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Submit Daily News Summary {user.role === 'Teacher' ? '(Goes to Admin Approval)' : '(Admin Auto-Approves)'}</h3>
          <form onSubmit={submitNews}>
            <div className="form-row">
              <select value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })}>
                {cats.map((c) => <option key={c.id}>{c.name}</option>)}
              </select>
              <select value={form.difficulty_band} onChange={(e) => setForm({ ...form, difficulty_band: e.target.value })}>
                <option value="6-7">Std 6–7 (Very simple)</option>
                <option value="8-9">Std 8–9 (With context)</option>
                <option value="10">Std 10 (Linked to GK)</option>
                <option value="11-12">Std 11–12 (Concise &amp; informative)</option>
              </select>
              <input placeholder="Source name" value={form.source_name} onChange={(e) => setForm({ ...form, source_name: e.target.value })} required />
              <input placeholder="Source URL (https://...)" value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} required />
              <input type="date" value={form.pub_date} onChange={(e) => setForm({ ...form, pub_date: e.target.value })} required />
            </div>
            <input placeholder="Headline" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} required style={{ marginBottom: 8 }} />
            <textarea rows="2" placeholder="Short summary (40–60 words, original wording)" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required style={{ marginBottom: 8 }} />
            <div className="form-row">
              <input placeholder="Why it matters" value={form.why_it_matters} onChange={(e) => setForm({ ...form, why_it_matters: e.target.value })} />
              <input placeholder="Interesting fact" value={form.interesting_fact} onChange={(e) => setForm({ ...form, interesting_fact: e.target.value })} />
              <input placeholder="Vocabulary word" value={form.vocab_word} onChange={(e) => setForm({ ...form, vocab_word: e.target.value })} />
              <input placeholder="Meaning" value={form.vocab_meaning} onChange={(e) => setForm({ ...form, vocab_meaning: e.target.value })} />
            </div>
            <div className="form-row">
              <input placeholder="Comprehension question" value={form.comprehension_question} onChange={(e) => setForm({ ...form, comprehension_question: e.target.value })} />
              <input placeholder="Option 1" value={form.opt1} onChange={(e) => setForm({ ...form, opt1: e.target.value })} />
              <input placeholder="Option 2" value={form.opt2} onChange={(e) => setForm({ ...form, opt2: e.target.value })} />
              <input placeholder="Option 3" value={form.opt3} onChange={(e) => setForm({ ...form, opt3: e.target.value })} />
              <select value={form.correct_index} onChange={(e) => setForm({ ...form, correct_index: e.target.value })}>
                <option value="0">Correct: 1</option><option value="1">Correct: 2</option><option value="2">Correct: 3</option>
              </select>
            </div>
            <button className="btn btn-primary btn-sm">Submit Story</button>
          </form>
        </div>
      )}

      {news.map((n) => (
        <div key={n.id} className="card" style={{ marginBottom: 14 }}>
          <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <h3 style={{ margin: 0 }}>{n.headline}</h3>
            <div className="row-gap">
              <span className="badge badge-blue">{n.category_name}</span>
              <span className="badge badge-blue">Std {n.difficulty_band}</span>
              {isStaff && (
                <span className={`badge ${n.status === 'Approved' ? 'badge-green' : n.status === 'Rejected' ? 'badge-red' : 'badge-yellow'}`}>{n.status}</span>
              )}
            </div>
          </div>
          <p>{n.summary}</p>
          <p style={{ margin: '6px 0' }}><strong>Why it matters:</strong> {n.why_it_matters}</p>
          <p style={{ margin: '6px 0' }}><strong>Interesting fact:</strong> {n.interesting_fact}</p>
          <p style={{ margin: '6px 0' }}><strong>Word of the story:</strong> <em>{n.vocab_word}</em> — {n.vocab_meaning}</p>

          {n.options?.length > 0 && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <p style={{ margin: '0 0 8px' }}><strong>Quick Check:</strong> {n.comprehension_question}</p>
              <div className="row-gap">
                {n.options.map((opt) => (
                  <button key={opt.id} className={`btn btn-sm ${results[n.id]?.optionId === opt.id ? 'btn-primary' : ''}`} onClick={() => check(n.id, opt.id)}>
                    {opt.option_text}
                  </button>
                ))}
              </div>
              {results[n.id] && <p style={{ fontWeight: 600, marginBottom: 0 }}>{results[n.id].correct ? '✅ Spot on!' : '🔁 Re-read the summary and try again!'}</p>}
            </div>
          )}

          {n.thinking_prompt && <p className="muted" style={{ marginTop: 8 }}>✍️ <strong>Thinking activity:</strong> {n.thinking_prompt}</p>}
          <div className="row-gap" style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <span className="muted">Source: <a href={n.source_url} target="_blank" rel="noreferrer">{n.source_name}</a> · {n.pub_date}</span>
            {user.role === 'Admin' && n.status !== 'Approved' && (
              <div className="row-gap">
                <button className="btn btn-primary btn-sm" onClick={() => review(n.id, 'Approved')}>Approve &amp; Publish</button>
                <button className="btn btn-danger btn-sm" onClick={() => review(n.id, 'Rejected')}>Reject</button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
