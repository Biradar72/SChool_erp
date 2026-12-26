import { db } from './db.js'

export function initAcademyPlus() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vedic_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      method_key TEXT NOT NULL,
      attempted INTEGER NOT NULL DEFAULT 0,
      correct INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, method_key)
    );

    CREATE TABLE IF NOT EXISTS brain_gym_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      activity_key TEXT NOT NULL,
      stage_group TEXT NOT NULL,
      score INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gk_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_news_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES daily_news_categories(id),
      language_id INTEGER NOT NULL REFERENCES languages(id),
      difficulty_band TEXT NOT NULL CHECK(difficulty_band IN ('6-7', '8-9', '10', '11-12')),
      headline TEXT NOT NULL,
      summary TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      interesting_fact TEXT NOT NULL,
      vocab_word TEXT NOT NULL,
      vocab_meaning TEXT NOT NULL,
      comprehension_question TEXT NOT NULL,
      thinking_prompt TEXT DEFAULT '',
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      pub_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending Review', 'Approved', 'Rejected')) DEFAULT 'Pending Review',
      created_by INTEGER NOT NULL REFERENCES users(id),
      approved_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_news_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      news_id INTEGER NOT NULL REFERENCES daily_news(id) ON DELETE CASCADE,
      option_text TEXT NOT NULL,
      is_correct INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ai_teacher_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      character_key TEXT NOT NULL,
      topic_query TEXT NOT NULL,
      sources_used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_plan_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      plan_date TEXT NOT NULL,
      activity_name TEXT NOT NULL,
      suggested_minutes INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      UNIQUE(student_id, plan_date, activity_name)
    );

    -- 4.10 Quiz & Championship Rewards (personal progress — NO public rankings!)
    CREATE TABLE IF NOT EXISTS student_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      reward_type TEXT NOT NULL CHECK(reward_type IN ('Achievement Badge', 'Completion Certificate', 'Personal Improvement Award', 'Learning Milestone')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      earned_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, title)
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      cadence TEXT NOT NULL CHECK(cadence IN ('Daily', 'Weekly', 'Monthly')),
      activity_name TEXT NOT NULL,
      score INTEGER NOT NULL,
      max_score INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- 5. Central Content Approval Dashboard (full workflow + revision history)
    CREATE TABLE IF NOT EXISTS content_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_type TEXT NOT NULL CHECK(content_type IN (
        'Daily news', 'GK questions', 'Brain Gym puzzles', 'Abacus exercises',
        'Vedic Maths lessons', 'Writing prompts', 'AI learning material',
        'Educational stories', 'Translations'
      )),
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'School Curriculum',
      original_language TEXT NOT NULL DEFAULT 'English',
      translation_status TEXT NOT NULL CHECK(translation_status IN ('Not Started', 'In Progress', 'Completed')) DEFAULT 'Not Started',
      status TEXT NOT NULL CHECK(status IN ('Draft', 'Awaiting approval', 'Approved', 'Published', 'Rejected', 'Archived')) DEFAULT 'Draft',
      created_by INTEGER NOT NULL REFERENCES users(id),
      reviewed_by INTEGER REFERENCES users(id),
      approved_at TEXT,
      published_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS content_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_item_id INTEGER NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
      version_no INTEGER NOT NULL,
      status_change TEXT NOT NULL,
      note TEXT DEFAULT '',
      changed_by INTEGER NOT NULL REFERENCES users(id),
      changed_at TEXT DEFAULT (datetime('now'))
    );

    -- Section 10: Child Protection — Verifiable Parental Consent & Privacy Requests
    CREATE TABLE IF NOT EXISTS parental_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      consent_ai_learning INTEGER NOT NULL DEFAULT 1,
      consent_voice_transient INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(parent_user_id, student_id)
    );
  `)

  // Seed initial positive achievement milestone
  const firstStu = db.prepare('SELECT id FROM students ORDER BY id LIMIT 1').get()
  if (firstStu && db.prepare('SELECT COUNT(*) AS c FROM student_achievements').get().c === 0) {
    db.prepare('INSERT OR IGNORE INTO student_achievements (student_id, reward_type, title, description) VALUES (?, ?, ?, ?)')
      .run(firstStu.id, 'Learning Milestone', 'First Abacus Session', 'Completed first guided Abacus Academy practice with 90% accuracy!')
    db.prepare('INSERT OR IGNORE INTO student_achievements (student_id, reward_type, title, description) VALUES (?, ?, ?, ?)')
      .run(firstStu.id, 'Achievement Badge', 'Curious Explorer', 'Explored Daily News and GK questions in Smart Learning Academy.')
  }

  // Seed sample Central Content Approval items
  if (db.prepare('SELECT COUNT(*) AS c FROM content_items').get().c === 0) {
    const adminId = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' LIMIT 1").get()?.id
    const teacherId = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Teacher' LIMIT 1").get()?.id || adminId
    if (adminId) {
      const ins = db.prepare(`
        INSERT INTO content_items (content_type, title, summary, source, original_language, translation_status, status, created_by, reviewed_by, approved_at, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      const c1 = ins.run('Vedic Maths lessons', 'Nikhilam Subtraction Guide', 'Step-by-step subtraction from 100 and 1000.', 'School Maths Dept', 'English', 'Completed', 'Published', teacherId, adminId, '2026-12-20', '2026-12-20').lastInsertRowid
      ins.run('Educational stories', 'The Little Banyan Tree', 'A short Marathi moral story about patience and kindness.', 'School Library', 'Marathi', 'In Progress', 'Awaiting approval', teacherId, null, null, null)
      ins.run('Brain Gym puzzles', 'Pattern Detective Pack (Std 4)', '10 visual shape and number sequence puzzles.', 'Brain Gym Team', 'English', 'Not Started', 'Draft', teacherId, null, null, null)
      db.prepare('INSERT INTO content_revisions (content_item_id, version_no, status_change, note, changed_by) VALUES (?, 1, ?, ?, ?)').run(c1, 'Published', 'Reviewed and approved by Principal.', adminId)
    }
  }

  // Seed 14 GK categories
  if (db.prepare('SELECT COUNT(*) AS c FROM gk_categories').get().c === 0) {
    const ins = db.prepare('INSERT INTO gk_categories (name) VALUES (?)')
    for (const c of [
      'India', 'Maharashtra', 'World', 'Geography', 'History', 'Science', 'Space',
      'Technology', 'Sports', 'Environment', 'Indian Constitution',
      'Important personalities', 'Inventions and discoveries', 'Computers and AI',
    ]) ins.run(c)
  }

  // Seed 10 Daily News categories
  if (db.prepare('SELECT COUNT(*) AS c FROM daily_news_categories').get().c === 0) {
    const ins = db.prepare('INSERT INTO daily_news_categories (name) VALUES (?)')
    for (const c of [
      'India', 'Maharashtra', 'World', 'Science and technology', 'Space',
      'Sports', 'Environment', 'Education', 'Economy', 'Government initiatives',
    ]) ins.run(c)
  }

  // Seed sample approved 2-Minute Daily News items (original concise summaries, reputable source links)
  if (db.prepare('SELECT COUNT(*) AS c FROM daily_news').get().c === 0) {
    const adminId = db.prepare("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Admin' LIMIT 1").get()?.id
    if (!adminId) return
    const langEn = db.prepare("SELECT id FROM languages WHERE code = 'en'").get().id
    const catSpace = db.prepare("SELECT id FROM daily_news_categories WHERE name = 'Space'").get().id
    const catEnv = db.prepare("SELECT id FROM daily_news_categories WHERE name = 'Environment'").get().id
    const catMah = db.prepare("SELECT id FROM daily_news_categories WHERE name = 'Maharashtra'").get().id

    const addNews = db.prepare(`
      INSERT INTO daily_news
        (category_id, language_id, difficulty_band, headline, summary, why_it_matters, interesting_fact, vocab_word, vocab_meaning, comprehension_question, thinking_prompt, source_name, source_url, pub_date, status, created_by, approved_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?)
    `)
    const addOpt = db.prepare('INSERT INTO daily_news_options (news_id, option_text, is_correct) VALUES (?, ?, ?)')

    const n1 = addNews.run(
      catSpace, langEn, '6-7',
      'India Plans More Deep-Space Exploration After Chandrayaan-3',
      'India’s space agency ISRO continues building missions to study the Moon and Sun after Chandrayaan-3 landed near the lunar south pole. Engineers test rockets, satellites and sensors carefully so future missions collect reliable data for scientists and students across the country.',
      'Space science improves weather forecasts, communication and helps young learners explore engineering careers.',
      'The lunar south pole stays in shadow for very long periods and may hold frozen water.',
      'Mission', 'An organised journey or task with a clear scientific goal.',
      'Which Indian agency leads lunar exploration missions?',
      'Write 2 sentences about what you would ask a space scientist.',
      'ISRO Official', 'https://www.isro.gov.in/', '2026-12-20', adminId, adminId
    ).lastInsertRowid
    addOpt.run(n1, 'ISRO', 1)
    addOpt.run(n1, 'RBI', 0)
    addOpt.run(n1, 'IMD', 0)

    const n2 = addNews.run(
      catEnv, langEn, '8-9',
      'Schools Across India Expand Clean Energy & Recycling Clubs',
      'Many schools are using solar rooftops, rain-water harvesting and waste sorting bins to cut electricity bills and teach sustainability. Students measure monthly energy savings in maths and science classes, turning everyday habits into practical climate action.',
      'Small campus habits lower carbon emissions and prepare students to solve real environmental challenges.',
      'Recycling one aluminium can saves enough energy to run a TV for roughly three hours.',
      'Sustainability', 'Using resources wisely today so future generations still have them.',
      'How do students connect eco-clubs to classroom learning?',
      'List three simple steps your class can take to save electricity.',
      'Ministry of Education India', 'https://www.education.gov.in/', '2026-12-22', adminId, adminId
    ).lastInsertRowid
    addOpt.run(n2, 'By measuring monthly energy savings', 1)
    addOpt.run(n2, 'By cancelling science classes', 0)
    addOpt.run(n2, 'By using more plastic', 0)

    const n3 = addNews.run(
      catMah, langEn, '10',
      'Digital Classrooms Grow Across Maharashtra Schools',
      'District schools in Maharashtra are pairing board textbooks with multilingual digital lessons, audio stories and interactive quizzes in Marathi, Hindi and English. Teachers report stronger student participation when concepts are explained in familiar home languages alongside exam preparation.',
      'Mother-tongue support builds conceptual clarity before students move into higher secondary streams.',
      'Maharashtra has one of India’s largest networks of State Board schools across urban and rural talukas.',
      'Multilingual', 'Able to use or support several languages clearly.',
      'Why are digital lessons paired with home languages?',
      'Explain how digital tools can make revision easier before board exams.',
      'Maharashtra SCERT', 'https://www.maa.ac.in/', '2026-12-23', adminId, adminId
    ).lastInsertRowid
    addOpt.run(n3, 'To improve conceptual clarity and participation', 1)
    addOpt.run(n3, 'To replace all textbooks permanently', 0)
    addOpt.run(n3, 'To reduce classroom discussion', 0)
  }
}
