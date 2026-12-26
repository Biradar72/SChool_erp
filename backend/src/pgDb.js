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
