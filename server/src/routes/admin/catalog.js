import { Router } from 'express';
import { z } from 'zod';
import { query, one, transaction } from '../../db/pool.js';
import { requirePermission } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/common.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { slugify, SLUG_RE } from '../../lib/slug.js';
import { intParam, page } from '../../lib/schemas.js';
import { getSettings } from '../../services/settings.js';
import { syncVariantTotals } from './products.js';

export const catalogAdminRouter = Router();

// ---------- Categories ----------
const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().max(140).regex(SLUG_RE, 'Use lowercase letters, numbers and dashes').optional().or(z.literal('')),
  parent_id: z.number().int().positive().nullable().default(null),
  description: z.string().trim().max(1000).default(''),
  image_url: z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(500).refine((v) => /^\/(?!\/)/.test(v) || /^https:\/\//.test(v)).nullable().default(null)),
  sort_order: z.coerce.number().int().min(0).max(10000).default(0),
  is_visible: z.boolean().default(true),
  status: z.enum(['active', 'archived']).default('active'),
  seo_title: z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(70).nullable().default(null)),
  seo_description: z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(170).nullable().default(null)),
});

catalogAdminRouter.get('/categories', requirePermission('products.read'), async (_req, res) => {
  res.json({
    items: await query(
      `SELECT c.*, p.name AS parent_name,
              (SELECT COUNT(*) FROM products x WHERE x.category_id = c.id) AS product_count,
              (SELECT COUNT(*) FROM products x WHERE x.category_id = c.id AND x.status = 'published') AS published_count,
              (SELECT COUNT(*) FROM categories ch WHERE ch.parent_id = c.id) AS child_count
         FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
        ORDER BY COALESCE(c.parent_id, c.id), c.parent_id IS NOT NULL, c.sort_order, c.name`,
    ),
  });
});

async function assertParent(parentId, selfId) {
  if (!parentId) return;
  if (parentId === selfId) throw badRequest('A category cannot be its own parent.');
  const all = await query('SELECT id, parent_id FROM categories');
  const byId = new Map(all.map((c) => [c.id, c]));
  if (!byId.has(parentId)) throw badRequest('Parent category not found.');
  // Walk up from the proposed parent; hitting selfId would create a cycle.
  for (let cur = byId.get(parentId), guard = 0; cur && guard < 50; cur = byId.get(cur.parent_id), guard++) {
    if (cur.id === selfId) throw badRequest('A category cannot be moved under one of its own subcategories.');
  }
}

catalogAdminRouter.post('/categories', requirePermission('categories.write'), validateBody(categorySchema), async (req, res) => {
  const c = req.body;
  c.slug = c.slug || slugify(c.name);
  await assertParent(c.parent_id, 0);
  const r = await query(
    'INSERT INTO categories (name, slug, parent_id, description, image_url, sort_order, is_visible, status, seo_title, seo_description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [c.name, c.slug, c.parent_id, c.description, c.image_url, c.sort_order, c.is_visible ? 1 : 0, c.status, c.seo_title, c.seo_description],
  );
  await audit(req, 'category.create', 'category', r.insertId, { name: c.name });
  res.status(201).json({ id: r.insertId });
});

catalogAdminRouter.put('/categories/:id', requirePermission('categories.write'), validateBody(categorySchema), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const c = req.body;
  c.slug = c.slug || slugify(c.name);
  await assertParent(c.parent_id, id);
  if (c.status === 'archived') {
    const pub = await one("SELECT COUNT(*) AS n FROM products WHERE category_id = ? AND status = 'published'", [id]);
    if (Number(pub.n)) throw conflict(`This category has ${pub.n} published product(s). Move or unpublish them before archiving.`);
  }
  const r = await query(
    'UPDATE categories SET name = ?, slug = ?, parent_id = ?, description = ?, image_url = ?, sort_order = ?, is_visible = ?, status = ?, seo_title = ?, seo_description = ? WHERE id = ?',
    [c.name, c.slug, c.parent_id, c.description, c.image_url, c.sort_order, c.is_visible ? 1 : 0, c.status, c.seo_title, c.seo_description, id],
  );
  if (!r.affectedRows) throw notFound('Category not found.');
  await audit(req, 'category.update', 'category', id, { name: c.name, status: c.status, visible: c.is_visible });
  res.json({ id });
});

/** Delete only empty categories, or reassign their products first (reassign_to). */
catalogAdminRouter.delete('/categories/:id', requirePermission('categories.write'), validateQuery(z.object({ reassign_to: z.coerce.number().int().positive().optional() })), async (req, res) => {
  const id = intParam.parse(req.params.id);
  await transaction(async (tx) => {
    const cat = await tx.one('SELECT id, name FROM categories WHERE id = ? FOR UPDATE', [id]);
    if (!cat) throw notFound('Category not found.');
    const children = await tx.one('SELECT COUNT(*) AS n FROM categories WHERE parent_id = ?', [id]);
    if (Number(children.n)) throw conflict('Move or delete this category’s subcategories first.');
    const products = await tx.one('SELECT COUNT(*) AS n FROM products WHERE category_id = ?', [id]);
    if (Number(products.n)) {
      const target = req.q.reassign_to;
      if (!target) throw conflict(`This category contains ${products.n} product(s). Choose a category to move them to.`, { product_count: Number(products.n) });
      if (target === id) throw badRequest('Choose a different category.');
      const t = await tx.one("SELECT id FROM categories WHERE id = ? AND status = 'active'", [target]);
      if (!t) throw badRequest('Target category not found.');
      await tx.q('UPDATE products SET category_id = ? WHERE category_id = ?', [target, id]);
    }
    await tx.q('DELETE FROM coupon_categories WHERE category_id = ?', [id]);
    await tx.q('DELETE FROM categories WHERE id = ?', [id]);
    await audit(req, 'category.delete', 'category', id, { name: cat.name, moved_products_to: req.q.reassign_to ?? null }, tx.q);
  });
  res.json({ ok: true });
});

// ---------- Inventory ----------
catalogAdminRouter.get('/inventory', requirePermission('products.read'), validateQuery(z.object({
  q: z.string().trim().max(100).optional(),
  stock: z.enum(['low', 'out', 'all']).default('all'),
  page,
})), async (req, res) => {
  const settings = await getSettings();
  const def = settings.inventory.low_stock_default;
  const f = req.q;
  // One row per stock-keeping unit: simple products and each variant.
  const base = `SELECT p.id AS product_id, NULL AS variant_id, p.name, NULL AS variant_name, p.sku, p.stock_quantity AS stock,
                       COALESCE(p.low_stock_threshold, ${Number(def)}) AS threshold, p.status
                  FROM products p WHERE p.has_variants = 0
                UNION ALL
                SELECT p.id, v.id, p.name, v.name, v.sku, v.stock_quantity, COALESCE(p.low_stock_threshold, ${Number(def)}), p.status
                  FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1`;
  const where = ['1=1'];
  const params = [];
  if (f.q) { const l = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`; where.push('(t.name LIKE ? OR t.sku LIKE ?)'); params.push(l, l); }
  if (f.stock === 'low') where.push('t.stock > 0 AND t.stock <= t.threshold');
  if (f.stock === 'out') where.push('t.stock <= 0');
  const limit = 25;
  const w = where.join(' AND ');
  const [rows, count] = await Promise.all([
    query(`SELECT * FROM (${base}) t WHERE ${w} ORDER BY t.stock <= 0 DESC, (t.stock <= t.threshold) DESC, t.name, t.variant_name LIMIT ? OFFSET ?`, [...params, limit, (f.page - 1) * limit]),
    one(`SELECT COUNT(*) AS n FROM (${base}) t WHERE ${w}`, params),
  ]);
  res.json({ items: rows, total: Number(count.n), page: f.page, pages: Math.ceil(Number(count.n) / limit) });
});

catalogAdminRouter.post('/inventory/adjust', requirePermission('inventory.write'), validateBody(z.object({
  product_id: z.number().int().positive(),
  variant_id: z.number().int().positive().nullable().default(null),
  mode: z.enum(['change', 'set']).default('change'),
  quantity: z.number().int().min(-1_000_000).max(1_000_000),
  reason: z.enum(['adjustment', 'restock', 'damage', 'return', 'correction']),
  note: z.string().trim().max(255).default(''),
})), async (req, res) => {
  const b = req.body;
  const result = await transaction(async (tx) => {
    const p = await tx.one('SELECT id, name, has_variants, stock_quantity FROM products WHERE id = ? FOR UPDATE', [b.product_id]);
    if (!p) throw notFound('Product not found.');
    let current;
    if (p.has_variants) {
      if (!b.variant_id) throw badRequest('Choose a size to adjust.');
      const v = await tx.one('SELECT stock_quantity FROM product_variants WHERE id = ? AND product_id = ? FOR UPDATE', [b.variant_id, p.id]);
      if (!v) throw notFound('Size not found.');
      current = v.stock_quantity;
    } else {
      if (b.variant_id) throw badRequest('This product has no sizes.');
      current = p.stock_quantity;
    }
    const change = b.mode === 'set' ? b.quantity - current : b.quantity;
    const next = current + change;
    if (b.mode === 'set' && b.quantity < 0) throw badRequest('Stock cannot be negative.');
    if (next < 0) throw badRequest(`Stock cannot go below zero (currently ${current}).`);
    if (change === 0) throw badRequest('No change to record.');
    if (p.has_variants) {
      await tx.q('UPDATE product_variants SET stock_quantity = ? WHERE id = ?', [next, b.variant_id]);
      await syncVariantTotals(tx, p.id);
    } else {
      await tx.q('UPDATE products SET stock_quantity = ? WHERE id = ?', [next, p.id]);
    }
    await tx.q('INSERT INTO inventory_movements (product_id, variant_id, change_qty, quantity_after, reason, note, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [p.id, b.variant_id, change, next, b.reason, b.note || null, req.user.id]);
    await audit(req, 'inventory.adjust', 'product', p.id, { variant_id: b.variant_id, from: current, to: next, reason: b.reason, note: b.note }, tx.q);
    return { from: current, to: next };
  });
  res.json(result);
});

catalogAdminRouter.get('/inventory/movements', requirePermission('products.read'), validateQuery(z.object({
  product_id: z.coerce.number().int().positive().optional(),
  page,
})), async (req, res) => {
  const where = req.q.product_id ? 'WHERE m.product_id = ?' : '';
  const params = req.q.product_id ? [req.q.product_id] : [];
  const limit = 30;
  const [rows, count] = await Promise.all([
    query(
      `SELECT m.*, p.name AS product_name, v.name AS variant_name, o.order_number,
              CONCAT(u.first_name, ' ', u.last_name) AS user_name
         FROM inventory_movements m JOIN products p ON p.id = m.product_id
         LEFT JOIN product_variants v ON v.id = m.variant_id
         LEFT JOIN orders o ON o.id = m.order_id
         LEFT JOIN users u ON u.id = m.user_id
        ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (req.q.page - 1) * limit],
    ),
    one(`SELECT COUNT(*) AS n FROM inventory_movements m ${where}`, params),
  ]);
  res.json({ items: rows, total: Number(count.n), page: req.q.page, pages: Math.ceil(Number(count.n) / limit) });
});
