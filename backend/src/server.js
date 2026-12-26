import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { initDb } from './db.js'
import { initAcademyPlus } from './academyPlusDb.js'
import { initExtras } from './extrasDb.js'
import { initBuildPlan } from './buildPlanDb.js'
import { initTelegramReminders, startTelegramScheduler } from './telegramBot.js'
import { initRootAdmin } from './rootAdmin.js'
import authRoutes from './routes/authRoutes.js'
import erpRoutes from './routes/erpRoutes.js'
import learningRoutes from './routes/learningRoutes.js'
import fileRoutes from './routes/fileRoutes.js'
import academyPlusRoutes from './routes/academyPlusRoutes.js'
import extrasRoutes from './routes/extrasRoutes.js'
import aiSuiteRoutes from './routes/aiSuiteRoutes.js'
import buildPlanRoutes from './routes/buildPlanRoutes.js'
import teacherTimetableRoutes from './routes/teacherTimetableRoutes.js'
import rootAdminRoutes from './routes/rootAdminRoutes.js'
import staffRoutes, { initStaffModule } from './routes/staffRoutes.js'
import timetableRoutes, { initTimetableModule } from './routes/timetableRoutes.js'
import calendarPlatformRoutes, { initCalendarPlatform } from './routes/calendarPlatformRoutes.js'
import { initNormalizationLayer } from './normalizeDb.js'
import attendanceMgmtRoutes, { initAttendanceMgmt } from './routes/attendanceMgmtRoutes.js'
import studentMgmtRoutes, { initStudentMgmt } from './routes/studentMgmtRoutes.js'
import teacherAssignmentRoutes, { initTeacherAssignments } from './routes/teacherAssignmentRoutes.js'
import teacherPortalRoutes, { initTeacherPortal } from './routes/teacherPortalRoutes.js'
import quizMgmtRoutes, { initQuizMgmt } from './routes/quizMgmtRoutes.js'
import websiteRoutes, { initWebsiteModule } from './routes/websiteRoutes.js'
import toppersRoutes, { initToppersModule } from './routes/toppersRoutes.js'
import { checkPgHealth, ensurePgBootstrap, isPgConfigured } from './pgDb.js'

initDb()
initRootAdmin()
initStaffModule()
initTimetableModule()
initCalendarPlatform()
initAttendanceMgmt()
initStudentMgmt()
initTeacherAssignments()
initTeacherPortal()
initQuizMgmt()
initWebsiteModule()
initToppersModule()
initAcademyPlus()
initExtras()
initBuildPlan()
initTelegramReminders()
initNormalizationLayer()
startTelegramScheduler()

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = Number(process.env.PORT || 4000)
const ALLOWED_ORIGINS = String(process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean)

app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", ...ALLOWED_ORIGINS],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  })
)

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) {
        return cb(null, true)
      }
      return cb(new Error('Not allowed by CORS'))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  })
)

// Allow up to 8 MB JSON specifically for base64 secure file uploads
app.use(express.json({ limit: '8mb' }))
app.use(cookieParser())

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
})

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
})

app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'B.T. Shahani Navin Hind English Primary School', postgres_configured: isPgConfigured() }))
app.get('/api/health/db', async (_req, res) => {
  const status = await checkPgHealth()
  return res.status(status.connected ? 200 : 503).json(status)
})
app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/erp', apiLimiter, erpRoutes)
app.use('/api/learning', apiLimiter, learningRoutes)
app.use('/api/files', apiLimiter, fileRoutes)
app.use('/api/plus', apiLimiter, academyPlusRoutes)
app.use('/api/extras', apiLimiter, extrasRoutes)
app.use('/api/ai', apiLimiter, aiSuiteRoutes)
app.use('/api/plan', apiLimiter, buildPlanRoutes)
app.use('/api/teacher', apiLimiter, teacherTimetableRoutes)
app.use('/api/root-admin', apiLimiter, rootAdminRoutes)
app.use('/api/staff-mgmt', apiLimiter, staffRoutes)
app.use('/api/timetable-mgmt', apiLimiter, timetableRoutes)
app.use('/api/calendar-platform', apiLimiter, calendarPlatformRoutes)
app.use('/api/attendance-mgmt', apiLimiter, attendanceMgmtRoutes)
app.use('/api/student-mgmt', apiLimiter, studentMgmtRoutes)
app.use('/api/teacher-assignments', apiLimiter, teacherAssignmentRoutes)
app.use('/api/teacher-portal', apiLimiter, teacherPortalRoutes)
app.use('/api/quiz-mgmt', apiLimiter, quizMgmtRoutes)
app.use('/api/website', apiLimiter, websiteRoutes)
app.use('/api/toppers', apiLimiter, toppersRoutes)

const distDir = path.resolve(__dirname, '../../frontend/dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    return res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((err, _req, res, _next) => {
  console.error('[server error]', err.message)
  return res.status(500).json({ error: 'Internal server error' })
})

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`B.T. Shahani Navin Hind English Primary School API listening on http://0.0.0.0:${PORT}`)
  if (isPgConfigured()) {
    const boot = await ensurePgBootstrap()
    if (boot.ok) {
      console.log(boot.ensured_root_admin ? '[supabase] Seeded protected Root Admin user' : '[supabase] Root Admin verified')
    }
    const h = await checkPgHealth()
    console.log(h.connected ? `[supabase] Connected (${h.latency_ms}ms) counts=${JSON.stringify(h.counts)}` : `[supabase] Connection failed: ${h.error}`)
  } else {
    console.log('[supabase] DATABASE_URL not set — running local SQLite mode')
  }
})
