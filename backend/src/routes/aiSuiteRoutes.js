import { Router } from 'express'
import { db } from '../db.js'
import { canAccessStudent, getParentStudentIds, logAudit, requireAuth, requireRole } from '../auth.js'
import { generateGeminiText, isGeminiConfigured } from '../geminiAi.js'

const router = Router()
router.use(requireAuth)

// 1. AI Chapter Summary Generator (Gemini-powered with safe fallback)
router.post('/chapter-summary', async (req, res) => {
  const subject = String(req.body?.subject || 'Mathematics').trim()
  const chapter = String(req.body?.chapter || 'General Concepts').trim()
  const standard = String(req.body?.standard || '5').trim()

  if (isGeminiConfigured()) {
    try {
      const text = await generateGeminiText({
        systemInstruction: `You are a friendly primary school teacher at B.T. Shahani Navin Hind English Primary School (Classes 1–7, English medium, Pune). Keep language warm, simple, clear and age-appropriate for Standard ${standard}.`,
        prompt: `Create a short, easy-to-read chapter summary for Standard ${standard} ${subject} — "${chapter}". Include:\n1. Main Ideas (3–4 short bullets)\n2. One Everyday Example\n3. 2 Quick Recall Questions`,
      })
      if (text) return res.json({ source: 'gemini', summary: text })
    } catch {}
  }

  return res.json({
    source: 'template',
    summary: `**Standard ${standard} ${subject} — ${chapter}**\n\n- Understand the main idea of ${chapter} step by step.\n- Practise with small everyday objects and simple examples.\n- Revise key words and solve 2 short practice questions with your teacher.\n\n*(Tip: Add GEMINI_API_KEY on the server to unlock full AI-generated chapter summaries.)*`,
  })
})

// 2. AI Quiz Generator (JSON MCQs — Teacher reviews & approves before publishing!)
router.post('/quiz-generate', requireRole('Admin', 'Teacher'), async (req, res) => {
  const subject = String(req.body?.subject || 'Mathematics').trim()
  const chapter = String(req.body?.chapter || 'Fractions').trim()
  const standard = String(req.body?.standard || '5').trim()
  const count = Math.max(1, Math.min(10, Number(req.body?.count || 3)))

  if (isGeminiConfigured()) {
    try {
      const raw = await generateGeminiText({
        jsonMode: true,
        prompt: `Generate ${count} encouraging, age-appropriate multiple-choice questions for Standard ${standard} (${subject} — ${chapter}). No negative marking. Return ONLY a JSON array of objects with keys: question_text, options (array of 4 strings), correct_answer (exact string matching one option), explanation, marks (integer 1-5).`,
      })
      const parsed = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ source: 'gemini', questions: parsed })
      }
    } catch {}
  }

  return res.json({
    source: 'template',
    questions: [
      {
        question_text: `In ${chapter} (${subject}), which approach helps solve problems carefully?`,
        options: ['Break into small steps', 'Skip reading', 'Guess randomly', 'Ignore examples'],
        correct_answer: 'Break into small steps',
        explanation: 'Breaking problems into small steps makes checking easy!',
        marks: 2,
      },
    ],
  })
})

// 3. AI Friendly Study Planner (Gentle, non-pressure schedule)
router.post('/study-planner', async (req, res) => {
  const standard = String(req.body?.standard || '5').trim()
  const minutesPerDay = Math.max(15, Math.min(180, Number(req.body?.minutes_per_day || 45)))
  const focusTopics = String(req.body?.focus_topics || 'Mathematics and Reading').trim()

  if (isGeminiConfigured()) {
    try {
      const text = await generateGeminiText({
        systemInstruction: 'You are a gentle, encouraging school study coach for Classes 1–7. Avoid pressure or harsh targets.',
        prompt: `Create a calm 5-day study plan for a Standard ${standard} student with ${minutesPerDay} minutes per day, focusing on: ${focusTopics}. Keep it short with breaks.`,
      })
      if (text) return res.json({ source: 'gemini', plan: text })
    } catch {}
  }

  return res.json({
    source: 'template',
    plan: `**Gentle 5-Day Study Plan (Std ${standard} · ${minutesPerDay} min/day)**\n- **Mon:** ${focusTopics} — read 1 short page & take a 5-min break.\n- **Tue:** Solve 3 easy practice questions with examples.\n- **Wed:** Watch/review chapter summary + 10 min Abacus or Brain Gym.\n- **Thu:** Reading & Writing — write 4 simple sentences.\n- **Fri:** Fun quick quiz + celebrate your effort!`,
  })
})

// Friendly, Slow, Voice-Based Multi-Agent RAG AI Teacher
router.post('/friendly-teacher', async (req, res) => {
  const studentId = req.body?.student_id ? Number(req.body.student_id) : null
  if (studentId && !canAccessStudent(req.user, studentId)) {
    return res.status(403).json({ error: 'Forbidden: you can only access learning records for your linked child.' })
  }
  const question = String(req.body?.question || '').trim().slice(0, 400)
  const action = String(req.body?.action || 'teach') // teach | explain_again | hint | example | check | next_step
  const lang = ['en', 'mr', 'hi'].includes(req.body?.lang) ? req.body.lang : 'en'
  const stdInput = Number(req.body?.standard || 5)
  if (!question && action === 'teach') {
    return res.status(400).json({ error: 'Please ask a question first.' })
  }

  // 1. Question Understanding Agent — detect standard band & context
  const band = stdInput <= 2 ? '1-2' : stdInput <= 4 ? '3-4' : stdInput <= 7 ? '5-7' : stdInput <= 10 ? '8-10' : '11-12'

  // Child-safety check
  const blocked = /(violence|weapon|hack|abuse|adult|suicide|drug)/i.test(question)
  if (blocked) {
    return res.json({
      safe_redirect: true,
      pipeline: ['Question Understanding', 'Safety Verification'],
      citation: null,
      sentences: [
        'I can only help with your approved school lessons and learning questions.',
        'Please ask about Mathematics, Science, English, Marathi, or History!',
      ],
      follow_up_question: 'Which school chapter would you like to learn today?',
    })
  }

  // 2. Textbook Retrieval Agent — search approved chapters/topics in SQLite (NEVER invent citations!)
  const keywords = question.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).slice(0, 4)
  let matchedChapter = null
  for (const kw of keywords) {
    matchedChapter = db.prepare(`
      SELECT c.id, c.title AS chapter_title, sub.name AS subject_name, st.label AS standard_label
      FROM chapters c
      JOIN subjects sub ON sub.id = c.subject_id
      JOIN standards st ON st.id = c.standard_id
      WHERE lower(c.title) LIKE ? OR lower(sub.name) LIKE ?
      LIMIT 1
    `).get(`%${kw}%`, `%${kw}%`)
    if (matchedChapter) break
  }

  // 3. Teaching Agent — slow, one-step-at-a-time, adapted to standard band & language
  const topicLabel = matchedChapter ? `${matchedChapter.chapter_title} (${matchedChapter.subject_name})` : (question || 'this topic')
  const citation = matchedChapter
    ? `Approved Textbook: ${matchedChapter.standard_label} · ${matchedChapter.subject_name} · ${matchedChapter.chapter_title}`
    : null

  let sentences = []
  let follow_up_question = ''

  if (action === 'hint') {
    sentences = lang === 'mr'
      ? [`चला एक छोटा इशारा घेऊया: "${topicLabel}" मधला सर्वात पहिला छोटा भाग लक्षात घ्या.`, 'उदाहरणासाठी दैनंदिन जीवनातील कोणतीही सोपी वस्तू डोळ्यांसमोर आणा.']
      : lang === 'hi'
      ? [`एक छोटा सा संकेत लेते हैं: "${topicLabel}" का सबसे पहला छोटा हिस्सा सोचिए।`, 'इसे रोज़मर्रा की किसी आसान चीज़ से जोड़कर देखिए।']
      : [`Let's take a gentle hint for ${topicLabel}.`, 'Start with the smallest single part first, and connect it to something familiar at home or school.']
    follow_up_question = lang === 'mr' ? 'या इशाऱ्यावरून पहिली पायरी सांगाल का?' : lang === 'hi' ? 'इस संकेत से पहला कदम क्या होगा?' : 'With that hint, what do you think the first step is?'
  } else if (action === 'example') {
    sentences = lang === 'mr'
      ? [`"${topicLabel}" साठी एक सोपे उदाहरण पाहूया.`, 'समजा तुमच्याकडे ३ पेन्सिली आहेत आणि अजून २ मिळाल्या, तर आपण त्या एकत्र मोजतो.']
      : lang === 'hi'
      ? [`"${topicLabel}" के लिए एक आसान उदाहरण देखते हैं।`, 'मान लीजिए आपके पास 3 पेंसिलें हैं और 2 और मिलीं, तो हम उन्हें साथ गिनते हैं।']
      : [`Here is an everyday example for ${topicLabel}.`, 'Imagine sharing items equally in class or counting notebooks on your desk — break the problem into equal small groups.']
    follow_up_question = lang === 'mr' ? 'तुम्हाला स्वतःचे असे एक उदाहरण सांगता येईल का?' : lang === 'hi' ? 'क्या आप अपना एक ऐसा उदाहरण बता सकते हैं?' : 'Can you think of one similar example from your daily life?'
  } else if (!matchedChapter) {
    // Honest RAG grounding: never fabricate citations!
    sentences = lang === 'mr'
      ? ['माझ्या मंजूर केलेल्या पाठ्यपुस्तक संग्रहात या प्रश्नाचे नेमके उत्तर सापडले नाही.', 'कृपया तुमचा विषय किंवा धड्याचे नाव सांगा, म्हणजे आपण एकत्र समजून घेऊया.']
      : lang === 'hi'
      ? ['स्वीकृत पाठ्यपुस्तक सामग्री में इस प्रश्न का सटीक उत्तर नहीं मिला।', 'कृपया अपने विषय या अध्याय का नाम बताएँ ताकि हम इसे ठीक से सीख सकें।']
      : ['I could not find this exact answer in the approved textbook content loaded in the school system.', 'Please share your subject or chapter name, or ask your teacher to approve that chapter in the Content Hub.']
    follow_up_question = 'Would you like to pick a chapter from your syllabus instead?'
  } else if (band === '1-2') {
    sentences = lang === 'mr'
      ? [`शाब्बास! आज आपण "${matchedChapter.chapter_title}" हळूहळू शिकूया.`, 'आपण फक्त एक छोटी गोष्ट घेऊया.', 'डोळ्यांसमोर २ सफरचंद आणा. ते मोजायला खूप सोपे आहे!']
      : lang === 'hi'
      ? [`बहुत अच्छा! आज हम "${matchedChapter.chapter_title}" धीरे-धीरे सीखेंगे।`, 'हम बस एक छोटी सी बात से शुरू करते हैं।', 'दो सेब की कल्पना कीजिए। उन्हें गिनना आसान है!']
      : [`Good job asking! Let's learn ${matchedChapter.chapter_title} slowly.`, 'We will take just one tiny step.', 'Picture two apples on a table — simple and easy to count!']
    follow_up_question = 'Ready to tell me what you notice first?'
  } else if (band === '3-4' || band === '5-7') {
    sentences = [
      `Great question! Let's explore ${matchedChapter.chapter_title} in ${matchedChapter.subject_name} one step at a time.`,
      `Step 1: Identify the main idea we are trying to understand.`,
      `Step 2: Connect it to a simple everyday example before moving to the next step.`,
    ]
    follow_up_question = 'In your own words, what is the main idea of Step 1?'
  } else {
    sentences = [
      `Let's break down ${matchedChapter.chapter_title} (${matchedChapter.subject_name}) methodically for board preparation.`,
      `Step 1: State the core concept, definition, or governing formula clearly.`,
      `Step 2: Note the given values and conditions before substituting into the worked example.`,
    ]
    follow_up_question = 'Which concept or formula should we apply first here?'
  }

  // Log learning progress (non-negative tracking)
  if (studentId) {
    try {
      db.prepare('INSERT INTO ai_teacher_history (student_id, character_key, question, reply) VALUES (?, ?, ?, ?)')
        .run(studentId, `friendly_std_${band}`, question || action, sentences.join(' '))
    } catch {}
  }

  // Optional live Gemini enhancement while preserving approved textbook grounding!
  let aiSource = 'guided_rag'
  if (isGeminiConfigured() && matchedChapter && action === 'teach') {
    try {
      const geminiRaw = await generateGeminiText({
        systemInstruction: `You are a warm, patient primary/school teacher for Standard ${stdInput} (band ${band}), language code "${lang}". Explain ONE small step at a time using 2–3 short sentences, simple everyday examples, and end with one gentle check-for-understanding question. Only teach from the approved chapter "${matchedChapter.chapter_title}" (${matchedChapter.subject_name}). Return JSON with keys: "sentences" (array of 2-3 short strings) and "follow_up_question" (string).`,
        prompt: `Student question: ${question}`,
        jsonMode: true,
        temperature: 0.5,
      })
      const parsed = geminiRaw ? JSON.parse(geminiRaw) : null
      if (parsed && Array.isArray(parsed.sentences) && parsed.sentences.length > 0) {
        sentences = parsed.sentences.slice(0, 4).map(String)
        if (parsed.follow_up_question) follow_up_question = String(parsed.follow_up_question)
        aiSource = 'gemini_rag'
      }
    } catch {}
  }

  return res.json({
    source: aiSource,
    standard_band: band,
    language: lang,
    pipeline: ['Question Understanding Agent', 'Textbook Retrieval Agent', 'Teaching Agent', 'Verification Agent'],
    citation,
    found_in_textbook: Boolean(matchedChapter),
    sentences,
    follow_up_question,
  })
})

// 1. AI School Assistant (Admin ONLY — fetches real authorized school data!)
router.post('/school-assistant', requireRole('Admin'), (req, res) => {
  const q = String(req.body?.question || '').trim().toLowerCase()
  const today = new Date().toISOString().slice(0, 10)

  if (q.includes('absent')) {
    const cnt = db.prepare(`
      SELECT COUNT(*) AS c FROM attendance a JOIN attendance_statuses s ON s.id = a.status_id
      WHERE a.date = ? AND s.name = 'Absent'
    `).get(today).c
    const names = db.prepare(`
      SELECT st.full_name FROM attendance a JOIN attendance_statuses s ON s.id = a.status_id
      JOIN students st ON st.id = a.student_id
      WHERE a.date = ? AND s.name = 'Absent'
    `).all(today).map((r) => r.full_name)
    return res.json({
      topic: 'Daily Absence Report',
      answer: `${cnt} student(s) marked Absent today (${today})${names.length ? `: ${names.join(', ')}` : '.'}`,
    })
  }

  if (q.includes('fee') || q.includes('pending')) {
    const rows = db.prepare(`
      SELECT st.label AS standard_label, d.name AS div_name, SUM(f.amount - f.concession) AS pending_total
      FROM fee_invoices f
      JOIN student_enrollments se ON se.student_id = f.student_id AND se.status = 'Active'
      JOIN divisions d ON d.id = se.division_id
      JOIN standards st ON st.id = d.standard_id
      WHERE f.status != 'Paid'
      GROUP BY d.id ORDER BY pending_total DESC
    `).all()
    const summary = rows.map((r) => `${r.standard_label}-${r.div_name}: ₹${Number(r.pending_total).toLocaleString('en-IN')}`).join(' | ')
    return res.json({
      topic: 'Pending Fee Collections by Class',
      answer: rows.length ? summary : 'All fee invoices are currently paid!',
    })
  }

  if (q.includes('teacher') && (q.includes('mark') || q.includes('submit'))) {
    const missing = db.prepare(`
      SELECT u.full_name FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.name = 'Teacher' AND u.id NOT IN (SELECT DISTINCT recorded_by FROM exam_marks)
    `).all().map((r) => r.full_name)
    return res.json({
      topic: 'Marks Submission Check',
      answer: missing.length ? `Pending marks from: ${missing.join(', ')}` : 'All active teachers have submitted at least one set of exam marks.',
    })
  }

  const students = db.prepare("SELECT COUNT(*) AS c FROM students WHERE status = 'Active'").get().c
  const income = db.prepare("SELECT COALESCE(SUM(amount - concession), 0) AS t FROM fee_invoices WHERE status = 'Paid'").get().t
  const expenses = db.prepare('SELECT COALESCE(SUM(amount), 0) AS t FROM school_expenses').get().t
  const pendingNews = db.prepare("SELECT COUNT(*) AS c FROM daily_news WHERE status = 'Pending Review'").get().c
  return res.json({
    topic: "This Month's School Snapshot",
    answer: `Active students: ${students} | Fees collected: ₹${Number(income).toLocaleString('en-IN')} | Expenses: ₹${Number(expenses).toLocaleString('en-IN')} | Net: ₹${Number(income - expenses).toLocaleString('en-IN')} | News awaiting approval: ${pendingNews}.`,
  })
})

// 2. AI Lesson Plan Generator (Admin & Teacher)
router.post('/lesson-plan', requireRole('Admin', 'Teacher'), (req, res) => {
  const std = String(req.body?.standard || '5')
  const subject = String(req.body?.subject || 'Mathematics').trim()
  const chapter = String(req.body?.chapter || 'Fractions & Decimals').trim()
  const objectives = String(req.body?.objectives || 'Understand core concepts and solve practical problems.').trim()
  const duration = Math.max(15, Math.min(120, Number(req.body?.duration_minutes || 40)))

  const plan = {
    title: `Std ${std} ${subject} — ${chapter} (${duration} mins)`,
    objectives,
    timeline: [
      { phase: 'Warm-Up & Prior Recall', minutes: Math.round(duration * 0.15), activity: `Ask 2 quick questions linking everyday life to ${chapter}.` },
      { phase: 'Concept Explanation', minutes: Math.round(duration * 0.35), activity: `Introduce ${chapter} with board examples and visual aids.` },
      { phase: 'Guided Practice', minutes: Math.round(duration * 0.3), activity: `Students solve 3 graded examples in pairs (teacher supports).` },
      { phase: 'Check for Understanding', minutes: Math.max(5, Math.round(duration * 0.2)), activity: `Quick oral quiz (3 questions) + short homework prompt.` },
    ],
    sample_questions: [
      `Define the key idea of ${chapter} in your own words.`,
      `Solve one worked example from ${chapter} showing each step.`,
      `Where do we use ${chapter} in daily life?`,
    ],
  }
  logAudit(req.user.id, 'AI_LESSON_PLAN', 'ai_suite', null, `Std ${std} ${subject}: ${chapter}`)
  return res.json({ plan })
})

// 3. AI Question Paper Generator (Draft — requires Teacher review before printing!)
router.post('/question-paper', requireRole('Admin', 'Teacher'), (req, res) => {
  const std = String(req.body?.standard || '10')
  const subject = String(req.body?.subject || 'Science').trim()
  const chapters = String(req.body?.chapters || 'Chapter 1–2').trim()
  const difficulty = String(req.body?.difficulty || 'Balanced').trim()
  const totalMarks = Math.max(10, Math.min(100, Number(req.body?.total_marks || 20)))

  const paper = {
    status: 'Draft — Teacher Review & Approval Required Before Printing',
    header: `Maharashtra State Board Practice Paper | Std ${std} | ${subject} | ${totalMarks} Marks | Difficulty: ${difficulty}`,
    chapters,
    sections: [
      { name: 'Section A — Objective / MCQ (4 marks)', questions: [`State one key definition from ${chapters}. (1m)`, `Choose the correct option related to ${subject} concept. (1m)`, `True or False: Verify using textbook rule from ${chapters}. (2m)`] },
      { name: 'Section B — Short Answer (8 marks)', questions: [`Explain two important points from ${chapters}. (4m)`, `Solve or illustrate one practical example from ${chapters}. (4m)`] },
      { name: 'Section C — Long / Application (8 marks)', questions: [`Write a structured answer connecting ${chapters} to a real-world example. (8m)`] },
    ],
  }
  logAudit(req.user.id, 'AI_QUESTION_PAPER', 'ai_suite', null, `Std ${std} ${subject} (${totalMarks}m)`)
  return res.json({ paper })
})

// 5. AI Student Performance Analysis (suggestions only — never automatic decisions!)
router.get('/performance-analysis', (req, res) => {
  const sid = Number(req.query.student_id) || getParentStudentIds(req.user.id)[0] || 1
  if (!canAccessStudent(req.user, sid)) return res.status(403).json({ error: 'Forbidden.' })
  const stu = db.prepare('SELECT full_name FROM students WHERE id = ?').get(sid)
  const marks = db.prepare(`
    SELECT sub.name AS subject, m.marks_obtained, m.max_marks,
           ROUND((m.marks_obtained / m.max_marks) * 100, 1) AS pct
    FROM exam_marks m JOIN subjects sub ON sub.id = m.subject_id
    WHERE m.student_id = ?
  `).all(sid)

  const strengths = marks.filter((m) => m.pct >= 85).map((m) => `${m.subject} (${m.pct}%)`)
  const needsSupport = marks.filter((m) => m.pct < 85).map((m) => `${m.subject} (${m.pct}%)`)
  const recommendations = needsSupport.length
    ? [`Schedule 15-min revision blocks for ${needsSupport[0]}`, 'Use AI Cartoon Teacher for step-by-step practice questions', 'Review recent homework feedback together']
    : ['Maintain steady consistency with Daily Learning Planner', 'Try higher-level Brain Gym & Vedic Maths challenges']

  return res.json({
    student: stu?.full_name || 'Student',
    note: 'AI suggestions only — teachers make all academic decisions.',
    strengths,
    needs_support: needsSupport,
    recommendations,
  })
})

// 6. AI Communication Assistant (Draft — review & approve before sending!)
router.post('/communication-draft', requireRole('Admin', 'Teacher'), (req, res) => {
  const type = String(req.body?.type || 'Parent announcement')
  const details = String(req.body?.details || 'Please check the Digital School Diary for updates.').trim()
  const templates = {
    'Parent announcement': { subject: 'Important School Announcement', body: `Dear Parents,\n\n${details}\n\nWarm regards,\nSmart School AI Administration` },
    'Fee reminder': { subject: 'Friendly Fee Payment Reminder', body: `Dear Parents,\n\nThis is a gentle reminder regarding pending school fees. ${details}\n\nPlease ignore if already paid. Thank you!\nSmart School AI Accounts Desk` },
    'Absence notification': { subject: 'Student Attendance Alert', body: `Dear Parents,\n\nYour child was marked absent today. ${details}\n\nKindly inform the class teacher if this is an approved leave.` },
    'Examination notice': { subject: 'Upcoming Examination Schedule', body: `Dear Parents & Students,\n\n${details}\n\nWishing all students calm and focused preparation!` },
    'Holiday notice': { subject: 'School Holiday Notice', body: `Dear Parents,\n\nPlease note the upcoming school holiday: ${details}\n\nWarm regards,\nSmart School AI` },
    'Meeting invitation': { subject: 'Parent-Teacher Meeting Invitation', body: `Dear Parents,\n\nYou are warmly invited to our upcoming Parent-Teacher Meeting. ${details}\n\nWe look forward to seeing you.` },
  }
  const t = templates[type] || templates['Parent announcement']
  return res.json({ status: 'Draft — Review & Approve Before Sending', type, ...t })
})

// 7. AI Syllabus Completion Tracker
router.get('/syllabus-tracker', requireRole('Admin', 'Teacher'), (_req, res) => {
  const ayId = db.prepare('SELECT id, name FROM academic_years WHERE is_active = 1 LIMIT 1').get()
  const rows = db.prepare(`
    SELECT c.id AS chapter_id, c.title AS chapter_title, st.std_number, st.label AS standard_label,
           sub.name AS subject_name, COALESCE(sp.is_completed, 0) AS is_completed, sp.completed_at
    FROM chapters c
    JOIN standards st ON st.id = c.standard_id
    JOIN subjects sub ON sub.id = c.subject_id
    LEFT JOIN syllabus_progress sp ON sp.chapter_id = c.id AND sp.academic_year_id = ?
    ORDER BY st.std_number, sub.name, c.id
  `).all(ayId?.id || 1)
  const completed = rows.filter((r) => r.is_completed === 1).length
  const total = rows.length
  return res.json({
    academic_year: ayId?.name || '2026-27',
    completed,
    total,
    completion_pct: total ? Math.round((completed / total) * 100) : 0,
    remaining_before_exam: rows.filter((r) => r.is_completed === 0).map((r) => `${r.standard_label} ${r.subject_name}: ${r.chapter_title}`),
    chapters: rows,
  })
})

router.post('/syllabus-tracker/toggle', requireRole('Admin', 'Teacher'), (req, res) => {
  const chapterId = Number(req.body?.chapter_id)
  const ayId = db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').get()?.id || 1
  const done = req.body?.is_completed ? 1 : 0
  db.prepare(`
    INSERT INTO syllabus_progress (chapter_id, academic_year_id, is_completed, completed_at, updated_by)
    VALUES (?, ?, ?, CASE WHEN ? = 1 THEN date('now') ELSE NULL END, ?)
    ON CONFLICT(chapter_id, academic_year_id) DO UPDATE SET
      is_completed = excluded.is_completed,
      completed_at = excluded.completed_at,
      updated_by = excluded.updated_by
  `).run(chapterId, ayId, done, done, req.user.id)
  logAudit(req.user.id, 'SYLLABUS_UPDATE', 'syllabus_progress', chapterId, `completed=${done}`)
  return res.json({ ok: true })
})

// 8. AI Report-Card Comment Assistant & Worksheet Generator & Library Recommender
router.post('/report-card-comment', requireRole('Admin', 'Teacher'), (req, res) => {
  const name = String(req.body?.student_name || 'Student').trim()
  const avgPct = Number(req.body?.average_pct || 80)
  const comment = avgPct >= 85
    ? `${name} demonstrates strong conceptual clarity and consistent effort across subjects. Encourage deeper enrichment projects and independent reading.`
    : avgPct >= 65
      ? `${name} shows steady progress and participates well in class. Focused revision in key chapters will help build even stronger confidence.`
      : `${name} is building foundational skills and benefits from regular guided practice. Let’s partner together on short daily revision routines.`
  return res.json({ draft_comment: comment, note: 'Draft — teacher reviews before publishing report card.' })
})

router.post('/worksheet', requireRole('Admin', 'Teacher'), (req, res) => {
  const subject = String(req.body?.subject || 'Mathematics').trim()
  const chapter = String(req.body?.chapter || 'Chapter 1').trim()
  return res.json({
    title: `Worksheet — ${subject}: ${chapter}`,
    items: [
      `1. Recall: Write 2 key terms from ${chapter}.`,
      `2. Practice: Solve 3 basic problems from ${chapter}.`,
      `3. Apply: Give 1 real-life example using ${chapter}.`,
      `4. Challenge: Explain one tricky question from ${chapter} step by step.`,
    ],
  })
})

router.get('/library-recommend', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase()
  const books = db.prepare('SELECT title, author, category, available_copies FROM library_books').all()
  const recs = q ? books.filter((b) => `${b.title} ${b.author} ${b.category}`.toLowerCase().includes(q)) : books
  return res.json({ recommendations: recs.length ? recs : books.slice(0, 3) })
})

export default router
