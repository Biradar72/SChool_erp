import { db } from './db.js'
import { hashPassword } from './auth.js'

export function initBuildPlan() {
  db.exec(`
    -- Multi-school ready from day 1 ("Start with one school, design for many")
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      board TEXT NOT NULL DEFAULT 'Maharashtra State Board',
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Child profile PIN (young children enter on parent's phone with simple PIN)
    CREATE TABLE IF NOT EXISTS student_pins (
      student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
      pin_hash TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- Syllabus-linked Daily Lessons (first release: Standard 3 & Standard 7)
    CREATE TABLE IF NOT EXISTS daily_lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id),
      standard_number INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      subject TEXT NOT NULL,
      chapter_title TEXT NOT NULL,
      title TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 5,
      story_en TEXT NOT NULL,
      story_mr TEXT NOT NULL,
      story_hi TEXT NOT NULL,
      vedic_tip TEXT DEFAULT '',
      writing_prompt TEXT DEFAULT '',
      is_approved INTEGER NOT NULL DEFAULT 1,
      published_at TEXT DEFAULT (date('now')),
      UNIQUE(school_id, standard_number, day_number)
    );

    CREATE TABLE IF NOT EXISTS daily_lesson_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      visual_hint TEXT DEFAULT '',
      hint_text TEXT NOT NULL,
      option_a TEXT NOT NULL,
      option_b TEXT NOT NULL,
      option_c TEXT NOT NULL,
      correct_choice TEXT NOT NULL CHECK(correct_choice IN ('A', 'B', 'C')),
      explanation TEXT NOT NULL
    );

    -- Smart Revision Queue (1, 3, and 7 days spaced repetition!)
    CREATE TABLE IF NOT EXISTS revision_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES daily_lesson_questions(id) ON DELETE CASCADE,
      stage_days INTEGER NOT NULL DEFAULT 1,
      next_due_date TEXT NOT NULL,
      distinct_correct_days INTEGER NOT NULL DEFAULT 0,
      last_correct_date TEXT,
      status TEXT NOT NULL CHECK(status IN ('due', 'strong')) DEFAULT 'due',
      UNIQUE(student_id, question_id)
    );

    -- Lesson completion logs ("How we know it works": daily completion & next-day return)
    CREATE TABLE IF NOT EXISTS daily_lesson_completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
      score INTEGER NOT NULL,
      max_score INTEGER NOT NULL,
      completed_date TEXT DEFAULT (date('now')),
      UNIQUE(student_id, lesson_id, completed_date)
    );

    -- "Report a mistake" button for content quality
    CREATE TABLE IF NOT EXISTS content_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES daily_lessons(id) ON DELETE CASCADE,
      reported_by INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Open', 'Fixed', 'Dismissed')) DEFAULT 'Open',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `)

  // Safe multi-school column addition on core tables (if not present yet)
  for (const tbl of ['users', 'students']) {
    const cols = db.prepare(`PRAGMA table_info(${tbl})`).all().map((c) => c.name)
    if (!cols.includes('school_id')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN school_id INTEGER NOT NULL DEFAULT 1;`)
    }
  }

  // Seed default school
  db.prepare("INSERT OR IGNORE INTO schools (id, code, name, board) VALUES (1, 'SSA-MAIN', 'Smart School AI — Main Campus', 'Maharashtra State Board')").run()

  // Seed default demo PIN "1234" (hashed with scrypt) for existing students
  const stuIds = db.prepare('SELECT id FROM students').all()
  for (const s of stuIds) {
    if (!db.prepare('SELECT 1 FROM student_pins WHERE student_id = ?').get(s.id)) {
      db.prepare('INSERT INTO student_pins (student_id, pin_hash) VALUES (?, ?)').run(s.id, hashPassword('1234'))
    }
  }

  // Seed 5 Standard 3 Maths lessons + 5 Standard 7 Maths lessons (original, Maharashtra Board order)
  if (db.prepare('SELECT COUNT(*) AS c FROM daily_lessons').get().c === 0) {
    const addL = db.prepare(`
      INSERT INTO daily_lessons (school_id, standard_number, day_number, subject, chapter_title, title, duration_minutes, story_en, story_mr, story_hi, vedic_tip, writing_prompt)
      VALUES (1, ?, ?, 'Mathematics', ?, ?, 5, ?, ?, ?, ?, ?)
    `)
    const addQ = db.prepare(`
      INSERT INTO daily_lesson_questions (lesson_id, prompt, visual_hint, hint_text, option_a, option_b, option_c, correct_choice, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    // Standard 3 — 5 daily Maths lessons
    const s3Lessons = [
      [1, 'Addition & Subtraction', 'Adding with Mangoes',
        'Riya picked 4 mangoes and Aarav picked 3 mangoes. Put them in one basket and count together!',
        'रियाने ४ आंबे आणि आरवने ३ आंबे तोडले. ते एकाच टोपलीत ठेवून एकत्र मोजा!',
        'रिया ने 4 आम और आरव ने 3 आम तोड़े। उन्हें एक टोकरी में रखकर साथ गिनो!',
        'Count forward from the bigger number: 4 → 5, 6, 7.',
        'Draw or write a 1-line addition story with mangoes.',
        [
          ['4 + 3 = ?', '🥭🥭🥭🥭 + 🥭🥭🥭', 'Start at 4 and count 3 more.', '6', '7', '8', 'B', 'Counting 3 steps forward from 4 gives 7.'],
          ['5 + 2 = ?', '⭐⭐⭐⭐⭐ + ⭐⭐', '5 and 2 more make?', '7', '6', '9', 'A', '5 + 2 equals 7.'],
        ]],
      [2, 'Addition & Subtraction', 'Taking Away Apples',
        'A basket has 8 apples. If we share 3 apples with friends, count how many stay inside.',
        'एका टोपलीत ८ सफरचंद आहेत. ३ सफरचंद मित्रांना दिल्यावर किती उरतात?',
        'एक टोकरी में 8 सेब हैं। 3 सेब दोस्तों को देने पर कितने बचे?',
        'Subtract by counting backwards from 8.',
        'Write 1 sharing story using 9 biscuits.',
        [
          ['8 − 3 = ?', '🍎🍎🍎🍎🍎 (3 shared)', 'Count back 3 from 8: 7, 6, 5.', '4', '5', '6', 'B', '8 minus 3 leaves 5 apples.'],
          ['6 − 2 = ?', '🎈🎈🎈🎈 (2 popped)', 'Take 2 away from 6.', '3', '5', '4', 'C', '6 − 2 equals 4.'],
        ]],
      [3, 'Multiplication Intro', 'Equal Baskets (2 × 3)',
        'When every basket has the exact same number of fruits, repeated addition becomes multiplication!',
        'प्रत्येक टोपलीत सारखीच फळे असतील तर वारंवार बेरीज म्हणजेच गुणाकार!',
        'जब हर टोकरी में बराबर फल हों, तो बार-बार जोड़ना ही गुणा है!',
        '2 groups of 3 = 3 + 3 = 6.',
        'Find one thing at home that comes in equal groups.',
        [
          ['2 × 3 = ?', '🧺🍎🍎🍎  🧺🍎🍎🍎', 'Add 3 + 3 together.', '5', '6', '8', 'B', 'Two baskets of 3 apples give 6 apples.'],
          ['3 × 2 = ?', '🧺⭐⭐  🧺⭐⭐  🧺⭐⭐', 'Count by 2s three times.', '6', '5', '4', 'A', '2 + 2 + 2 = 6.'],
        ]],
      [4, 'Division as Sharing', 'Sharing Equally',
        'Division means sharing fairly so every friend gets the exact same number of sweets.',
        'भागाकार म्हणजे प्रत्येक मित्राला समान वाटून देणे.',
        'भाग का मतलब हर दोस्त को बराबर बाँटना है।',
        'Think: how many groups of 2 fit inside 8?',
        'How would you share 10 pencils among 2 friends?',
        [
          ['8 ÷ 2 = ?', '🍬🍬 | 🍬🍬 | 🍬🍬 | 🍬🍬', 'Split 8 into 2 equal piles.', '3', '4', '6', 'B', 'Each of the 2 friends gets 4 sweets.'],
          ['6 ÷ 3 = ?', '🌼🌼 | 🌼🌼 | 🌼🌼', 'Split 6 into 3 equal groups.', '2', '3', '4', 'A', '3 groups of 2 make 6.'],
        ]],
      [5, 'Geometry Basics', 'Shapes Around Us',
        'Look at your classroom! A book is a rectangle, a clock is a circle, and a samosa looks like a triangle.',
        'तुमच्या वर्गात पाहा! पुस्तक आयताकृती, घड्याळ गोल आणि समोसा त्रिकोणी दिसतो.',
        'अपनी कक्षा देखो! किताब आयत, घड़ी गोल और समोसा त्रिकोण जैसा दिखता है।',
        'Count the corners to identify a shape quickly.',
        'Name 2 round things and 2 square things in your house.',
        [
          ['How many sides does a triangle have?', '🔺', 'Count the straight edges.', '2', '3', '4', 'B', 'A triangle always has 3 sides and 3 corners.'],
          ['Which shape looks like a bangle?', '⭕', 'It has no straight corners.', 'Square', 'Circle', 'Triangle', 'B', 'A bangle is round like a circle.'],
        ]],
    ]

    for (const [day, ch, title, en, mr, hi, tip, wp, qs] of s3Lessons) {
      const lid = addL.run(3, day, ch, title, en, mr, hi, tip, wp).lastInsertRowid
      for (const q of qs) addQ.run(lid, ...q)
    }

    // Standard 7 — 5 daily Maths lessons
    const s7Lessons = [
      [1, 'Integers', 'Integers on a Number Line',
        'Integers include positive numbers, zero, and negative numbers. Moving right adds value; moving left subtracts value.',
        'पूर्णांक संख्यांमध्ये धन संख्या, शून्य आणि ऋण संख्या असतात.',
        'पूर्णांकों में धनात्मक, शून्य और ऋणात्मक संख्याएँ होती हैं।',
        'On a number line: −5 + 8 → start at −5 and move 8 steps right = +3.',
        'Give one real-life example of a negative number (like temperature).',
        [
          ['What is (−4) + 7?', '← −4 ... 0 ... +3 →', 'Move 7 steps right from −4.', '−3', '3', '11', 'B', 'Moving 4 steps reaches 0, and 3 more steps reach +3.'],
          ['Which integer is greater?', '−8  vs  −2', 'The number further RIGHT is greater.', '−8', '−2', 'Equal', 'B', '−2 is closer to zero (to the right of −8).'],
        ]],
      [2, 'Fractions & Decimals', 'Quick Decimal Conversions',
        'Fractions with denominators 10, 100 or 1000 convert directly to decimals by counting the zeros.',
        'छेद १०, १०० किंवा १००० असल्यास अपूर्णांक सहज दशांश रूपात लिहिता येतो.',
        'हर 10, 100 या 1000 हो तो भिन्न को सीधे दशमलव में बदला जा सकता है।',
        'Divide by 5 mentally: double the number and shift the decimal left by 1 place!',
        'Write 3/4 as a decimal and explain how you found it.',
        [
          ['What is 35 ÷ 5 using the double-and-shift trick?', '35 × 2 = 70 → 7.0', 'Double 35 first, then shift decimal.', '6', '7', '7.5', 'B', '35 × 2 = 70; shifting decimal 1 place left gives 7.'],
          ['What is 7/100 as a decimal?', 'Two zeros → two places', 'Place 7 in the hundredths spot.', '0.7', '0.07', '0.007', 'B', 'Two zeros in 100 mean two digits after the decimal: 0.07.'],
        ]],
      [3, 'Angles & Pairs', 'Complementary & Supplementary Angles',
        'Two angles adding up to 90° are complementary; two angles adding up to 180° form a supplementary pair.',
        'ज्या दोन कोनांची बेरीज ९०° असते त्यांना कोटिकोन म्हणतात.',
        'जिन दो कोणों का योग 90° हो वे पूरक (कोटिपूरक) कोण कहलाते हैं।',
        'Complement trick: 90° − angle (use Nikhilam thinking!).',
        'Find the complement of 37° and check your sum.',
        [
          ['What is the complement of 35°?', '90° − 35°', 'Complementary angles add up to 90°.', '45°', '55°', '145°', 'B', '90° − 35° = 55°.'],
          ['Two supplementary angles sum to:', 'Straight line', 'Think of a flat straight angle.', '90°', '180°', '360°', 'B', 'Supplementary angles always sum to 180°.'],
        ]],
      [4, 'Fast Multiplication', 'Vedic Multiplication Near 100',
        'For numbers just below 100, cross-subtract the deficit for the left digits and multiply the deficits for the right two digits.',
        '१०० जवळच्या संख्यांचा गुणाकार वैदिक पद्धतीने काही सेकंदांत करता येतो.',
        '100 के पास की संख्याओं का गुणा वैदिक तरीके से कुछ सेकंड में हो जाता है।',
        '98 × 97 → (98−3) | (2×3) = 9506.',
        'Try 96 × 95 in your notebook and show both parts.',
        [
          ['99 × 97 = ?', 'Deficits: 1 and 3', 'Left: 99−3=96; Right: 1×3=03.', '9603', '9630', '9503', 'A', 'Cross-subtract gives 96 and product 1×3 gives 03 → 9603.'],
          ['98 × 96 = ?', 'Deficits: 2 and 4', 'Left: 98−4=94; Right: 2×4=08.', '9480', '9408', '9208', 'B', '94 combined with 08 gives 9408.'],
        ]],
      [5, 'Perimeter & Area', 'Rectangle Area & Squares Ending in 5',
        'Area measures the space inside a shape (length × breadth). Squares of numbers ending in 5 use the Ekadhikena Purvena shortcut!',
        'क्षेत्रफळ म्हणजे आकृतीच्या आतील जागा (लांबी × रुंदी).',
        'क्षेत्रफल का अर्थ आकृति के अंदर की जगह (लंबाई × चौड़ाई) है।',
        'Square of 65: 6 × 7 = 42, append 25 → 4225.',
        'Measure your notebook and calculate its perimeter and area.',
        [
          ['What is 35² using the ending-in-5 trick?', '3 × 4 = 12, then 25', 'Multiply tens digit 3 by next number 4.', '1225', '1025', '925', 'A', '3 × 4 = 12 and append 25 → 1225.'],
          ['Area of a 12 m × 5 m garden is:', 'Length × Breadth', 'Multiply 12 by 5.', '34 sq.m', '60 sq.m', '17 sq.m', 'B', '12 × 5 = 60 square metres.'],
        ]],
    ]

    for (const [day, ch, title, en, mr, hi, tip, wp, qs] of s7Lessons) {
      const lid = addL.run(7, day, ch, title, en, mr, hi, tip, wp).lastInsertRowid
      for (const q of qs) addQ.run(lid, ...q)
    }
  }
}
