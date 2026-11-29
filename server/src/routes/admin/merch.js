import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../../db/pool.js';
import { requirePermission } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/common.js';
import { audit } from '../../lib/audit.js';
import { conflict, notFound } from '../../lib/errors.js';
import { intParam, page, dateish } from '../../lib/schemas.js';
import { slugify, SLUG_RE } from '../../lib/slug.js';
import { sanitizeRichText } from '../../lib/sanitize.js';

/** Merchandising and reporting: offer banners, key ingredients, blog, enquiries and sales reports. */
export const merchAdminRouter = Router();

const href = z.string().trim().max(300).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v), 'Use a path starting with / or an http(s) URL').default('');
const imageUrl = z.string().trim().max(500).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), 'Use an uploaded image or an https URL').default('');
const toDate = (v) => (v ? new Date(v) : null);

// ---------- Banners ----------
const bannerSchema = z.object({
  placement: z.enum(['home_hero', 'home_mid', 'offers']),
  eyebrow: z.string().trim().max(60).default(''),
  title: z.string().trim().max(120).default(''),
  subtitle: z.string().trim().max(240).default(''),
  cta_label: z.string().trim().max(40).default(''),
  href,
  image_url: imageUrl,
  mobile_image_url: imageUrl,
  theme: z.enum(['light', 'dark']).default('light'),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.boolean().default(true),
  starts_at: dateish,
  ends_at: dateish,
}).superRefine((b, ctx) => {
  if (!b.image_url && !b.title) ctx.addIssue({ path: ['title'], code: 'custom', message: 'Add an image or a title' });
  if (b.starts_at && b.ends_at && b.ends_at <= b.starts_at) ctx.addIssue({ path: ['ends_at'], code: 'custom', message: 'End must be after the start' });
});
const bannerCols = (b) => [b.placement, b.eyebrow, b.title, b.subtitle, b.cta_label, b.href, b.image_url, b.mobile_image_url, b.theme, b.sort_order, b.is_active ? 1 : 0, toDate(b.starts_at), toDate(b.ends_at)];

merchAdminRouter.get('/banners', requirePermission('content.write'), async (_req, res) => {
  const rows = await query('SELECT * FROM banners ORDER BY placement, sort_order, id');
  res.json({ items: rows.map((r) => ({ ...r, is_active: !!r.is_active })) });
});

merchAdminRouter.post('/banners', requirePermission('content.write'), validateBody(bannerSchema), async (req, res) => {
  const r = await query(
    'INSERT INTO banners (placement, eyebrow, title, subtitle, cta_label, href, image_url, mobile_image_url, theme, sort_order, is_active, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    bannerCols(req.body),
  );
  await audit(req, 'banner.create', 'banner', r.insertId, { title: req.body.title, placement: req.body.placement });
  res.status(201).json({ id: r.insertId });
});

merchAdminRouter.put('/banners/:id', requirePermission('content.write'), validateBody(bannerSchema), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query(
    'UPDATE banners SET placement = ?, eyebrow = ?, title = ?, subtitle = ?, cta_label = ?, href = ?, image_url = ?, mobile_image_url = ?, theme = ?, sort_order = ?, is_active = ?, starts_at = ?, ends_at = ? WHERE id = ?',
    [...bannerCols(req.body), id],
  );
  if (!r.affectedRows) throw notFound('Banner not found.');
  await audit(req, 'banner.update', 'banner', id, { title: req.body.title, is_active: req.body.is_active });
  res.json({ id });
});

merchAdminRouter.delete('/banners/:id', requirePermission('content.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('DELETE FROM banners WHERE id = ?', [id]);
  if (!r.affectedRows) throw notFound('Banner not found.');
  await audit(req, 'banner.delete', 'banner', id);
  res.json({ ok: true });
});

// ---------- Key ingredients ----------
const ingredientSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(100),
  slug: z.string().trim().toLowerCase().max(120).regex(SLUG_RE, 'Use lowercase letters, numbers and dashes').optional().or(z.literal('')),
  description: z.string().trim().max(2000).default(''),
  image_url: imageUrl,
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_visible: z.boolean().default(true),
});

merchAdminRouter.get('/ingredients', requirePermission('products.read'), async (_req, res) => {
  const rows = await query('SELECT i.*, (SELECT COUNT(*) FROM product_ingredients pi WHERE pi.ingredient_id = i.id) AS product_count FROM ingredients i ORDER BY i.sort_order, i.name');
  res.json({ items: rows.map((r) => ({ ...r, is_visible: !!r.is_visible, product_count: Number(r.product_count) })) });
});

async function saveIngredient(req, id) {
  const b = req.body;
  const slug = b.slug || slugify(b.name);
  const taken = await one('SELECT id FROM ingredients WHERE slug = ? AND id <> ?', [slug, id || 0]);
  if (taken) throw conflict('Another ingredient already uses this URL slug.', { field: 'slug' });
  const vals = [b.name, slug, b.description, b.image_url || null, b.sort_order, b.is_visible ? 1 : 0];
  if (id) {
    const r = await query('UPDATE ingredients SET name = ?, slug = ?, description = ?, image_url = ?, sort_order = ?, is_visible = ? WHERE id = ?', [...vals, id]);
    if (!r.affectedRows) throw notFound('Ingredient not found.');
    return id;
  }
  return (await query('INSERT INTO ingredients (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)', vals)).insertId;
}

merchAdminRouter.post('/ingredients', requirePermission('products.write'), validateBody(ingredientSchema), async (req, res) => {
  const id = await saveIngredient(req, 0);
  await audit(req, 'ingredient.create', 'ingredient', id, { name: req.body.name });
  res.status(201).json({ id });
});

merchAdminRouter.put('/ingredients/:id', requirePermission('products.write'), validateBody(ingredientSchema), async (req, res) => {
  const id = await saveIngredient(req, intParam.parse(req.params.id));
  await audit(req, 'ingredient.update', 'ingredient', id, { name: req.body.name });
  res.json({ id });
});

merchAdminRouter.delete('/ingredients/:id', requirePermission('products.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('DELETE FROM ingredients WHERE id = ?', [id]);
  if (!r.affectedRows) throw notFound('Ingredient not found.');
  await audit(req, 'ingredient.delete', 'ingredient', id);
  res.json({ ok: true });
});

// ---------- Blog ----------
const postSchema = z.object({
  title: z.string().trim().min(3, 'Enter a title').max(160),
  slug: z.string().trim().toLowerCase().max(180).regex(SLUG_RE, 'Use lowercase letters, numbers and dashes').optional().or(z.literal('')),
  excerpt: z.string().trim().max(400).default(''),
  body_html: z.string().max(100_000).default(''),
  cover_image_url: imageUrl,
  author_name: z.string().trim().max(100).default(''),
  status: z.enum(['draft', 'published']),
  published_at: dateish,
});

merchAdminRouter.get('/blog', requirePermission('content.write'), async (_req, res) => {
  res.json({ items: await query('SELECT id, title, slug, excerpt, cover_image_url, author_name, status, published_at, updated_at FROM blog_posts ORDER BY COALESCE(published_at, created_at) DESC') });
});

merchAdminRouter.get('/blog/:id', requirePermission('content.write'), async (req, res) => {
  const p = await one('SELECT * FROM blog_posts WHERE id = ?', [intParam.parse(req.params.id)]);
  if (!p) throw notFound('Post not found.');
  res.json(p);
});

async function savePost(req, id) {
  const b = req.body;
  const slug = b.slug || slugify(b.title);
  if (await one('SELECT id FROM blog_posts WHERE slug = ? AND id <> ?', [slug, id || 0])) throw conflict('Another post already uses this URL slug.', { field: 'slug' });
  const publishedAt = b.status === 'published' ? toDate(b.published_at) || new Date() : toDate(b.published_at);
  const vals = [b.title, slug, b.excerpt, sanitizeRichText(b.body_html), b.cover_image_url, b.author_name, b.status, publishedAt];
  if (id) {
    const r = await query('UPDATE blog_posts SET title = ?, slug = ?, excerpt = ?, body_html = ?, cover_image_url = ?, author_name = ?, status = ?, published_at = ? WHERE id = ?', [...vals, id]);
    if (!r.affectedRows) throw notFound('Post not found.');
    return id;
  }
  return (await query('INSERT INTO blog_posts (title, slug, excerpt, body_html, cover_image_url, author_name, status, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', vals)).insertId;
}

merchAdminRouter.post('/blog', requirePermission('content.write'), validateBody(postSchema), async (req, res) => {
  const id = await savePost(req, 0);
  await audit(req, 'blog.create', 'blog_post', id, { title: req.body.title, status: req.body.status });
  res.status(201).json({ id });
});

merchAdminRouter.put('/blog/:id', requirePermission('content.write'), validateBody(postSchema), async (req, res) => {
  const id = await savePost(req, intParam.parse(req.params.id));
  await audit(req, 'blog.update', 'blog_post', id, { title: req.body.title, status: req.body.status });
  res.json({ id });
});

merchAdminRouter.delete('/blog/:id', requirePermission('content.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('DELETE FROM blog_posts WHERE id = ?', [id]);
  if (!r.affectedRows) throw notFound('Post not found.');
  await audit(req, 'blog.delete', 'blog_post', id);
  res.json({ ok: true });
});

// ---------- Enquiries ----------
merchAdminRouter.get('/enquiries', requirePermission('customers.read'), validateQuery(z.object({
  type: z.enum(['contact', 'distributor']).optional(),
  status: z.enum(['new', 'in_progress', 'resolved']).optional(),
  page,
})), async (req, res) => {
  const where = ['1=1'];
  const params = [];
  if (req.q.type) { where.push('type = ?'); params.push(req.q.type); }
  if (req.q.status) { where.push('status = ?'); params.push(req.q.status); }
  const w = where.join(' AND ');
  const [rows, count, counts] = await Promise.all([
    query(`SELECT * FROM enquiries WHERE ${w} ORDER BY created_at DESC LIMIT 25 OFFSET ?`, [...params, (req.q.page - 1) * 25]),
    one(`SELECT COUNT(*) AS n FROM enquiries WHERE ${w}`, params),
    query('SELECT status, COUNT(*) AS n FROM enquiries GROUP BY status'),
  ]);
  res.json({ items: rows, total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / 25), counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) });
});

merchAdminRouter.patch('/enquiries/:id', requirePermission('customers.write'), validateBody(z.object({ status: z.enum(['new', 'in_progress', 'resolved']) })), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const r = await query('UPDATE enquiries SET status = ? WHERE id = ?', [req.body.status, id]);
  if (!r.affectedRows) throw notFound('Enquiry not found.');
  await audit(req, 'enquiry.status', 'enquiry', id, { status: req.body.status });
  res.json({ ok: true });
});

// ---------- Sales report ----------
/**
 * Definitions:
 * - gross sales: subtotal of non-cancelled orders (before discounts)
 * - net sales: order totals of non-cancelled orders (after discounts, incl. shipping & tax)
 * - collected: totals of orders whose payment_status is 'paid'
 * - units: item quantities in non-cancelled orders
 */
merchAdminRouter.get('/reports/sales', requirePermission('dashboard.read'), validateQuery(z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})), async (req, res) => {
  const today = new Date();
  const to = req.q.to || today.toISOString().slice(0, 10);
  const from = req.q.from || new Date(today.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const range = 'o.placed_at >= ? AND o.placed_at < DATE_ADD(?, INTERVAL 1 DAY)';
  const live = `${range} AND o.fulfillment_status <> 'cancelled'`;
  const p = [from, to];

  const [summary, cancelled, collected, units, daily, topProducts, byCategory, byKind, byPayment, byState, byStatus, coupons] = await Promise.all([
    one(`SELECT COUNT(*) AS orders, COALESCE(SUM(o.subtotal_paise), 0) AS gross, COALESCE(SUM(o.discount_paise), 0) AS discounts,
                COALESCE(SUM(o.shipping_paise), 0) AS shipping, COALESCE(SUM(o.tax_paise), 0) AS tax, COALESCE(SUM(o.total_paise), 0) AS net,
                COUNT(DISTINCT COALESCE(o.user_id, o.email)) AS customers
           FROM orders o WHERE ${live}`, p),
    one(`SELECT COUNT(*) AS n, COALESCE(SUM(o.total_paise), 0) AS v FROM orders o WHERE ${range} AND o.fulfillment_status = 'cancelled'`, p),
    one(`SELECT COALESCE(SUM(o.total_paise), 0) AS v, COUNT(*) AS n FROM orders o WHERE ${range} AND o.payment_status = 'paid'`, p),
    one(`SELECT COALESCE(SUM(oi.quantity), 0) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${live}`, p),
    query(`SELECT DATE(o.placed_at) AS day, COUNT(*) AS orders, SUM(o.total_paise) AS net
             FROM orders o WHERE ${live} GROUP BY DATE(o.placed_at) ORDER BY day`, p),
    query(`SELECT oi.product_id, oi.product_name, MAX(p.is_combo) AS is_combo, SUM(oi.quantity) AS units, SUM(oi.line_total_paise) AS revenue, COUNT(DISTINCT o.id) AS orders
             FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id
            WHERE ${live} GROUP BY oi.product_id, oi.product_name ORDER BY revenue DESC LIMIT 15`, p),
    query(`SELECT COALESCE(c.name, 'Uncategorised') AS name, SUM(oi.quantity) AS units, SUM(oi.line_total_paise) AS revenue
             FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id
            WHERE ${live} GROUP BY c.name ORDER BY revenue DESC`, p),
    query(`SELECT IF(p.is_combo = 1, 'Combos', 'Single products') AS name, SUM(oi.quantity) AS units, SUM(oi.line_total_paise) AS revenue
             FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id
            WHERE ${live} GROUP BY IF(p.is_combo = 1, 'Combos', 'Single products') ORDER BY revenue DESC`, p),
    query(`SELECT o.payment_method AS name, COUNT(*) AS orders, SUM(o.total_paise) AS revenue FROM orders o WHERE ${live} GROUP BY o.payment_method ORDER BY revenue DESC`, p),
    query(`SELECT o.ship_state AS name, COUNT(*) AS orders, SUM(o.total_paise) AS revenue FROM orders o WHERE ${live} GROUP BY o.ship_state ORDER BY revenue DESC LIMIT 10`, p),
    query(`SELECT o.fulfillment_status AS name, COUNT(*) AS orders FROM orders o WHERE ${range} GROUP BY o.fulfillment_status`, p),
    query(`SELECT o.coupon_code AS code, COUNT(*) AS orders, SUM(o.discount_paise) AS discount FROM orders o WHERE ${live} AND o.coupon_code IS NOT NULL GROUP BY o.coupon_code ORDER BY orders DESC`, p),
  ]);

  const n = (v) => Number(v || 0);
  const orders = n(summary.orders);
  res.json({
    range: { from, to },
    summary: {
      orders, gross: n(summary.gross), discounts: n(summary.discounts), shipping: n(summary.shipping), tax: n(summary.tax), net: n(summary.net),
      collected: n(collected.v), paid_orders: n(collected.n), units: n(units.n), customers: n(summary.customers),
      aov: orders ? Math.round(n(summary.net) / orders) : 0, cancelled_orders: n(cancelled.n), cancelled_value: n(cancelled.v),
    },
    daily: daily.map((d) => ({ day: d.day, orders: n(d.orders), net: n(d.net) })),
    top_products: topProducts.map((r) => ({ ...r, is_combo: !!r.is_combo, units: n(r.units), revenue: n(r.revenue), orders: n(r.orders) })),
    by_category: byCategory.map((r) => ({ name: r.name, units: n(r.units), revenue: n(r.revenue) })),
    by_kind: byKind.map((r) => ({ name: r.name, units: n(r.units), revenue: n(r.revenue) })),
    by_payment: byPayment.map((r) => ({ name: r.name === 'cod' ? 'Cash on delivery' : r.name === 'dev_simulated' ? 'Online (test mode)' : r.name, orders: n(r.orders), revenue: n(r.revenue) })),
    by_state: byState.map((r) => ({ name: r.name, orders: n(r.orders), revenue: n(r.revenue) })),
    by_status: byStatus.map((r) => ({ name: r.name, orders: n(r.orders) })),
    coupons: coupons.map((r) => ({ code: r.code, orders: n(r.orders), discount: n(r.discount) })),
  });
});
