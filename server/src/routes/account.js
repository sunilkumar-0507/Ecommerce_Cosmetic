import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { query, one, transaction } from '../db/pool.js';
import { requireUser, hashToken, SESSION_COOKIE, publicUser } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/common.js';
import { addressSchema, password, phoneIN, intParam, page } from '../lib/schemas.js';
import { badRequest, notFound, conflict, HttpError } from '../lib/errors.js';
import { getOrderDetail } from '../services/orders.js';
import { stripHtml } from '../lib/sanitize.js';
import { BCRYPT_ROUNDS } from './auth.js';

export const accountRouter = Router();
accountRouter.use(requireUser);

// Every query below is scoped by req.user.id to prevent insecure direct object references.

accountRouter.get('/profile', (req, res) => res.json({ user: publicUser(req.user) }));

accountRouter.patch('/profile', validateBody(z.object({
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().max(100).default(''),
  phone: phoneIN.optional().or(z.literal('')).transform((v) => v || null),
})), async (req, res) => {
  const b = req.body;
  await query('UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?', [b.first_name, b.last_name, b.phone, req.user.id]);
  res.json({ user: publicUser({ ...req.user, ...b }) });
});

accountRouter.put('/password', validateBody(z.object({ current_password: z.string().min(1).max(128), new_password: password })), async (req, res) => {
  const u = await one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(req.body.current_password, u.password_hash))) throw new HttpError(400, 'Your current password is incorrect.');
  const hash = await bcrypt.hash(req.body.new_password, BCRYPT_ROUNDS);
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
  // Sign out every other session.
  await query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [req.user.id, hashToken(req.cookies[SESSION_COOKIE])]);
  res.json({ ok: true });
});

// ---------- Addresses ----------
accountRouter.get('/addresses', async (req, res) => {
  res.json({ items: await query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [req.user.id]) });
});

async function saveAddress(userId, id, a) {
  return transaction(async (tx) => {
    const count = (await tx.one('SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?', [userId])).n;
    const makeDefault = a.is_default || Number(count) === 0 || (id == null && Number(count) === 0);
    if (makeDefault) await tx.q('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    const vals = [a.label, a.full_name, a.phone, a.line1, a.line2 || null, a.city, a.state, a.postal_code, makeDefault ? 1 : 0];
    if (id == null) {
      if (Number(count) >= 10) throw badRequest('You can save up to 10 addresses.');
      return (await tx.q('INSERT INTO addresses (label, full_name, phone, line1, line2, city, state, postal_code, is_default, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...vals, userId])).insertId;
    }
    const r = await tx.q('UPDATE addresses SET label = ?, full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?, postal_code = ?, is_default = GREATEST(is_default, ?) WHERE id = ? AND user_id = ?', [...vals, id, userId]);
    if (!r.affectedRows) throw notFound('Address not found.');
    return id;
  });
}

accountRouter.post('/addresses', validateBody(addressSchema), async (req, res) => {
  const id = await saveAddress(req.user.id, null, req.body);
  res.status(201).json(await one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [id, req.user.id]));
});

accountRouter.put('/addresses/:id', validateBody(addressSchema), async (req, res) => {
  const id = await saveAddress(req.user.id, intParam.parse(req.params.id), req.body);
  res.json(await one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [id, req.user.id]));
});

accountRouter.delete('/addresses/:id', async (req, res) => {
  const id = intParam.parse(req.params.id);
  const a = await one('SELECT is_default FROM addresses WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!a) throw notFound('Address not found.');
  await query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (a.is_default) await query('UPDATE addresses SET is_default = 1 WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
  res.json({ ok: true });
});

// ---------- Orders ----------
accountRouter.get('/orders', validateQuery(z.object({ page })), async (req, res) => {
  const limit = 10;
  const [rows, count] = await Promise.all([
    query(
      `SELECT o.order_number, o.placed_at, o.total_paise, o.payment_method, o.payment_status, o.fulfillment_status,
              (SELECT SUM(quantity) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
              (SELECT image_url FROM order_items oi WHERE oi.order_id = o.id ORDER BY id LIMIT 1) AS image_url
         FROM orders o WHERE o.user_id = ? ORDER BY o.placed_at DESC LIMIT ? OFFSET ?`,
      [req.user.id, limit, (req.q.page - 1) * limit],
    ),
    one('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?', [req.user.id]),
  ]);
  res.json({ items: rows.map((r) => ({ ...r, item_count: Number(r.item_count) })), total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / limit) });
});

accountRouter.get('/orders/:number', async (req, res) => {
  const o = await getOrderDetail('order_number = ? AND user_id = ?', [String(req.params.number).slice(0, 20), req.user.id]);
  if (!o) throw notFound('Order not found.');
  const reviewed = await query('SELECT product_id, status FROM reviews WHERE user_id = ?', [req.user.id]);
  res.json({ ...o, reviews: Object.fromEntries(reviewed.map((r) => [r.product_id, r.status])) });
});

// ---------- Reviews ----------
/** Products the customer received (delivered orders) and has not reviewed yet. */
accountRouter.get('/reviewable', async (req, res) => {
  const rows = await query(
    `SELECT DISTINCT oi.product_id, p.name, p.slug,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
       FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
      WHERE o.user_id = ? AND o.fulfillment_status = 'delivered'
        AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.user_id = o.user_id AND r.product_id = oi.product_id)`,
    [req.user.id],
  );
  res.json({ items: rows });
});

accountRouter.get('/reviews', async (req, res) => {
  res.json({
    items: await query(
      `SELECT r.id, r.rating, r.title, r.body, r.status, r.created_at, p.name AS product_name, p.slug AS product_slug
         FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.user_id = ? ORDER BY r.created_at DESC`,
      [req.user.id],
    ),
  });
});

accountRouter.post('/reviews', validateBody(z.object({
  product_id: z.number().int().positive(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2, 'Add a short title').max(120),
  body: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(3000),
})), async (req, res) => {
  const b = req.body;
  // Eligibility: the customer must have a delivered order containing this product.
  const order = await one(
    `SELECT o.id FROM orders o JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id = ? AND oi.product_id = ? AND o.fulfillment_status = 'delivered' ORDER BY o.placed_at DESC LIMIT 1`,
    [req.user.id, b.product_id],
  );
  if (!order) throw new HttpError(403, 'You can review products from your delivered orders.');
  if (await one('SELECT id FROM reviews WHERE user_id = ? AND product_id = ?', [req.user.id, b.product_id])) throw conflict('You have already reviewed this product.');
  await query(
    "INSERT INTO reviews (product_id, user_id, order_id, rating, title, body, is_verified_purchase, status) VALUES (?, ?, ?, ?, ?, ?, 1, 'pending')",
    [b.product_id, req.user.id, order.id, b.rating, stripHtml(b.title), stripHtml(b.body)],
  );
  res.status(201).json({ ok: true, message: 'Thank you! Your review will appear once it has been approved.' });
});
