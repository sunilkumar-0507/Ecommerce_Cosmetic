import mysql from 'mysql2/promise';
import { config } from '../config.js';

let pool;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.db,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
      dateStrings: false,
      timezone: 'Z',
      charset: 'utf8mb4',
      supportBigNumbers: true,
      decimalNumbers: true,
    });
    // Keep NOW()/CURRENT_TIMESTAMP in UTC to match JS Date handling (timezone: 'Z').
    pool.on('connection', (conn) => { conn.query("SET time_zone = '+00:00'"); });
  }
  return pool;
}

/** Run a parameterized query and return rows. */
export async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/**
 * Run `fn` inside a transaction. `fn` receives a connection exposing
 * `q(sql, params)` and `one(sql, params)`. Rolls back on any thrown error.
 */
export async function transaction(fn) {
  const conn = await getPool().getConnection();
  const tx = {
    conn,
    q: async (sql, params = []) => (await conn.query(sql, params))[0],
    one: async (sql, params = []) => (await conn.query(sql, params))[0][0] || null,
  };
  try {
    await conn.beginTransaction();
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function closePool() {
  if (pool) { await pool.end(); pool = undefined; }
}
