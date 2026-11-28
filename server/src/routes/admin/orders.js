import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../../db/pool.js';
import { requirePermission } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/common.js';
import { audit } from '../../lib/audit.js';
import { notFound } from '../../lib/errors.js';
import { intParam, page, dateish } from '../../lib/schemas.js';
import { FULFILLMENT_STATUSES, PAYMENT_STATUSES, FULFILLMENT_TRANSITIONS } from '../../lib/orderStatus.js';
import { getOrderDetail, updateFulfillment, recordRefund, recordCodCollected } from '../../services/orders.js';

export const ordersAdminRouter = Router();

ordersAdminRouter.get('/orders', requirePermission('orders.read'), validateQuery(z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(FULFILLMENT_STATUSES).optional(),
  payment_status: z.enum(PAYMENT_STATUSES).optional(),
  from: dateish.optional(),
  to: dateish.optional(),
  customer_id: z.coerce.number().int().positive().optional(),
  page,
  limit: z.coerce.number().int().min(5).max(100).default(20),
})), async (req, res) => {
  const f = req.q;
  const where = ['1=1'];
  const params = [];
  if (f.q) { const l = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`; where.push('(o.order_number LIKE ? OR o.email LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ?)'); params.push(l, l, l, l); }
  if (f.status) { where.push('o.fulfillment_status = ?'); params.push(f.status); }
  if (f.payment_status) { where.push('o.payment_status = ?'); params.push(f.payment_status); }
  if (f.from) { where.push('o.placed_at >= ?'); params.push(f.from); }
  if (f.to) { where.push('o.placed_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(f.to); }
  if (f.customer_id) { where.push('o.user_id = ?'); params.push(f.customer_id); }
  const w = where.join(' AND ');
  const [rows, count] = await Promise.all([
    query(
      `SELECT o.id, o.order_number, o.customer_name, o.email, o.user_id, o.placed_at, o.total_paise, o.payment_method,
              o.payment_status, o.fulfillment_status,
              (SELECT SUM(quantity) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
         FROM orders o WHERE ${w} ORDER BY o.placed_at DESC, o.id DESC LIMIT ? OFFSET ?`,
      [...params, f.limit, (f.page - 1) * f.limit],
    ),
    one(`SELECT COUNT(*) AS n FROM orders o WHERE ${w}`, params),
  ]);
  res.json({ items: rows.map((r) => ({ ...r, item_count: Number(r.item_count) })), total: Number(count.n), page: f.page, pages: Math.ceil(Number(count.n) / f.limit) });
});

ordersAdminRouter.get('/orders/:id', requirePermission('orders.read'), async (req, res) => {
  const o = await getOrderDetail('id = ?', [intParam.parse(req.params.id)], { admin: true });
  if (!o) throw notFound('Order not found.');
  res.json({ ...o, allowed_transitions: FULFILLMENT_TRANSITIONS[o.fulfillment_status] });
});

ordersAdminRouter.patch('/orders/:id/status', requirePermission('orders.write'), validateBody(z.object({
  status: z.enum(FULFILLMENT_STATUSES),
  note: z.string().trim().max(500).optional(),
  carrier: z.string().trim().max(80).optional(),
  tracking_number: z.string().trim().max(80).optional(),
})), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await updateFulfillment(id, req.body.status, { userId: req.user.id, ...req.body });
  await audit(req, 'order.status', 'order', id, { order: r.order_number, from: r.from, to: r.to, note: req.body.note });
  res.json(r);
});

ordersAdminRouter.patch('/orders/:id/tracking', requirePermission('orders.write'), validateBody(z.object({
  carrier: z.string().trim().max(80).default(''),
  tracking_number: z.string().trim().max(80).default(''),
})), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('UPDATE orders SET carrier = ?, tracking_number = ? WHERE id = ?', [req.body.carrier || null, req.body.tracking_number || null, id]);
  if (!r.affectedRows) throw notFound('Order not found.');
  await audit(req, 'order.tracking', 'order', id, req.body);
  res.json({ ok: true });
});

ordersAdminRouter.post('/orders/:id/refund', requirePermission('orders.write'), validateBody(z.object({
  reference: z.string().trim().min(3, 'Enter the refund reference from the payment provider').max(120),
  note: z.string().trim().max(255).optional(),
})), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await recordRefund(id, { userId: req.user.id, ...req.body });
  await audit(req, 'order.refund_recorded', 'order', id, { order: r.order_number, reference: req.body.reference });
  res.json({ ok: true });
});

ordersAdminRouter.post('/orders/:id/cod-collected', requirePermission('orders.write'), validateBody(z.object({ note: z.string().trim().max(255).optional() })), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await recordCodCollected(id, { userId: req.user.id, note: req.body.note });
  await audit(req, 'order.cod_collected', 'order', id, { order: r.order_number });
  res.json({ ok: true });
});
