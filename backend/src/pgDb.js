import crypto from 'node:crypto'
import pg from 'pg'

const { Pool } = pg

const DATABASE_URL = String(process.env.DATABASE_URL || '').trim()

export const pgPool = DATABASE_URL
  ? new Pool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    })
  : null

export function isPgConfigured() {
  return Boolean(pgPool)
}

export async function pgQuery(text, params = []) {
  if (!pgPool) {
    throw new Error('DATABASE_URL is not configured.')
  }
  return pgPool.query(text, params)
}

export async function pgAll(text, params = []) {
  const res = await pgQuery(text, params)
  return res.rows
}

export async function pgGet(text, params = []) {
  const res = await pgQuery(text, params)
  return res.rows[0] || null
}

export async function pgRun(text, params = []) {
  const res = await pgQuery(text, params)
  return { rowCount: res.rowCount, rows: res.rows }
}

function hashPgPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

/**
 * Ensures the protected Root Admin account exists in Supabase PostgreSQL
 * so auth migration never locks out the administrator. Safe to run on every boot.
 */
export async function ensurePgBootstrap() {
  if (!pgPool) return { ok: false, skipped: true }
  try {
    await pgQuery(`
      INSERT INTO roles (name) VALUES ('Admin'), ('Teacher'), ('Parent')
      ON CONFLICT (name) DO NOTHING
    `)
    const rootEmail = String(process.env.ROOT_ADMIN_EMAIL || 'root@school.local').trim().toLowerCase()
    const existing = await pgGet('SELECT id FROM users WHERE LOWER(email) = $1', [rootEmail])
    if (!existing) {
      const adminRole = await pgGet("SELECT id FROM roles WHERE name = 'Admin'")
      const rootPass = String(process.env.ROOT_ADMIN_PASSWORD || 'RootAdmin@123')
      await pgQuery(
        `
          INSERT INTO users (email, username, full_name, role_id, password_hash, phone, is_root_admin, is_active, account_status)
          VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE, 'Active')
          ON CONFLICT (email) DO NOTHING
        `,
        [rootEmail, 'rootadmin', 'System Root Admin', adminRole.id, hashPgPassword(rootPass), '9820000001']
      )
    }
    return { ok: true, ensured_root_admin: !existing }
  } catch (err) {
    console.warn('[PG Bootstrap] warning:', err.message)
    return { ok: false, error: err.message }
  }
}

export async function checkPgHealth() {
  if (!pgPool) {
    return { connected: false, reason: 'DATABASE_URL not set' }
  }
  const t0 = Date.now()
  try {
    const ping = await pgPool.query('SELECT NOW() AS server_time')
    const counts = await pgPool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM roles) AS roles,
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM students) AS students,
        (SELECT COUNT(*)::int FROM standards) AS standards,
        (SELECT COUNT(*)::int FROM divisions) AS divisions,
        (SELECT COUNT(*)::int FROM subjects) AS subjects,
        (SELECT COUNT(*)::int FROM academic_years) AS academic_years
    `)
    return {
      connected: true,
      latency_ms: Date.now() - t0,
      server_time: ping.rows[0]?.server_time,
      counts: counts.rows[0],
    }
  } catch (err) {
    return {
      connected: false,
      latency_ms: Date.now() - t0,
      error: err.message,
    }
  }
}
