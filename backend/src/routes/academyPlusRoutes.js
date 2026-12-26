import { Router } from 'express'
import { db } from '../db.js'
import { canAccessStudent, getParentStudentIds, logAudit, requireAuth, requireRole } from '../auth.js'

const router = Router()
router.use(requireAuth)

function resolveSid(user, reqId) {
  if (reqId) {
    const sid = Number(reqId)
    return Number.isInteger(sid) && canAccessStudent(user, sid) ? sid : null
  }
  return user.role === 'Parent' ? getParentStudentIds(user.id)[0] || null : null
}

// 4.2 Vedic Maths progress
router.get('/vedic/progress', (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  if (!sid) return res.json({ progress: [] })
  return res.json({ progress: db.prepare('SELECT method_key, attempted, correct, updated_at FROM vedic_progress WHERE student_id = ?').all(sid) })
})

router.post('/vedic/progress', (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked student required.' })
  const methodKey = String(req.body?.method_key || '').trim().slice(0, 60)
  const correct = req.body?.correct ? 1 : 0
  if (!methodKey) return res.status(400).json({ error: 'method_key required.' })
  db.prepare(`
    INSERT INTO vedic_progress (student_id, method_key, attempted, correct)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(student_id, method_key) DO UPDATE SET
      attempted = attempted + 1,
      correct = correct + excluded.correct,
      updated_at = datetime('now')
  `).run(sid, methodKey, correct)
  return res.json({ ok: true })
})

// 4.3 Brain Gym scores
router.get('/brain-gym/scores', (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  if (!sid) return res.json({ scores: [] })
  return res.json({ scores: db.prepare('SELECT * FROM brain_gym_scores WHERE student_id = ? ORDER BY created_at DESC LIMIT 20').all(sid) })
})

router.post('/brain-gym/scores', (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked student required.' })
  const activity = String(req.body?.activity_key || '').slice(0, 50)
  const stage = String(req.body?.stage_group || '1-5').slice(0, 20)
  const score = Math.max(0, Math.min(1000, Number(req.body?.score || 0)))
  db.prepare('INSERT INTO brain_gym_scores (student_id, activity_key, stage_group, score) VALUES (?, ?, ?, ?)').run(sid, activity, stage, score)
  return res.status(201).json({ ok: true })
})

// 4.4 GK categories
router.get('/gk/categories', (_req, res) => {
  return res.json({ categories: db.prepare('SELECT * FROM gk_categories ORDER BY name').all() })
})

// 4.5 2-Minute Daily News (Approved-only for Parents; Admin has final approval decision!)
router.get('/news/categories', (_req, res) => {
  return res.json({ categories: db.prepare('SELECT * FROM daily_news_categories ORDER BY name').all() })
})

router.get('/news', (req, res) => {
  const isStaff = req.user.role === 'Admin' || req.user.role === 'Teacher'
  const statusFilter = isStaff && req.query.all === '1' ? '' : "WHERE n.status = 'Approved'"
  const rows = db.prepare(`
    SELECT n.*, c.name AS category_name, l.name AS language_name, u.full_name AS author_name
    FROM daily_news n
    JOIN daily_news_categories c ON c.id = n.category_id
    JOIN languages l ON l.id = n.language_id
    JOIN users u ON u.id = n.created_by
    ${statusFilter}
    ORDER BY n.pub_date DESC, n.id DESC
    LIMIT 30
  `).all()
  const getOpts = db.prepare('SELECT id, option_text FROM daily_news_options WHERE news_id = ? ORDER BY id')
  return res.json({ news: rows.map((r) => ({ ...r, options: getOpts.all(r.id) })) })
})

router.post('/news', requireRole('Admin', 'Teacher'), (req, res) => {
  const b = req.body || {}
  const cat = db.prepare('SELECT id FROM daily_news_categories WHERE name = ?').get(String(b.category_name || 'India'))
  const lang = db.prepare('SELECT id FROM languages WHERE name = ? OR code = ?').get(String(b.language || 'English'), String(b.language || 'en'))
  if (!cat || !lang || !b.headline || !b.summary || !b.source_name || !b.source_url || !b.pub_date) {
    return res.status(400).json({ error: 'Headline, summary, category, language, source name/URL, and pub_date are required.' })
  }
  // Safe URL check (only http/https links allowed)
  if (!/^https?:\/\//i.test(String(b.source_url))) {
    return res.status(400).json({ error: 'Source URL must start with http:// or https://.' })
  }
  const status = req.user.role === 'Admin' ? 'Approved' : 'Pending Review'
  const approvedBy = req.user.role === 'Admin' ? req.user.id : null
  const band = ['6-7', '8-9', '10', '11-12'].includes(b.difficulty_band) ? b.difficulty_band : '8-9'

  const r = db.prepare(`
    INSERT INTO daily_news (category_id, language_id, difficulty_band, headline, summary, why_it_matters, interesting_fact, vocab_word, vocab_meaning, comprehension_question, thinking_prompt, source_name, source_url, pub_date, status, created_by, approved_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    cat.id, lang.id, band, String(b.headline).trim(), String(b.summary).trim(),
    String(b.why_it_matters || '').trim(), String(b.interesting_fact || '').trim(),
    String(b.vocab_word || '').trim(), String(b.vocab_meaning || '').trim(),
    String(b.comprehension_question || '').trim(), String(b.thinking_prompt || '').trim(),
    String(b.source_name).trim(), String(b.source_url).trim(), String(b.pub_date).trim(),
    status, req.user.id, approvedBy
  )

  if (Array.isArray(b.options)) {
    const ins = db.prepare('INSERT INTO daily_news_options (news_id, option_text, is_correct) VALUES (?, ?, ?)')
    b.options.forEach((opt, i) => {
      const txt = String(opt || '').trim()
      if (txt) ins.run(r.lastInsertRowid, txt, i === Number(b.correct_index || 0) ? 1 : 0)
    })
  }
  logAudit(req.user.id, 'DAILY_NEWS_SUBMIT', 'daily_news', r.lastInsertRowid, `${status}: ${b.headline}`)
  return res.status(201).json({ id: r.lastInsertRowid, status })
})

router.patch('/news/:id/review', requireRole('Admin'), (req, res) => {
  const decision = String(req.body?.status || '')
  if (!['Approved', 'Rejected'].includes(decision)) return res.status(400).json({ error: 'Invalid decision.' })
  db.prepare('UPDATE daily_news SET status = ?, approved_by = ? WHERE id = ?').run(decision, req.user.id, Number(req.params.id))
  logAudit(req.user.id, 'DAILY_NEWS_REVIEW', 'daily_news', Number(req.params.id), decision)
  return res.json({ ok: true })
})

router.post('/news/:id/check', (req, res) => {
  const optId = Number(req.body?.option_id)
  const newsId = Number(req.params.id)
  const opt = db.prepare(`
    SELECT o.is_correct FROM daily_news_options o
    JOIN daily_news n ON n.id = o.news_id
    WHERE o.id = ? AND o.news_id = ? AND n.status = 'Approved'
  `).get(optId, newsId)
  if (!opt) return res.status(404).json({ error: 'Option not found.' })
  return res.json({ correct: opt.is_correct === 1 })
})

// 4.7 AI Writing Assistant (explains corrections â€” never silently replaces student writing!)
const SPELLING_TIPS = {
  teh: ['the', 'Common letter swap: spell it "the".'],
  becuase: ['because', '"Because" has a-u-s-e at the end.'],
  definately: ['definitely', 'Remember "finite" inside "definitely".'],
  recieve: ['receive', 'Usually "i before e except after c".'],
  seperate: ['separate', 'It has "a rat" in the middle: sep-a-rate.'],
  untill: ['until', 'Only one "l" at the end of "until".'],
  enviroment: ['environment', 'Donâ€™t miss the "n": en-vi-ron-ment.'],
  goverment: ['government', 'It comes from "govern" + "ment".'],
  wich: ['which', 'Question word "which" starts with "wh".'],
  freind: ['friend', 'Think "a friend to the end".'],
  belive: ['believe', 'Spelling is b-e-l-i-e-v-e.'],
  accomodate: ['accommodate', 'Double c and double m: accommodate.'],
  tommorrow: ['tomorrow', 'One "m" and double "r": tomorrow.'],
  scool: ['school', 'Remember the silent "h": school.'],
}

const VOCAB_UPGRADES = {
  good: ['helpful', 'thoughtful', 'effective'],
  bad: ['harmful', 'unfair', 'challenging'],
  big: ['large', 'significant', 'major'],
  small: ['compact', 'minor', 'tiny'],
  nice: ['pleasant', 'kind', 'impressive'],
  very: ['extremely', 'especially', 'truly'],
}

router.post('/writing/assist', (req, res) => {
  const text = String(req.body?.content || '').trim().slice(0, 4000)
  if (!text) return res.status(400).json({ error: 'Please write something first.' })

  const words = text.split(/\s+/).filter(Boolean)
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  const spelling = []
  const grammar = []
  const vocabulary = []
  const sentenceTips = []

  // Spelling checks
  const seen = new Set()
  for (const raw of words) {
    const clean = raw.toLowerCase().replace(/[^a-z]/g, '')
    if (SPELLING_TIPS[clean] && !seen.has(clean)) {
      seen.add(clean)
      spelling.push({ word: raw, suggestion: SPELLING_TIPS[clean][0], explanation: SPELLING_TIPS[clean][1] })
    }
    if (VOCAB_UPGRADES[clean] && !seen.has(`v:${clean}`)) {
      seen.add(`v:${clean}`)
      vocabulary.push({
        word: clean,
        suggestions: VOCAB_UPGRADES[clean],
        explanation: `Using stronger words than "${clean}" makes your writing clearer and richer.`,
      })
    }
  }

  // Grammar & punctuation explanations
  if (/^[a-z]/.test(text)) {
    grammar.push({ issue: 'Starting capital letter', explanation: 'Begin your first sentence with a capital letter.' })
  }
  if (/\bi\b/.test(text)) {
    grammar.push({ issue: 'Pronoun "I"', explanation: 'Always capitalise the pronoun "I" when talking about yourself.' })
  }
  if (!/[.!?]$/.test(text)) {
    grammar.push({ issue: 'Ending punctuation', explanation: 'End your final sentence with a full stop (.), question mark (?) or exclamation mark (!).' })
  }
  if (sentences.length > 0 && sentences.some((s) => s.split(/\s+/).length > 26)) {
    sentenceTips.push('One of your sentences is quite long. Try splitting it into two shorter sentences for clarity.')
  }
  if (words.length < 20) {
    sentenceTips.push('Try adding one extra detail or example ("for exampleâ€¦") to strengthen your idea.')
  }

  // Build an improved example (kept separate so student sees original vs example!)
  let improved = text.replace(/\bi\b/g, 'I')
  for (const s of spelling) {
    const re = new RegExp(`\\b${s.word.replace(/[^a-zA-Z]/g, '')}\\b`, 'gi')
    improved = improved.replace(re, s.suggestion)
  }
  improved = improved.charAt(0).toUpperCase() + improved.slice(1)
  if (!/[.!?]$/.test(improved)) improved += '.'

  return res.json({
    word_count: words.length,
    sentence_count: sentences.length,
    spelling,
    grammar,
    vocabulary,
    sentence_tips: sentenceTips,
    improved_example: improved,
    encouragement:
      spelling.length === 0 && grammar.length === 0
        ? 'Great work! Your writing is clear and well-structured.'
        : 'Good effort! Read each explanation below and try improving your own draft.',
  })
})

router.patch('/writing/:id/feedback', requireRole('Admin', 'Teacher'), (req, res) => {
  const feedback = String(req.body?.teacher_feedback || '').trim().slice(0, 1000)
  if (!feedback) return res.status(400).json({ error: 'Feedback text is required.' })
  db.prepare('UPDATE writing_submissions SET teacher_feedback = ? WHERE id = ?').run(feedback, Number(req.params.id))
  logAudit(req.user.id, 'WRITING_FEEDBACK', 'writing_submissions', Number(req.params.id), feedback.slice(0, 80))
  return res.json({ ok: true })
})

// 4.8 AI Cartoon Teacher â€” RAG-grounded, approved-content-only (NO unrestricted chatbot!)
const CHARACTERS = {
  maths_buddy: { name: 'Maths Buddy', emoji: 'ðŸ§®', subject: 'Mathematics', intro: 'Letâ€™s break the problem into small, friendly steps!' },
  english_teacher: { name: 'English Teacher', emoji: 'ðŸ“˜', subject: 'English', intro: 'Letâ€™s read carefully and build strong sentences together!' },
  science_explorer: { name: 'Science Explorer', emoji: 'ðŸ”¬', subject: 'Science', intro: 'Letâ€™s discover how things work using our approved lessons!' },
  gk_master: { name: 'GK Master', emoji: 'ðŸŒ', subject: 'General Knowledge', intro: 'Letâ€™s explore India, Maharashtra, space and world facts!' },
  brain_gym_coach: { name: 'Brain Gym Coach', emoji: 'ðŸ§ ', subject: 'Reasoning', intro: 'Take a calm breath and spot the pattern step by step!' },
}

const UNSAFE_WORDS = /\b(violence|weapon|hack|password|gambl|drug|self-harm|kill|bomb)\b/i

router.get('/cartoon-teacher/characters', (_req, res) => {
  return res.json({ characters: Object.entries(CHARACTERS).map(([key, c]) => ({ key, ...c })) })
})

router.post('/cartoon-teacher/ask', (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  const charKey = String(req.body?.character_key || 'maths_buddy')
  const query = String(req.body?.question || '').trim().slice(0, 240)
  const char = CHARACTERS[charKey]
  if (!char) return res.status(400).json({ error: 'Unknown AI character.' })
  if (!query) return res.status(400).json({ error: 'Please ask a question about your school topic.' })

  // Safety filter: never act as an unrestricted chatbot
  if (UNSAFE_WORDS.test(query)) {
    return res.json({
      character: char.name,
      emoji: char.emoji,
      safe_redirect: true,
      sources: [],
      reply: `I can only help with safe school learning topics! Letâ€™s ask a question about ${char.subject}, homework hints, GK, or your approved lessons.`,
    })
  }

  const stdRow = sid
    ? db.prepare(`
        SELECT st.std_number, st.id AS std_id
        FROM student_enrollments se
        JOIN divisions d ON d.id = se.division_id
        JOIN standards st ON st.id = d.standard_id
        WHERE se.student_id = ? AND se.status = 'Active' LIMIT 1
      `).get(sid)
    : { std_number: 5, std_id: null }

  const stdNumber = stdRow?.std_number || 5
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3).slice(0, 5)

  // Retrieve ONLY approved educational material (RAG context)
  const approvedLessons = db.prepare(`
    SELECT title, item_type, COALESCE(body, title) AS snippet, COALESCE(source, 'School Curriculum') AS source
    FROM learning_items li
    JOIN standards st ON st.id = li.standard_id
    WHERE li.is_approved = 1 AND li.is_published = 1 AND st.std_number = ?
    ORDER BY li.id DESC LIMIT 12
  `).all(stdNumber)

  const approvedNews = db.prepare(`
    SELECT headline AS title, 'Daily News' AS item_type, summary AS snippet, source_name AS source
    FROM daily_news WHERE status = 'Approved' ORDER BY pub_date DESC LIMIT 10
  `).all()

  const chapters = db.prepare(`
    SELECT c.title, 'Syllabus' AS item_type,
           ('Chapter in Standard ' || st.std_number || ' ' || s.name || ': ' || c.title) AS snippet,
           'Maharashtra State Board' AS source
    FROM chapters c
    JOIN standards st ON st.id = c.standard_id
    JOIN subjects s ON s.id = c.subject_id
    WHERE st.std_number = ?
  `).all(stdNumber)

  const corpus = [...approvedLessons, ...approvedNews, ...chapters]
  const matches = corpus.filter((item) => {
    const hay = `${item.title} ${item.snippet}`.toLowerCase()
    return tokens.some((t) => hay.includes(t))
  }).slice(0, 3)

  if (sid) {
    db.prepare('INSERT INTO ai_teacher_history (student_id, character_key, topic_query, sources_used) VALUES (?, ?, ?, ?)')
      .run(sid, charKey, query, matches.length)
  }

  const ageTone = stdNumber <= 5
    ? 'Simple explanation for you:'
    : stdNumber <= 8
      ? 'Here is a clear explanation with context:'
      : 'Concise exam-focused explanation:'

  if (matches.length === 0) {
    return res.json({
      character: char.name,
      emoji: char.emoji,
      safe_redirect: false,
      standard: stdNumber,
      sources: [],
      reply: `${char.intro} I could not find an approved school lesson matching "${query}" for Standard ${stdNumber} yet. Try asking about: ${corpus.slice(0, 3).map((c) => `"${c.title}"`).join(', ') || 'Fractions, Chandrayaan-3, or Maharashtra'}. (Only approved curriculum material is used.)`,
    })
  }

  const top = matches[0]
  return res.json({
    character: char.name,
    emoji: char.emoji,
    safe_redirect: false,
    standard: stdNumber,
    sources: matches.map((m) => ({ title: m.title, type: m.item_type, source: m.source })),
    reply: `${char.intro} ${ageTone} Based on "${top.title}" (${top.source}): ${top.snippet}\n\nQuick question to check your understanding: In your own words, what is one key idea you learned from "${top.title}"?`,
  })
})

// 4.9 Daily Learning Scheduler (suggested & adjustable â€” NOT compulsory limits!)
function defaultPlanForStd(std) {
  if (std <= 5) {
    return [
      ['Maths practice', 10],
      ['Abacus', 10],
      ['Brain Gym', 5],
      ['GK', 5],
      ['Reading and writing', 10],
      ['Quiz', 5],
    ]
  }
  return [
    ['Syllabus revision', 15],
    ['Mental maths', 10],
    ['Daily news', 3],
    ['Current affairs quiz', 5],
    ['Writing', 10],
    ['Reasoning', 10],
  ]
}

router.get('/scheduler', (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  if (!sid) return res.json({ items: [], standard: 5 })
  const today = new Date().toISOString().slice(0, 10)
  const stdRow = db.prepare(`
    SELECT st.std_number FROM student_enrollments se
    JOIN divisions d ON d.id = se.division_id
    JOIN standards st ON st.id = d.standard_id
    WHERE se.student_id = ? AND se.status = 'Active' LIMIT 1
  `).get(sid)
  const std = stdRow?.std_number || 5

  let items = db.prepare('SELECT * FROM daily_plan_items WHERE student_id = ? AND plan_date = ? ORDER BY id').all(sid, today)
  if (items.length === 0) {
    const ins = db.prepare('INSERT OR IGNORE INTO daily_plan_items (student_id, plan_date, activity_name, suggested_minutes) VALUES (?, ?, ?, ?)')
    for (const [name, mins] of defaultPlanForStd(std)) ins.run(sid, today, name, mins)
    items = db.prepare('SELECT * FROM daily_plan_items WHERE student_id = ? AND plan_date = ? ORDER BY id').all(sid, today)
  }
  return res.json({ student_id: sid, standard: std, plan_date: today, items })
})

router.put('/scheduler/:id', (req, res) => {
  const id = Number(req.params.id)
  const item = db.prepare('SELECT * FROM daily_plan_items WHERE id = ?').get(id)
  if (!item) return res.status(404).json({ error: 'Plan item not found.' })
  if (!canAccessStudent(req.user, item.student_id)) return res.status(403).json({ error: 'Forbidden.' })
  const mins = req.body?.suggested_minutes !== undefined ? Math.max(1, Math.min(120, Number(req.body.suggested_minutes))) : item.suggested_minutes
  const done = req.body?.completed !== undefined ? (req.body.completed ? 1 : 0) : item.completed
  db.prepare('UPDATE daily_plan_items SET suggested_minutes = ?, completed = ? WHERE id = ?').run(mins, done, id)
  return res.json({ ok: true })
})


// 4.10 Quiz & Championship (Daily/Weekly/Monthly + personal rewards, NO public rankings!)
router.get('/championship', (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  return res.json({
    daily: ['5 GK questions', '5 maths questions', '1 reasoning puzzle', '1 vocabulary question'],
    weekly: ['GK challenge', 'Abacus challenge', 'Mental maths challenge', 'Science quiz', 'Language challenge'],
    monthly: ['Maths assessment', 'GK assessment', 'Brain Gym assessment', 'Writing assessment'],
    achievements: sid ? db.prepare('SELECT * FROM student_achievements WHERE student_id = ? ORDER BY earned_at DESC').all(sid) : [],
    attempts: sid ? db.prepare('SELECT * FROM quiz_attempts WHERE student_id = ? ORDER BY created_at DESC LIMIT 15').all(sid) : [],
  })
})

router.post('/championship/attempt', (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked student required.' })
  const cadence = ['Daily', 'Weekly', 'Monthly'].includes(req.body?.cadence) ? req.body.cadence : 'Daily'
  const name = String(req.body?.activity_name || '').trim().slice(0, 80)
  const score = Math.max(0, Number(req.body?.score || 0))
  const maxScore = Math.max(1, Number(req.body?.max_score || 5))
  if (!name) return res.status(400).json({ error: 'activity_name required.' })

  db.prepare('INSERT INTO quiz_attempts (student_id, cadence, activity_name, score, max_score) VALUES (?, ?, ?, ?, ?)')
    .run(sid, cadence, name, Math.min(score, maxScore), maxScore)

  // Award personal improvement / milestone badge automatically
  if (score / maxScore >= 0.8) {
    db.prepare('INSERT OR IGNORE INTO student_achievements (student_id, reward_type, title, description) VALUES (?, ?, ?, ?)')
      .run(sid, 'Personal Improvement Award', `${cadence} Star: ${name}`, `Achieved ${score}/${maxScore} in ${name}!`)
  }
  return res.status(201).json({ ok: true })
})

// 5. Central Content Approval Dashboard (Admin has final publish gate + revision history!)
const CONTENT_TYPES = [
  'Daily news', 'GK questions', 'Brain Gym puzzles', 'Abacus exercises',
  'Vedic Maths lessons', 'Writing prompts', 'AI learning material',
  'Educational stories', 'Translations',
]
const VALID_STATUSES = ['Draft', 'Awaiting approval', 'Approved', 'Published', 'Rejected', 'Archived']

router.get('/content-hub', requireRole('Admin', 'Teacher'), (_req, res) => {
  const items = db.prepare(`
    SELECT c.*, cu.full_name AS creator_name, ru.full_name AS reviewer_name
    FROM content_items c
    JOIN users cu ON cu.id = c.created_by
    LEFT JOIN users ru ON ru.id = c.reviewed_by
    ORDER BY c.id DESC
  `).all()
  const getRevs = db.prepare(`
    SELECT r.*, u.full_name AS actor_name
    FROM content_revisions r JOIN users u ON u.id = r.changed_by
    WHERE r.content_item_id = ? ORDER BY r.version_no DESC
  `)
  return res.json({
    content_types: CONTENT_TYPES,
    statuses: VALID_STATUSES,
    items: items.map((it) => ({ ...it, revisions: getRevs.all(it.id) })),
  })
})

router.post('/content-hub', requireRole('Admin', 'Teacher'), (req, res) => {
  const b = req.body || {}
  if (!CONTENT_TYPES.includes(b.content_type) || !b.title || !b.summary) {
    return res.status(400).json({ error: 'Valid content_type, title, and summary required.' })
  }
  const initialStatus = b.submit_now ? 'Awaiting approval' : 'Draft'
  const r = db.prepare(`
    INSERT INTO content_items (content_type, title, summary, source, original_language, translation_status, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.content_type, String(b.title).trim(), String(b.summary).trim(),
    String(b.source || 'School Curriculum').trim(), String(b.original_language || 'English').trim(),
    ['Not Started', 'In Progress', 'Completed'].includes(b.translation_status) ? b.translation_status : 'Not Started',
    initialStatus, req.user.id
  )
  db.prepare('INSERT INTO content_revisions (content_item_id, version_no, status_change, note, changed_by) VALUES (?, 1, ?, ?, ?)')
    .run(r.lastInsertRowid, initialStatus, 'Initial submission', req.user.id)
  logAudit(req.user.id, 'CONTENT_CREATE', 'content_items', r.lastInsertRowid, `${b.content_type}: ${b.title}`)
  return res.status(201).json({ id: r.lastInsertRowid, status: initialStatus })
})

router.patch('/content-hub/:id/status', requireRole('Admin', 'Teacher'), (req, res) => {
  const id = Number(req.params.id)
  const target = String(req.body?.status || '')
  const note = String(req.body?.note || '').slice(0, 300)
  const item = db.prepare('SELECT * FROM content_items WHERE id = ?').get(id)
  if (!item) return res.status(404).json({ error: 'Content item not found.' })
  if (!VALID_STATUSES.includes(target)) return res.status(400).json({ error: 'Invalid status.' })

  // Hard security gate: Teachers can only move Draft -> Awaiting approval
  if (req.user.role === 'Teacher' && !['Draft', 'Awaiting approval'].includes(target)) {
    return res.status(403).json({ error: 'Only Admin can approve, publish, reject, or archive content.' })
  }
  // Hard workflow rule: NOTHING can be Published unless Approved first!
  if (target === 'Published' && item.status !== 'Approved') {
    return res.status(400).json({ error: 'Content must be Approved before it can be Published.' })
  }

  const approvedAt = target === 'Approved' ? new Date().toISOString().slice(0, 10) : item.approved_at
  const publishedAt = target === 'Published' ? new Date().toISOString().slice(0, 10) : item.published_at
  const reviewerId = ['Approved', 'Rejected', 'Published', 'Archived'].includes(target) ? req.user.id : item.reviewed_by

  db.prepare('UPDATE content_items SET status = ?, reviewed_by = ?, approved_at = ?, published_at = ? WHERE id = ?')
    .run(target, reviewerId, approvedAt, publishedAt, id)

  const ver = (db.prepare('SELECT MAX(version_no) AS m FROM content_revisions WHERE content_item_id = ?').get(id)?.m || 0) + 1
  db.prepare('INSERT INTO content_revisions (content_item_id, version_no, status_change, note, changed_by) VALUES (?, ?, ?, ?, ?)')
    .run(id, ver, `${item.status} â†’ ${target}`, note || `Changed to ${target}`, req.user.id)

  logAudit(req.user.id, 'CONTENT_STATUS', 'content_items', id, `${item.status} -> ${target}`)
  return res.json({ ok: true, status: target })
})

// Section 10: Child Protection â€” Parental Consent, Data Access & Deletion Request
router.get('/privacy/consent', requireRole('Parent'), (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked child required.' })
  const row = db.prepare('SELECT consent_ai_learning, consent_voice_transient, updated_at FROM parental_consents WHERE parent_user_id = ? AND student_id = ?').get(req.user.id, sid)
  return res.json({
    consent: row || { consent_ai_learning: 1, consent_voice_transient: 0, updated_at: null },
    guarantees: [
      'No targeted advertising to children.',
      'No public student profiles or public rankings.',
      'No unrestricted public chat.',
      'No voice recordings are stored on the server.',
      'Only parent-linked accounts and assigned teachers can view child data.',
    ],
  })
})

router.put('/privacy/consent', requireRole('Parent'), (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked child required.' })
  const ai = req.body?.consent_ai_learning ? 1 : 0
  const voice = req.body?.consent_voice_transient ? 1 : 0
  db.prepare(`
    INSERT INTO parental_consents (parent_user_id, student_id, consent_ai_learning, consent_voice_transient)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(parent_user_id, student_id) DO UPDATE SET
      consent_ai_learning = excluded.consent_ai_learning,
      consent_voice_transient = excluded.consent_voice_transient,
      updated_at = datetime('now')
  `).run(req.user.id, sid, ai, voice)
  logAudit(req.user.id, 'PARENTAL_CONSENT_UPDATE', 'parental_consents', sid, `ai=${ai}, voice=${voice}`)
  return res.json({ ok: true })
})

router.get('/privacy/my-data', requireRole('Parent'), (req, res) => {
  const sid = resolveSid(req.user, req.query.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked child required.' })
  return res.json({
    student: db.prepare('SELECT id, reg_no, full_name, dob, admission_date, status FROM students WHERE id = ?').get(sid),
    progress: db.prepare('SELECT maths_stars, gk_correct, updated_at FROM learning_progress WHERE student_id = ?').get(sid),
    abacus_attempts: db.prepare('SELECT COUNT(*) AS count FROM abacus_attempts WHERE student_id = ?').get(sid).count,
    writing_submissions: db.prepare('SELECT COUNT(*) AS count FROM writing_submissions WHERE student_id = ?').get(sid).count,
    ai_history_count: db.prepare('SELECT COUNT(*) AS count FROM ai_teacher_history WHERE student_id = ?').get(sid).count,
  })
})

router.post('/privacy/deletion-request', requireRole('Parent'), (req, res) => {
  const sid = resolveSid(req.user, req.body?.student_id)
  if (!sid) return res.status(403).json({ error: 'Valid linked child required.' })
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  logAudit(req.user.id, 'DATA_DELETION_REQUEST', 'students', sid, reason || 'Parent requested review/deletion')
  return res.status(201).json({ ok: true, message: 'Deletion/review request logged for the School Administrator.' })
})

export default router
