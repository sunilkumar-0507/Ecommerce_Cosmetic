import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { query, one, transaction } from '../../db/pool.js';
import { requirePermission, requireAnyPermission } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/common.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound, forbidden } from '../../lib/errors.js';
import { intParam, page, dateish } from '../../lib/schemas.js';
import { getSettings, settingsSchema } from '../../services/settings.js';
import { CONTENT_SCHEMAS, CONTENT_KEYS, getContent, saveContentBlock } from '../../services/content.js';
import { sanitizeRichText } from '../../lib/sanitize.js';
import { saveImage } from '../../lib/storage.js';
import { config } from '../../config.js';

export const storeAdminRouter = Router();

// ---------- Dashboard ----------
/**
 * Metric definitions:
 * - revenue: sum of order totals with payment_status = 'paid' (refunded / refund_pending excluded)
 * - awaiting processing: fulfillment status pending, confirmed or processing
 * - low stock: published, stock > 0 and stock <= product threshold (or store default)
 * - bestsellers: units in non-cancelled orders
 */
storeAdminRouter.get('/dashboard', requirePermission('dashboard.read'), async (req, res) => {
  const settings = await getSettings();
  const def = settings.inventory.low_stock_default;
  const can = (p) => req.user.permissions.has(p);
  const [orders, revenue, revenue30, products, customers, recent, best, activity, daily] = await Promise.all([
    one("SELECT COUNT(*) AS total, SUM(fulfillment_status IN ('pending','confirmed','processing')) AS awaiting FROM orders"),
    one("SELECT COALESCE(SUM(total_paise), 0) AS v, COUNT(*) AS n FROM orders WHERE payment_status = 'paid'"),
    one("SELECT COALESCE(SUM(total_paise), 0) AS v FROM orders WHERE payment_status = 'paid' AND placed_at >= UTC_TIMESTAMP() - INTERVAL 30 DAY"),
    one(
      `SELECT SUM(status = 'published') AS published,
              SUM(status = 'published' AND stock_quantity > 0 AND stock_quantity <= COALESCE(low_stock_threshold, ?)) AS low,
              SUM(status = 'published' AND stock_quantity <= 0) AS out_of_stock,
              SUM(status = 'draft') AS drafts
         FROM products`,
      [def],
    ),
    one('SELECT COUNT(*) AS n, SUM(created_at >= UTC_TIMESTAMP() - INTERVAL 30 DAY) AS new30 FROM users WHERE is_staff = 0'),
    can('orders.read') ? query('SELECT id, order_number, customer_name, placed_at, total_paise, payment_status, fulfillment_status FROM orders ORDER BY placed_at DESC LIMIT 8') : [],
    query(
      `SELECT oi.product_id, oi.product_name, SUM(oi.quantity) AS units, SUM(oi.line_total_paise) AS revenue
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
        WHERE o.fulfillment_status <> 'cancelled' GROUP BY oi.product_id, oi.product_name ORDER BY units DESC LIMIT 5`,
    ),
    can('audit.read')
      ? query(`SELECT a.id, a.action, a.entity_type, a.entity_id, a.created_at, CONCAT(u.first_name, ' ', u.last_name) AS user_name
                 FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC LIMIT 10`)
      : [],
    query(
      `SELECT DATE(placed_at) AS day, COUNT(*) AS orders, COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_paise END), 0) AS revenue
         FROM orders WHERE placed_at >= UTC_DATE() - INTERVAL 13 DAY GROUP BY DATE(placed_at) ORDER BY day`,
    ),
  ]);
  res.json({
    metrics: {
      total_orders: Number(orders.total || 0),
      awaiting_processing: Number(orders.awaiting || 0),
      revenue_paid_paise: Number(revenue.v),
      paid_orders: Number(revenue.n),
      revenue_30d_paise: Number(revenue30.v),
      published_products: Number(products.published || 0),
      draft_products: Number(products.drafts || 0),
      low_stock: Number(products.low || 0),
      out_of_stock: Number(products.out_of_stock || 0),
      customers: Number(customers.n || 0),
      new_customers_30d: Number(customers.new30 || 0),
      low_stock_default: def,
    },
    recent_orders: recent,
    bestsellers: best.map((b) => ({ ...b, units: Number(b.units), revenue: Number(b.revenue) })),
    activity,
    daily: daily.map((d) => ({ day: d.day, orders: Number(d.orders), revenue: Number(d.revenue) })),
  });
});

// ---------- Customers ----------
storeAdminRouter.get('/customers', requirePermission('customers.read'), validateQuery(z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  page,
})), async (req, res) => {
  const where = ['u.is_staff = 0'];
  const params = [];
  if (req.q.q) { const l = `%${req.q.q.replace(/[\\%_]/g, '\\$&')}%`; where.push('(u.email LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.phone LIKE ?)'); params.push(l, l, l, l); }
  if (req.q.status) where.push(`u.is_active = ${req.q.status === 'active' ? 1 : 0}`);
  const limit = 20;
  const w = where.join(' AND ');
  const [rows, count] = await Promise.all([
    // Never select password hashes in dashboard APIs.
    query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.is_active, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
              (SELECT COALESCE(SUM(total_paise), 0) FROM orders o WHERE o.user_id = u.id AND o.payment_status = 'paid') AS paid_total
         FROM users u WHERE ${w} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, (req.q.page - 1) * limit],
    ),
    one(`SELECT COUNT(*) AS n FROM users u WHERE ${w}`, params),
  ]);
  res.json({ items: rows.map((r) => ({ ...r, is_active: !!r.is_active, order_count: Number(r.order_count), paid_total: Number(r.paid_total) })), total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / limit) });
});

storeAdminRouter.get('/customers/:id', requirePermission('customers.read'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const u = await one('SELECT id, email, first_name, last_name, phone, is_active, created_at, last_login_at FROM users WHERE id = ? AND is_staff = 0', [id]);
  if (!u) throw notFound('Customer not found.');
  const [orders, addresses, reviews] = await Promise.all([
    query('SELECT id, order_number, placed_at, total_paise, payment_status, fulfillment_status FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 50', [id]),
    query('SELECT label, full_name, city, state, postal_code, is_default FROM addresses WHERE user_id = ?', [id]),
    query('SELECT r.id, r.rating, r.title, r.status, p.name AS product_name FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.user_id = ? ORDER BY r.created_at DESC', [id]),
  ]);
  res.json({ ...u, is_active: !!u.is_active, orders, addresses, reviews });
});

storeAdminRouter.patch('/customers/:id', requirePermission('customers.write'), validateBody(z.object({ is_active: z.boolean() })), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('UPDATE users SET is_active = ? WHERE id = ? AND is_staff = 0', [req.body.is_active ? 1 : 0, id]);
  if (!r.affectedRows) throw notFound('Customer not found.');
  if (!req.body.is_active) await query('DELETE FROM sessions WHERE user_id = ?', [id]);
  await audit(req, req.body.is_active ? 'customer.activate' : 'customer.deactivate', 'user', id);
  res.json({ ok: true });
});

// ---------- Coupons ----------
const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,40}$/, 'Use 3–40 letters, numbers, dashes or underscores'),
  description: z.string().trim().max(255).default(''),
  discount_type: z.enum(['percent', 'fixed']),
  discount_value: z.coerce.number().positive(),
  max_discount: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().positive().nullable()),
  min_order: z.coerce.number().min(0).default(0),
  starts_at: dateish,
  expires_at: dateish,
  usage_limit: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  per_customer_limit: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  applies_to: z.enum(['all', 'products', 'categories']).default('all'),
  product_ids: z.array(z.number().int().positive()).max(200).default([]),
  category_ids: z.array(z.number().int().positive()).max(100).default([]),
  is_active: z.boolean().default(true),
}).superRefine((c, ctx) => {
  if (c.discount_type === 'percent' && (c.discount_value > 100 || !Number.isInteger(c.discount_value))) ctx.addIssue({ path: ['discount_value'], code: 'custom', message: 'Percentage must be a whole number from 1 to 100' });
  if (c.starts_at && c.expires_at && c.expires_at <= c.starts_at) ctx.addIssue({ path: ['expires_at'], code: 'custom', message: 'Expiry must be after the start date' });
  if (c.applies_to === 'products' && !c.product_ids.length) ctx.addIssue({ path: ['product_ids'], code: 'custom', message: 'Choose at least one product' });
  if (c.applies_to === 'categories' && !c.category_ids.length) ctx.addIssue({ path: ['category_ids'], code: 'custom', message: 'Choose at least one category' });
});

const couponCols = (c) => [
  c.code, c.description, c.discount_type,
  c.discount_type === 'percent' ? c.discount_value : Math.round(c.discount_value * 100),
  c.max_discount == null ? null : Math.round(c.max_discount * 100), Math.round(c.min_order * 100),
  c.starts_at, c.expires_at, c.usage_limit, c.per_customer_limit, c.applies_to, c.is_active ? 1 : 0,
];

async function saveCouponScope(tx, id, c) {
  await tx.q('DELETE FROM coupon_products WHERE coupon_id = ?', [id]);
  await tx.q('DELETE FROM coupon_categories WHERE coupon_id = ?', [id]);
  if (c.applies_to === 'products') for (const p of new Set(c.product_ids)) await tx.q('INSERT INTO coupon_products (coupon_id, product_id) SELECT ?, id FROM products WHERE id = ?', [id, p]);
  if (c.applies_to === 'categories') for (const cat of new Set(c.category_ids)) await tx.q('INSERT INTO coupon_categories (coupon_id, category_id) SELECT ?, id FROM categories WHERE id = ?', [id, cat]);
}

storeAdminRouter.get('/coupons', requirePermission('coupons.write'), async (_req, res) => {
  const rows = await query('SELECT * FROM coupons ORDER BY created_at DESC');
  const [prods, cats] = await Promise.all([query('SELECT * FROM coupon_products'), query('SELECT * FROM coupon_categories')]);
  res.json({
    items: rows.map((c) => ({
      ...c,
      is_active: !!c.is_active,
      product_ids: prods.filter((p) => p.coupon_id === c.id).map((p) => p.product_id),
      category_ids: cats.filter((p) => p.coupon_id === c.id).map((p) => p.category_id),
    })),
  });
});

storeAdminRouter.post('/coupons', requirePermission('coupons.write'), validateBody(couponSchema), async (req, res) => {
  const id = await transaction(async (tx) => {
    const r = await tx.q(
      `INSERT INTO coupons (code, description, discount_type, discount_value, max_discount_paise, min_order_paise, starts_at, expires_at, usage_limit, per_customer_limit, applies_to, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      couponCols(req.body),
    );
    await saveCouponScope(tx, r.insertId, req.body);
    await audit(req, 'coupon.create', 'coupon', r.insertId, { code: req.body.code }, tx.q);
    return r.insertId;
  });
  res.status(201).json({ id });
});

storeAdminRouter.put('/coupons/:id', requirePermission('coupons.write'), validateBody(couponSchema), async (req, res) => {
  const id = intParam.parse(req.params.id);
  await transaction(async (tx) => {
    const r = await tx.q(
      `UPDATE coupons SET code = ?, description = ?, discount_type = ?, discount_value = ?, max_discount_paise = ?, min_order_paise = ?, starts_at = ?, expires_at = ?,
              usage_limit = ?, per_customer_limit = ?, applies_to = ?, is_active = ? WHERE id = ?`,
      [...couponCols(req.body), id],
    );
    if (!r.affectedRows) throw notFound('Coupon not found.');
    await saveCouponScope(tx, id, req.body);
    await audit(req, 'coupon.update', 'coupon', id, { code: req.body.code, active: req.body.is_active }, tx.q);
  });
  res.json({ id });
});

storeAdminRouter.delete('/coupons/:id', requirePermission('coupons.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const used = await one('SELECT COUNT(*) AS n FROM coupon_usages WHERE coupon_id = ?', [id]);
  if (Number(used.n)) throw conflict('This coupon has been used on orders. Disable it instead of deleting it.');
  await query('DELETE FROM coupons WHERE id = ?', [id]);
  await audit(req, 'coupon.delete', 'coupon', id);
  res.json({ ok: true });
});

// ---------- Reviews ----------
async function refreshRating(productId) {
  await query(
    `UPDATE products p SET
       rating_avg = (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = p.id AND status = 'approved'),
       rating_count = (SELECT COUNT(*) FROM reviews WHERE product_id = p.id AND status = 'approved')
     WHERE p.id = ?`,
    [productId],
  );
}

storeAdminRouter.get('/reviews', requirePermission('reviews.moderate'), validateQuery(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), page })), async (req, res) => {
  const where = req.q.status ? 'WHERE r.status = ?' : '';
  const params = req.q.status ? [req.q.status] : [];
  const limit = 20;
  const [rows, count] = await Promise.all([
    query(
      `SELECT r.*, p.name AS product_name, p.slug AS product_slug, CONCAT(u.first_name, ' ', u.last_name) AS author, u.email AS author_email
         FROM reviews r JOIN products p ON p.id = r.product_id JOIN users u ON u.id = r.user_id
        ${where} ORDER BY r.status = 'pending' DESC, r.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, (req.q.page - 1) * limit],
    ),
    one(`SELECT COUNT(*) AS n FROM reviews r ${where}`, params),
  ]);
  res.json({ items: rows.map((r) => ({ ...r, is_verified_purchase: !!r.is_verified_purchase, is_featured: !!r.is_featured })), total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / limit) });
});

storeAdminRouter.patch('/reviews/:id', requirePermission('reviews.moderate'), validateBody(z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
  moderation_note: z.string().trim().max(255).optional(),
  is_featured: z.boolean().optional(),
})), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await one('SELECT product_id, status FROM reviews WHERE id = ?', [id]);
  if (!r) throw notFound('Review not found.');
  await query('UPDATE reviews SET status = ?, moderation_note = ?, is_featured = ?, moderated_by = ?, moderated_at = UTC_TIMESTAMP() WHERE id = ?',
    [req.body.status, req.body.moderation_note || null, req.body.status === 'approved' && req.body.is_featured ? 1 : 0, req.user.id, id]);
  await refreshRating(r.product_id);
  await audit(req, `review.${req.body.status}`, 'review', id, { from: r.status, to: req.body.status });
  res.json({ ok: true });
});

// ---------- Content ----------
storeAdminRouter.get('/content', requirePermission('content.write'), async (_req, res) => {
  res.json({ keys: CONTENT_KEYS, blocks: await getContent() });
});

storeAdminRouter.put('/content/:key', requirePermission('content.write'), async (req, res) => {
  const key = req.params.key;
  if (!CONTENT_SCHEMAS[key]) throw notFound('Unknown content block.');
  const data = await saveContentBlock(key, req.body, req.user.id);
  await audit(req, 'content.update', 'content', key);
  res.json({ key, data });
});

storeAdminRouter.get('/pages', requirePermission('content.write'), async (_req, res) => {
  res.json({ items: await query('SELECT slug, title, seo_description, updated_at FROM pages ORDER BY title') });
});
storeAdminRouter.get('/pages/:slug', requirePermission('content.write'), async (req, res) => {
  const p = await one('SELECT * FROM pages WHERE slug = ?', [req.params.slug]);
  if (!p) throw notFound('Page not found.');
  res.json(p);
});
storeAdminRouter.put('/pages/:slug', requirePermission('content.write'), validateBody(z.object({
  title: z.string().trim().min(2).max(150),
  body_html: z.string().max(100_000),
  seo_description: z.string().trim().max(170).optional().nullable(),
})), async (req, res) => {
  const slug = String(req.params.slug);
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw badRequest('Invalid page slug.');
  await query(
    'INSERT INTO pages (slug, title, body_html, seo_description, updated_by) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title), body_html = VALUES(body_html), seo_description = VALUES(seo_description), updated_by = VALUES(updated_by)',
    [slug, req.body.title, sanitizeRichText(req.body.body_html), req.body.seo_description || null, req.user.id],
  );
  await audit(req, 'page.update', 'page', slug);
  res.json({ ok: true });
});

// ---------- Settings ----------
storeAdminRouter.get('/settings', requirePermission('settings.write'), async (_req, res) => {
  res.json({ settings: await getSettings(), dev_payments_allowed: config.devPayments });
});

storeAdminRouter.put('/settings', requirePermission('settings.write'), validateBody(settingsSchema), async (req, res) => {
  if (req.body.payments.dev_simulated.enabled && !config.devPayments) throw badRequest('Development payments are disabled on this server (ENABLE_DEV_PAYMENTS).');
  if (!req.body.payments.cod.enabled && !req.body.payments.dev_simulated.enabled) throw badRequest('Enable at least one payment method.');
  await transaction(async (tx) => {
    for (const [k, v] of Object.entries(req.body)) {
      await tx.q('INSERT INTO store_settings (setting_key, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)', [k, JSON.stringify(v), req.user.id]);
    }
    await audit(req, 'settings.update', 'settings', null, { keys: Object.keys(req.body) }, tx.q);
  });
  res.json({ ok: true });
});

// ---------- Staff & roles ----------
storeAdminRouter.get('/roles', requirePermission('users.manage'), async (_req, res) => {
  const roles = await query('SELECT * FROM roles ORDER BY id');
  const rp = await query('SELECT rp.role_id, p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id');
  res.json({ items: roles.map((r) => ({ ...r, permissions: rp.filter((x) => x.role_id === r.id).map((x) => x.code) })) });
});

storeAdminRouter.get('/staff', requirePermission('users.manage'), async (_req, res) => {
  const users = await query('SELECT id, email, first_name, last_name, is_active, created_at, last_login_at FROM users WHERE is_staff = 1 ORDER BY created_at');
  const ur = await query('SELECT ur.user_id, r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id');
  res.json({ items: users.map((u) => ({ ...u, is_active: !!u.is_active, roles: ur.filter((x) => x.user_id === u.id).map((x) => x.code) })) });
});

/** Role-change rules: no self-modification, only super admins grant/alter super admin, keep one active super admin. */
async function assertRoleChangeAllowed(tx, actor, targetId, nextRoles, nextActive) {
  if (targetId === actor.id) throw forbidden('You cannot change your own roles or status.');
  const actorIsSuper = actor.roles.includes('super_admin');
  const currentRoles = (await tx.q('SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?', [targetId])).map((r) => r.code);
  const touchesSuper = currentRoles.includes('super_admin') || nextRoles?.includes('super_admin');
  if (touchesSuper && !actorIsSuper) throw forbidden('Only a Super Admin can grant, remove or modify Super Admin access.');
  const losingSuper = currentRoles.includes('super_admin') && ((nextRoles && !nextRoles.includes('super_admin')) || nextActive === false);
  if (losingSuper) {
    const others = await tx.one(
      "SELECT COUNT(*) AS n FROM user_roles ur JOIN roles r ON r.id = ur.role_id JOIN users u ON u.id = ur.user_id WHERE r.code = 'super_admin' AND u.is_active = 1 AND u.id <> ?",
      [targetId],
    );
    if (Number(others.n) < 1) throw badRequest('At least one active Super Admin is required.');
  }
}

async function setRoles(tx, userId, roleCodes, actorId) {
  const roles = await tx.q('SELECT id, code FROM roles WHERE code IN (?)', [roleCodes]);
  if (roles.length !== new Set(roleCodes).size) throw badRequest('Unknown role.');
  await tx.q('DELETE FROM user_roles WHERE user_id = ?', [userId]);
  for (const r of roles) await tx.q('INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)', [userId, r.id, actorId]);
}

storeAdminRouter.post('/staff', requirePermission('users.manage'), validateBody(z.object({
  email: z.string().trim().toLowerCase().email(),
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().max(100).default(''),
  password: z.string().min(12, 'Staff passwords need at least 12 characters').max(128),
  roles: z.array(z.string()).min(1, 'Assign at least one role'),
})), async (req, res) => {
  const b = req.body;
  if (b.roles.includes('super_admin') && !req.user.roles.includes('super_admin')) throw forbidden('Only a Super Admin can create Super Admins.');
  const { default: bcrypt } = await import('bcryptjs');
  const id = await transaction(async (tx) => {
    if (await tx.one('SELECT id FROM users WHERE email = ?', [b.email])) throw conflict('An account with this email already exists.');
    const r = await tx.q('INSERT INTO users (email, password_hash, first_name, last_name, is_staff) VALUES (?, ?, ?, ?, 1)', [b.email, await bcrypt.hash(b.password, 12), b.first_name, b.last_name]);
    await setRoles(tx, r.insertId, b.roles, req.user.id);
    await audit(req, 'staff.create', 'user', r.insertId, { email: b.email, roles: b.roles }, tx.q);
    return r.insertId;
  });
  res.status(201).json({ id });
});

storeAdminRouter.patch('/staff/:id', requirePermission('users.manage'), validateBody(z.object({
  roles: z.array(z.string()).min(1).optional(),
  is_active: z.boolean().optional(),
})), async (req, res) => {
  const id = intParam.parse(req.params.id);
  await transaction(async (tx) => {
    const u = await tx.one('SELECT id, is_staff FROM users WHERE id = ? FOR UPDATE', [id]);
    if (!u || !u.is_staff) throw notFound('Staff member not found.');
    await assertRoleChangeAllowed(tx, req.user, id, req.body.roles, req.body.is_active);
    if (req.body.roles) await setRoles(tx, id, req.body.roles, req.user.id);
    if (req.body.is_active !== undefined) {
      await tx.q('UPDATE users SET is_active = ? WHERE id = ?', [req.body.is_active ? 1 : 0, id]);
      if (!req.body.is_active) await tx.q('DELETE FROM sessions WHERE user_id = ?', [id]);
    }
    // Role changes take effect on the next request; existing sessions reload permissions each time.
    await audit(req, 'staff.update', 'user', id, req.body, tx.q);
  });
  res.json({ ok: true });
});

// ---------- Audit log ----------
storeAdminRouter.get('/audit', requirePermission('audit.read'), validateQuery(z.object({
  entity_type: z.string().max(40).optional(),
  action: z.string().max(60).optional(),
  from: dateish.optional(),
  page,
})), async (req, res) => {
  const where = ['1=1'];
  const params = [];
  if (req.q.entity_type) { where.push('a.entity_type = ?'); params.push(req.q.entity_type); }
  if (req.q.action) { where.push('a.action LIKE ?'); params.push(`${req.q.action.replace(/[\\%_]/g, '\\$&')}%`); }
  if (req.q.from) { where.push('a.created_at >= ?'); params.push(req.q.from); }
  const limit = 30;
  const w = where.join(' AND ');
  const [rows, count] = await Promise.all([
    query(`SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) AS user_name, u.email AS user_email FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${w} ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`, [...params, limit, (req.q.page - 1) * limit]),
    one(`SELECT COUNT(*) AS n FROM audit_logs a WHERE ${w}`, params),
  ]);
  res.json({ items: rows, total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / limit) });
});

// ---------- Uploads ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.storage.maxBytes, files: 1 } });
storeAdminRouter.post('/uploads', requireAnyPermission('products.write', 'content.write', 'categories.write'), upload.single('file'), async (req, res) => {
  if (!req.file) throw badRequest('Choose an image to upload.');
  const url = await saveImage(req.file.buffer);
  await audit(req, 'upload.image', 'upload', null, { url, bytes: req.file.size });
  res.status(201).json({ url });
});
