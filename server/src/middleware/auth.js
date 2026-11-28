import crypto from 'node:crypto';
import { query, one } from '../db/pool.js';
import { config } from '../config.js';
import { unauthorized, forbidden } from '../lib/errors.js';

export const SESSION_COOKIE = 'qv_sid';
export const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

const cookieOpts = (maxAgeMs) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProd,
  path: '/',
  maxAge: maxAgeMs,
});

export async function loadPermissions(userId) {
  const rows = await query(
    `SELECT DISTINCT r.code AS role, p.code AS permission
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = ?`,
    [userId],
  );
  return {
    roles: [...new Set(rows.map((r) => r.role))],
    permissions: new Set(rows.map((r) => r.permission).filter(Boolean)),
  };
}

export async function createSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const ttlMs = user.is_staff ? config.staffSessionTtlHours * 3600_000 : config.sessionTtlDays * 86400_000;
  await query(
    'INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, ip) VALUES (?, ?, ?, ?, ?)',
    [hashToken(token), user.id, new Date(Date.now() + ttlMs), String(req.get('user-agent') || '').slice(0, 255), req.ip],
  );
  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  res.cookie(SESSION_COOKIE, token, cookieOpts(ttlMs));
}

export async function destroySession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await query('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Attach req.user when a valid session cookie is present. Never throws for anonymous users. */
export async function loadSession(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();
  const row = await one(
    `SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.is_staff, s.last_seen_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.is_active = 1`,
    [hashToken(token)],
  );
  if (!row) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return next();
  }
  req.user = { id: row.id, email: row.email, first_name: row.first_name, last_name: row.last_name, phone: row.phone, is_staff: !!row.is_staff, roles: [], permissions: new Set() };
  if (row.is_staff) Object.assign(req.user, await loadPermissions(row.id));
  if (Date.now() - new Date(row.last_seen_at).getTime() > 5 * 60_000) {
    query('UPDATE sessions SET last_seen_at = UTC_TIMESTAMP() WHERE token_hash = ?', [hashToken(token)]).catch(() => {});
  }
  next();
}

export function requireUser(req, _res, next) {
  if (!req.user) throw unauthorized();
  next();
}

export function requireStaff(req, _res, next) {
  if (!req.user) throw unauthorized();
  if (!req.user.is_staff) throw forbidden();
  next();
}

/** Server-side permission check. Passing several permissions requires all of them. */
export const requirePermission = (...perms) => (req, _res, next) => {
  if (!req.user) throw unauthorized();
  if (!req.user.is_staff || !perms.every((p) => req.user.permissions.has(p))) throw forbidden();
  next();
};

/** Passes when the staff member holds at least one of the permissions. */
export const requireAnyPermission = (...perms) => (req, _res, next) => {
  if (!req.user) throw unauthorized();
  if (!req.user.is_staff || !perms.some((p) => req.user.permissions.has(p))) throw forbidden();
  next();
};

export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  first_name: u.first_name,
  last_name: u.last_name,
  phone: u.phone ?? null,
  is_staff: !!u.is_staff,
  roles: u.roles || [],
  permissions: u.permissions ? [...u.permissions] : [],
});
