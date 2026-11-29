import { Router } from 'express';
import { z } from 'zod';
import { query, one, transaction } from '../../db/pool.js';
import { requirePermission } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/common.js';
import { audit } from '../../lib/audit.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { slugify, SLUG_RE } from '../../lib/slug.js';
import { sanitizeRichText } from '../../lib/sanitize.js';
import { intParam, page, dateish } from '../../lib/schemas.js';
import { effectivePrice } from '../../lib/pricing.js';
import { ROUTINE_STEP_CODES } from '../../lib/recommend.js';
import { getSettings } from '../../services/settings.js';

export const productsRouter = Router();

const rupees = z.coerce.number().min(0).max(1_000_000).transform((r) => Math.round(r * 100));
const optRupees = z.preprocess((v) => (v === '' || v == null ? null : v), rupees.nullable());
const optText = (max) => z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(max).nullable());
const url = z.string().trim().max(500).refine((v) => /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), 'Use an uploaded image or an https URL');
const sku = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-_]{1,63}$/, 'SKU may contain letters, numbers, dashes and underscores');

const variantSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(80),
  sku,
  regular_price: rupees,
  sale_price: optRupees,
  stock_quantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
  is_active: z.boolean().default(true),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Enter a product name').max(160),
  slug: z.string().trim().toLowerCase().max(180).regex(SLUG_RE, 'Use lowercase letters, numbers and dashes').optional().or(z.literal('')),
  sku,
  short_description: z.string().trim().max(300).default(''),
  tagline: optText(160),
  badge: optText(30),
  is_combo: z.boolean().default(false),
  combo_items: z.array(z.object({ product_id: z.number().int().positive(), quantity: z.coerce.number().int().min(1).max(20).default(1) })).max(12).default([]),
  ingredient_ids: z.array(z.number().int().positive()).max(20).default([]),
  key_benefits: optText(3000),
  suitable_for: optText(1000),
  faqs: z.array(z.object({ q: z.string().trim().min(1).max(200), a: z.string().trim().min(1).max(1200) })).max(15).default([]),
  description_html: z.string().max(50_000).default(''),
  category_id: z.coerce.number().int().positive('Choose a category'),
  care_category: z.enum(['skincare', 'haircare', 'bodycare']),
  regular_price: rupees.refine((v) => v > 0, 'Price must be greater than zero'),
  sale_price: optRupees,
  sale_starts_at: dateish,
  sale_ends_at: dateish,
  stock_quantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
  low_stock_threshold: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().min(0).max(100_000).nullable()),
  size_label: optText(50),
  status: z.enum(['draft', 'published', 'archived']),
  is_featured: z.boolean().default(false),
  is_bestseller: z.boolean().default(false),
  is_new_arrival: z.boolean().default(false),
  ingredients: optText(5000),
  usage_instructions: optText(3000),
  routine_step: z.preprocess((v) => (v === '' ? null : v), z.enum(ROUTINE_STEP_CODES).nullable().default(null)),
  routine_time: z.preprocess((v) => (v === '' ? null : v), z.enum(['am', 'pm', 'both']).nullable().default(null)),
  images: z.array(z.object({ url, alt: z.string().trim().max(255).default('') })).max(12).default([]),
  variants: z.array(variantSchema).max(12).default([]),
  attribute_option_ids: z.array(z.number().int().positive()).max(60).default([]),
  related_product_ids: z.array(z.number().int().positive()).max(8).default([]),
  seo_title: optText(70),
  seo_description: optText(170),
  canonical_url: z.preprocess((v) => (v === '' ? null : v), z.string().trim().url().max(500).refine((v) => /^https?:\/\//.test(v)).nullable().default(null)),
  og_image_url: z.preprocess((v) => (v === '' ? null : v), url.nullable().default(null)),
}).superRefine((p, ctx) => {
  if (p.sale_price != null && p.sale_price >= p.regular_price) ctx.addIssue({ path: ['sale_price'], code: 'custom', message: 'Sale price must be lower than the regular price' });
  if (p.sale_starts_at && p.sale_ends_at && p.sale_ends_at <= p.sale_starts_at) ctx.addIssue({ path: ['sale_ends_at'], code: 'custom', message: 'Sale end must be after the start' });
  if (p.status === 'published' && !p.images.length) ctx.addIssue({ path: ['images'], code: 'custom', message: 'Add at least one image before publishing' });
  if (p.is_combo && p.status === 'published' && p.combo_items.length < 2) ctx.addIssue({ path: ['combo_items'], code: 'custom', message: 'A combo needs at least two products' });
  if (p.routine_time && !p.routine_step) ctx.addIssue({ path: ['routine_time'], code: 'custom', message: 'Set a routine step first' });
  const skus = new Set([p.sku]);
  p.variants.forEach((v, i) => {
    if (v.sale_price != null && v.sale_price >= v.regular_price) ctx.addIssue({ path: ['variants', i, 'sale_price'], code: 'custom', message: 'Sale price must be lower than the regular price' });
    if (skus.has(v.sku)) ctx.addIssue({ path: ['variants', i, 'sku'], code: 'custom', message: 'SKU must be unique' });
    skus.add(v.sku);
  });
  if (p.status === 'published' && p.variants.length && !p.variants.some((v) => v.is_active)) ctx.addIssue({ path: ['variants'], code: 'custom', message: 'At least one size must be active' });
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  kind: z.enum(['combo', 'single']).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  stock: z.enum(['low', 'out']).optional(),
  sort: z.enum(['updated', 'name', 'price', 'stock', 'created']).default('updated'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page,
  limit: z.coerce.number().int().min(5).max(100).default(20),
});

productsRouter.get('/products', requirePermission('products.read'), validateQuery(listQuery), async (req, res) => {
  const f = req.q;
  const settings = await getSettings();
  const where = ['1=1'];
  const params = [];
  if (f.q) { where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.slug LIKE ?)'); const l = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`; params.push(l, l, l); }
  if (f.status) { where.push('p.status = ?'); params.push(f.status); }
  if (f.kind) where.push(f.kind === 'combo' ? 'p.is_combo = 1' : 'p.is_combo = 0');
  if (f.category_id) { where.push('p.category_id = ?'); params.push(f.category_id); }
  if (f.stock === 'out') where.push('p.stock_quantity <= 0');
  if (f.stock === 'low') { where.push('p.stock_quantity > 0 AND p.stock_quantity <= COALESCE(p.low_stock_threshold, ?)'); params.push(settings.inventory.low_stock_default); }
  const col = { updated: 'p.updated_at', name: 'p.name', price: 'p.regular_price_paise', stock: 'p.stock_quantity', created: 'p.created_at' }[f.sort];
  const dir = f.dir === 'asc' ? 'ASC' : 'DESC';
  const w = where.join(' AND ');
  const [rows, count] = await Promise.all([
    query(
      `SELECT p.id, p.name, p.slug, p.sku, p.status, p.regular_price_paise, p.sale_price_paise, p.sale_starts_at, p.sale_ends_at,
              p.stock_quantity, p.low_stock_threshold, p.has_variants, p.is_featured, p.is_bestseller, p.is_new_arrival, p.is_combo, p.badge, p.units_sold,
              (SELECT COUNT(*) FROM combo_items ci WHERE ci.combo_id = p.id) AS combo_item_count,
              p.updated_at, p.created_at, c.name AS category_name,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
         FROM products p JOIN categories c ON c.id = p.category_id WHERE ${w} ORDER BY ${col} ${dir}, p.id DESC LIMIT ? OFFSET ?`,
      [...params, f.limit, (f.page - 1) * f.limit],
    ),
    one(`SELECT COUNT(*) AS n FROM products p WHERE ${w}`, params),
  ]);
  res.json({
    items: rows.map((r) => ({ ...r, effective_price: effectivePrice(r).price, low_stock_threshold_effective: r.low_stock_threshold ?? settings.inventory.low_stock_default })),
    total: Number(count.n), page: f.page, pages: Math.ceil(Number(count.n) / f.limit),
  });
});

/** Slug availability check for the product form. */
productsRouter.get('/products/slug-check', requirePermission('products.read'), validateQuery(z.object({ slug: z.string().max(180), exclude_id: z.coerce.number().int().optional() })), async (req, res) => {
  const slug = slugify(req.q.slug);
  const taken = await one('SELECT id FROM products WHERE slug = ? AND id <> ?', [slug, req.q.exclude_id || 0]);
  res.json({ slug, available: !taken && SLUG_RE.test(slug), suggestion: taken ? await uniqueSlug(slug, req.q.exclude_id) : slug });
});

async function uniqueSlug(base, excludeId = 0) {
  const root = slugify(base) || 'product';
  for (let i = 1; i < 200; i++) {
    const s = i === 1 ? root : `${root}-${i}`;
    if (!(await one('SELECT id FROM products WHERE slug = ? AND id <> ?', [s, excludeId || 0]))) return s;
  }
  return `${root}-${Date.now()}`;
}

productsRouter.get('/products/:id', requirePermission('products.read'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const p = await one('SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?', [id]);
  if (!p) throw notFound('Product not found.');
  const [images, variants, attrs, related, creator, updater, comboItems, ings] = await Promise.all([
    query('SELECT id, url, alt_text AS alt, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id', [id]),
    query('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order, id', [id]),
    query('SELECT option_id FROM product_attributes WHERE product_id = ?', [id]),
    query('SELECT rp.related_product_id AS id, p.name, p.slug FROM related_products rp JOIN products p ON p.id = rp.related_product_id WHERE rp.product_id = ? ORDER BY rp.sort_order', [id]),
    p.created_by ? one("SELECT CONCAT(first_name, ' ', last_name) AS name FROM users WHERE id = ?", [p.created_by]) : null,
    p.updated_by ? one("SELECT CONCAT(first_name, ' ', last_name) AS name FROM users WHERE id = ?", [p.updated_by]) : null,
    query('SELECT ci.product_id, ci.quantity, p.name, p.regular_price_paise, p.sale_price_paise FROM combo_items ci JOIN products p ON p.id = ci.product_id WHERE ci.combo_id = ? ORDER BY ci.sort_order', [id]),
    query('SELECT ingredient_id FROM product_ingredients WHERE product_id = ? ORDER BY sort_order', [id]),
  ]);
  const faqs = typeof p.faqs === 'string' ? JSON.parse(p.faqs) : p.faqs;
  res.json({ ...p, faqs: faqs || [], images, variants, attribute_option_ids: attrs.map((a) => a.option_id), related, combo_items: comboItems, ingredient_ids: ings.map((i) => i.ingredient_id), created_by_name: creator?.name, updated_by_name: updater?.name });
});

async function assertUnique(tx, p, productId) {
  const slugTaken = await tx.one('SELECT id FROM products WHERE slug = ? AND id <> ?', [p.slug, productId || 0]);
  if (slugTaken) throw conflict('This URL slug is already used by another product.', { field: 'slug' });
  const skuTaken = await tx.one('SELECT id FROM products WHERE sku = ? AND id <> ?', [p.sku, productId || 0]);
  const skuVar = await tx.one('SELECT id FROM product_variants WHERE sku = ? AND product_id <> ?', [p.sku, productId || 0]);
  if (skuTaken || skuVar) throw conflict('This SKU is already in use.', { field: 'sku' });
  for (const v of p.variants) {
    const t = (await tx.one('SELECT id FROM product_variants WHERE sku = ? AND id <> ?', [v.sku, v.id || 0])) || (await tx.one('SELECT id FROM products WHERE sku = ? AND id <> ?', [v.sku, productId || 0]));
    if (t) throw conflict(`Size SKU ${v.sku} is already in use.`, { field: 'variants' });
  }
  const cat = await tx.one("SELECT id FROM categories WHERE id = ? AND status = 'active'", [p.category_id]);
  if (!cat) throw badRequest('Choose an active category.');
  if (p.attribute_option_ids.length) {
    const n = (await tx.one('SELECT COUNT(*) AS n FROM attribute_options WHERE id IN (?)', [p.attribute_option_ids])).n;
    if (Number(n) !== new Set(p.attribute_option_ids).size) throw badRequest('One or more attributes are invalid.');
  }
}

/** Save children (images, attributes, related) — replaced wholesale on every save. */
async function saveChildren(tx, productId, p) {
  await tx.q('DELETE FROM product_images WHERE product_id = ?', [productId]);
  for (const [i, img] of p.images.entries()) await tx.q('INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?)', [productId, img.url, img.alt || p.name, i]);
  await tx.q('DELETE FROM product_attributes WHERE product_id = ?', [productId]);
  for (const oid of new Set(p.attribute_option_ids)) await tx.q('INSERT INTO product_attributes (product_id, option_id) VALUES (?, ?)', [productId, oid]);
  await tx.q('DELETE FROM combo_items WHERE combo_id = ?', [productId]);
  if (p.is_combo) {
    for (const [i, it] of p.combo_items.filter((c) => c.product_id !== productId).entries()) {
      await tx.q('INSERT IGNORE INTO combo_items (combo_id, product_id, quantity, sort_order) SELECT ?, id, ?, ? FROM products WHERE id = ? AND is_combo = 0', [productId, it.quantity, i, it.product_id]);
    }
  }
  await tx.q('DELETE FROM product_ingredients WHERE product_id = ?', [productId]);
  for (const [i, iid] of [...new Set(p.ingredient_ids)].entries()) {
    await tx.q('INSERT IGNORE INTO product_ingredients (product_id, ingredient_id, sort_order) SELECT ?, id, ? FROM ingredients WHERE id = ?', [productId, i, iid]);
  }
  await tx.q('DELETE FROM related_products WHERE product_id = ?', [productId]);
  for (const [i, rid] of [...new Set(p.related_product_ids)].filter((r) => r !== productId).entries()) {
    await tx.q('INSERT IGNORE INTO related_products (product_id, related_product_id, sort_order) SELECT ?, id, ? FROM products WHERE id = ?', [productId, i, rid]);
  }
}

/** Keep product-level price & stock in sync with its variants (cheapest active variant, total stock). */
export async function syncVariantTotals(tx, productId) {
  const p = await tx.one('SELECT has_variants FROM products WHERE id = ?', [productId]);
  if (!p?.has_variants) return;
  const agg = await tx.one(
    `SELECT COALESCE(SUM(CASE WHEN is_active = 1 THEN stock_quantity ELSE 0 END), 0) AS stock FROM product_variants WHERE product_id = ?`,
    [productId],
  );
  const cheapest = await tx.one('SELECT regular_price_paise, sale_price_paise FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY COALESCE(sale_price_paise, regular_price_paise) LIMIT 1', [productId]);
  await tx.q('UPDATE products SET stock_quantity = ?, regular_price_paise = COALESCE(?, regular_price_paise), sale_price_paise = ? WHERE id = ?',
    [Number(agg.stock), cheapest?.regular_price_paise ?? null, cheapest ? cheapest.sale_price_paise : null, productId]);
}

async function saveVariants(tx, req, productId, variants, isCreate) {
  const existing = await tx.q('SELECT id, stock_quantity FROM product_variants WHERE product_id = ?', [productId]);
  const keep = new Set(variants.filter((v) => v.id).map((v) => v.id));
  for (const ex of existing) {
    if (keep.has(ex.id)) continue;
    // Variants that appear in orders are deactivated instead of deleted.
    const used = await tx.one('SELECT id FROM order_items WHERE variant_id = ? LIMIT 1', [ex.id]);
    if (used) await tx.q('UPDATE product_variants SET is_active = 0 WHERE id = ?', [ex.id]);
    else await tx.q('DELETE FROM product_variants WHERE id = ?', [ex.id]);
  }
  for (const [i, v] of variants.entries()) {
    if (v.id) {
      const owned = existing.find((e) => e.id === v.id);
      if (!owned) throw badRequest('Invalid size option.');
      // Stock for existing sizes is changed only through inventory adjustments (audited).
      await tx.q('UPDATE product_variants SET name = ?, sku = ?, regular_price_paise = ?, sale_price_paise = ?, sort_order = ?, is_active = ? WHERE id = ?',
        [v.name, v.sku, v.regular_price, v.sale_price, i, v.is_active ? 1 : 0, v.id]);
    } else {
      const r = await tx.q('INSERT INTO product_variants (product_id, name, sku, regular_price_paise, sale_price_paise, stock_quantity, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [productId, v.name, v.sku, v.regular_price, v.sale_price, v.stock_quantity, i, v.is_active ? 1 : 0]);
      if (v.stock_quantity > 0) {
        await tx.q("INSERT INTO inventory_movements (product_id, variant_id, change_qty, quantity_after, reason, user_id, note) VALUES (?, ?, ?, ?, 'initial', ?, ?)",
          [productId, r.insertId, v.stock_quantity, v.stock_quantity, req.user.id, isCreate ? 'Initial stock' : `New size ${v.name}`]);
      }
    }
  }
}

function productColumns(p, has) {
  return {
    category_id: p.category_id, name: p.name, slug: p.slug, sku: p.sku, short_description: p.short_description,
    tagline: p.tagline, badge: p.badge ? p.badge.toUpperCase() : null, is_combo: p.is_combo ? 1 : 0,
    key_benefits: p.key_benefits, suitable_for: p.suitable_for, faqs: JSON.stringify(p.faqs || []),
    description_html: sanitizeRichText(p.description_html), care_category: p.care_category,
    regular_price_paise: p.regular_price, sale_price_paise: p.sale_price, sale_starts_at: p.sale_starts_at, sale_ends_at: p.sale_ends_at,
    low_stock_threshold: p.low_stock_threshold, has_variants: has ? 1 : 0, size_label: p.size_label, status: p.status,
    is_featured: p.is_featured ? 1 : 0, is_bestseller: p.is_bestseller ? 1 : 0, is_new_arrival: p.is_new_arrival ? 1 : 0,
    ingredients: p.ingredients, usage_instructions: p.usage_instructions, routine_step: p.routine_step, routine_time: p.routine_time,
    seo_title: p.seo_title, seo_description: p.seo_description, canonical_url: p.canonical_url, og_image_url: p.og_image_url,
  };
}

productsRouter.post('/products', requirePermission('products.write'), validateBody(productSchema), async (req, res) => {
  const p = req.body;
  p.slug = p.slug || (await uniqueSlug(p.name));
  const id = await transaction(async (tx) => {
    await assertUnique(tx, p, 0);
    const has = p.variants.length > 0;
    const cols = { ...productColumns(p, has), stock_quantity: has ? 0 : p.stock_quantity, created_by: req.user.id, updated_by: req.user.id };
    if (p.status === 'published') cols.published_at = new Date();
    const keys = Object.keys(cols);
    const r = await tx.q(`INSERT INTO products (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(cols));
    const productId = r.insertId;
    if (!has && p.stock_quantity > 0) {
      await tx.q("INSERT INTO inventory_movements (product_id, change_qty, quantity_after, reason, user_id, note) VALUES (?, ?, ?, 'initial', ?, 'Initial stock')", [productId, p.stock_quantity, p.stock_quantity, req.user.id]);
    }
    await saveVariants(tx, req, productId, p.variants, true);
    await syncVariantTotals(tx, productId);
    await saveChildren(tx, productId, p);
    await audit(req, 'product.create', 'product', productId, { name: p.name, status: p.status }, tx.q);
    return productId;
  });
  res.status(201).json({ id, slug: p.slug });
});

productsRouter.put('/products/:id', requirePermission('products.write'), validateBody(productSchema), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const p = req.body;
  p.slug = p.slug || (await uniqueSlug(p.name, id));
  await transaction(async (tx) => {
    const before = await tx.one('SELECT * FROM products WHERE id = ? FOR UPDATE', [id]);
    if (!before) throw notFound('Product not found.');
    await assertUnique(tx, p, id);
    const has = p.variants.length > 0;
    if (!has && before.has_variants) throw badRequest('Products with sizes must keep at least one size. Deactivate sizes instead, or archive the product.');
    if (has && !before.has_variants && before.stock_quantity > 0) throw badRequest('Set this product’s stock to zero in Inventory before converting it to sizes.');
    const cols = { ...productColumns(p, has), updated_by: req.user.id };
    if (p.status === 'published' && !before.published_at) cols.published_at = new Date();
    if (p.status === 'published' && p.variants.length) {
      // validated above; nothing extra
    }
    await tx.q(`UPDATE products SET ${Object.keys(cols).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(cols), id]);
    await saveVariants(tx, req, id, p.variants, false);
    await syncVariantTotals(tx, id);
    await saveChildren(tx, id, p);
    const changed = Object.keys(cols).filter((k) => k !== 'updated_by' && String(before[k] ?? '') !== String(cols[k] ?? ''));
    await audit(req, before.status !== p.status ? `product.${p.status === 'published' ? 'publish' : 'status'}` : 'product.update', 'product', id, { name: p.name, changed, status: `${before.status}→${p.status}` }, tx.q);
  });
  res.json({ id, slug: p.slug });
});

productsRouter.post('/products/:id/duplicate', requirePermission('products.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const newId = await transaction(async (tx) => {
    const p = await tx.one('SELECT * FROM products WHERE id = ?', [id]);
    if (!p) throw notFound('Product not found.');
    const slug = await uniqueSlug(`${p.slug}-copy`);
    let sku = `${p.sku}-COPY`.slice(0, 60);
    for (let i = 2; await tx.one('SELECT id FROM products WHERE sku = ? UNION SELECT id FROM product_variants WHERE sku = ?', [sku, sku]); i++) sku = `${p.sku}-COPY${i}`.slice(0, 64);
    const { id: _id, created_at, updated_at, published_at, units_sold, rating_avg, rating_count, ...rest } = p;
    void _id; void created_at; void updated_at; void published_at; void units_sold; void rating_avg; void rating_count;
    const cols = { ...rest, faqs: rest.faqs == null ? null : JSON.stringify(rest.faqs), name: `${p.name} (Copy)`.slice(0, 160), slug, sku, status: 'draft', stock_quantity: 0, created_by: req.user.id, updated_by: req.user.id, canonical_url: null };
    const keys = Object.keys(cols);
    const r = await tx.q(`INSERT INTO products (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(cols));
    const nid = r.insertId;
    await tx.q('INSERT INTO product_images (product_id, url, alt_text, sort_order) SELECT ?, url, alt_text, sort_order FROM product_images WHERE product_id = ?', [nid, id]);
    await tx.q('INSERT INTO product_attributes (product_id, option_id) SELECT ?, option_id FROM product_attributes WHERE product_id = ?', [nid, id]);
    await tx.q('INSERT INTO related_products (product_id, related_product_id, sort_order) SELECT ?, related_product_id, sort_order FROM related_products WHERE product_id = ?', [nid, id]);
    await tx.q('INSERT INTO combo_items (combo_id, product_id, quantity, sort_order) SELECT ?, product_id, quantity, sort_order FROM combo_items WHERE combo_id = ?', [nid, id]);
    await tx.q('INSERT INTO product_ingredients (product_id, ingredient_id, sort_order) SELECT ?, ingredient_id, sort_order FROM product_ingredients WHERE product_id = ?', [nid, id]);
    const vs = await tx.q('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order', [id]);
    for (const v of vs) {
      let vsku = `${v.sku}-COPY`.slice(0, 60);
      for (let i = 2; await tx.one('SELECT id FROM products WHERE sku = ? UNION SELECT id FROM product_variants WHERE sku = ?', [vsku, vsku]); i++) vsku = `${v.sku}-COPY${i}`.slice(0, 64);
      await tx.q('INSERT INTO product_variants (product_id, name, sku, regular_price_paise, sale_price_paise, stock_quantity, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 0, ?, ?)', [nid, v.name, vsku, v.regular_price_paise, v.sale_price_paise, v.sort_order, v.is_active]);
    }
    await audit(req, 'product.duplicate', 'product', nid, { from: id }, tx.q);
    return nid;
  });
  res.status(201).json({ id: newId });
});

productsRouter.delete('/products/:id', requirePermission('products.delete'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const p = await one('SELECT id, name FROM products WHERE id = ?', [id]);
  if (!p) throw notFound('Product not found.');
  const ordered = await one('SELECT id FROM order_items WHERE product_id = ? LIMIT 1', [id]);
  if (ordered) throw conflict('This product appears in orders and cannot be deleted. Archive it instead to hide it from the store.');
  await transaction(async (tx) => {
    await tx.q('DELETE FROM products WHERE id = ?', [id]);
    await audit(req, 'product.delete', 'product', id, { name: p.name }, tx.q);
  });
  res.json({ ok: true });
});

productsRouter.post('/products/bulk', requirePermission('products.write'), validateBody(z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
  action: z.enum(['publish', 'unpublish', 'archive', 'feature', 'unfeature']),
})), async (req, res) => {
  const { ids, action } = req.body;
  if (action === 'archive' && !req.user.permissions.has('products.delete')) throw badRequest('Archiving requires the products.delete permission.');
  const skipped = [];
  await transaction(async (tx) => {
    if (action === 'publish') {
      const noImage = await tx.q('SELECT p.id, p.name FROM products p WHERE p.id IN (?) AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)', [ids]);
      skipped.push(...noImage.map((p) => ({ id: p.id, reason: `${p.name} has no image` })));
      const ok = ids.filter((i) => !noImage.some((n) => n.id === i));
      if (ok.length) await tx.q("UPDATE products SET status = 'published', published_at = COALESCE(published_at, UTC_TIMESTAMP()), updated_by = ? WHERE id IN (?)", [req.user.id, ok]);
    } else if (action === 'unpublish') {
      await tx.q("UPDATE products SET status = 'draft', updated_by = ? WHERE id IN (?)", [req.user.id, ids]);
    } else if (action === 'archive') {
      await tx.q("UPDATE products SET status = 'archived', updated_by = ? WHERE id IN (?)", [req.user.id, ids]);
    } else {
      await tx.q('UPDATE products SET is_featured = ?, updated_by = ? WHERE id IN (?)', [action === 'feature' ? 1 : 0, req.user.id, ids]);
    }
    await audit(req, `product.bulk_${action}`, 'product', null, { ids, skipped: skipped.map((s) => s.id) }, tx.q);
  });
  res.json({ ok: true, updated: ids.length - skipped.length, skipped });
});

// ---------- Attribute options ----------
productsRouter.get('/attributes', requirePermission('products.read'), async (_req, res) => {
  res.json({ items: await query('SELECT ao.*, (SELECT COUNT(*) FROM product_attributes pa WHERE pa.option_id = ao.id) AS product_count FROM attribute_options ao ORDER BY type, sort_order, label') });
});

productsRouter.post('/attributes', requirePermission('products.write'), validateBody(z.object({
  type: z.enum(['skin_type', 'hair_type', 'benefit', 'preference']),
  label: z.string().trim().min(2).max(80),
})), async (req, res) => {
  const value = slugify(req.body.label).slice(0, 60);
  if (!value) throw badRequest('Enter a label.');
  const r = await query('INSERT INTO attribute_options (type, value, label, sort_order) VALUES (?, ?, ?, 100)', [req.body.type, value, req.body.label]);
  await audit(req, 'attribute.create', 'attribute', r.insertId, req.body);
  res.status(201).json({ id: r.insertId, type: req.body.type, value, label: req.body.label });
});

productsRouter.delete('/attributes/:id', requirePermission('products.write'), async (req, res) => {
  const id = intParam.parse(req.params.id);
  const used = await one('SELECT COUNT(*) AS n FROM product_attributes WHERE option_id = ?', [id]);
  if (Number(used.n)) throw conflict(`This attribute is used by ${used.n} product(s). Remove it from those products first.`);
  await query('DELETE FROM attribute_options WHERE id = ?', [id]);
  await audit(req, 'attribute.delete', 'attribute', id);
  res.json({ ok: true });
});
