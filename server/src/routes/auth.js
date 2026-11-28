import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { query, one } from '../db/pool.js';
import { validateBody } from '../middleware/common.js';
import { createSession, destroySession, loadPermissions, publicUser } from '../middleware/auth.js';
import { mergeGuestCart } from '../services/cart.js';
import { email, password, phoneIN } from '../lib/schemas.js';
import { HttpError, conflict } from '../lib/errors.js';
import { config } from '../config.js';

export const authRouter = Router();
export const BCRYPT_ROUNDS = 12;

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: config.isTest ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

// A real hash used to keep timing similar whether or not the account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-qirevane', 10);

const registerSchema = z.object({
  first_name: z.string().trim().min(1, 'Enter your first name').max(100),
  last_name: z.string().trim().max(100).default(''),
  email,
  phone: phoneIN.optional().or(z.literal('')).transform((v) => v || null),
  password,
});

authRouter.post('/register', authLimiter, validateBody(registerSchema), async (req, res) => {
  const b = req.body;
  if (await one('SELECT id FROM users WHERE email = ?', [b.email])) throw conflict('An account with this email already exists. Try signing in.');
  const hash = await bcrypt.hash(b.password, BCRYPT_ROUNDS);
  // Public registration can only ever create customer accounts (is_staff = 0, no roles).
  const r = await query('INSERT INTO users (email, password_hash, first_name, last_name, phone, is_staff) VALUES (?, ?, ?, ?, ?, 0)', [b.email, hash, b.first_name, b.last_name, b.phone]);
  const user = { id: r.insertId, email: b.email, first_name: b.first_name, last_name: b.last_name, phone: b.phone, is_staff: false };
  await createSession(req, res, user);
  await mergeGuestCart(req, res, user.id);
  res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/login', authLimiter, validateBody(z.object({ email, password: z.string().min(1).max(128) })), async (req, res) => {
  const u = await one('SELECT * FROM users WHERE email = ?', [req.body.email]);
  const ok = await bcrypt.compare(req.body.password, u?.password_hash || DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, 'Email or password is incorrect.');
  if (!u.is_active) throw new HttpError(403, 'This account has been deactivated. Please contact support.');
  await createSession(req, res, u);
  if (!u.is_staff) await mergeGuestCart(req, res, u.id);
  const perms = u.is_staff ? await loadPermissions(u.id) : { roles: [], permissions: new Set() };
  res.json({ user: publicUser({ ...u, ...perms }) });
});

authRouter.post('/logout', async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});
