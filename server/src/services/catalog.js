import { query, one } from '../db/pool.js';
import { effectivePrice } from '../lib/pricing.js';
import { getSettings } from './settings.js';

/** Products visible to the public: published and in a non-archived category. */
export const PUBLIC_WHERE = "p.status = 'published' AND c.status = 'active'";

/** SQL for the effective (sale-aware) unit price, used for price filters and sorting. */
export const EFFECTIVE_PRICE_SQL = `(CASE WHEN p.sale_price_paise IS NOT NULL AND p.sale_price_paise < p.regular_price_paise
  AND (p.sale_starts_at IS NULL OR p.sale_starts_at <= UTC_TIMESTAMP())
  AND (p.sale_ends_at IS NULL OR p.sale_ends_at > UTC_TIMESTAMP())
  THEN p.sale_price_paise ELSE p.regular_price_paise END)`;

export const ATTRIBUTE_TYPES = ['skin_type', 'hair_type', 'benefit', 'preference'];
const MAX_QTY_PER_LINE = 10;

const escapeLike = (s) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

const splitLines = (t) => (t ? String(t).split(/\r?\n/).map((l) => l.replace(/^[\s•✓*-]+/, '').trim()).filter(Boolean) : []);
const parseJson = (v) => { if (v == null) return null; if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };

function stockStatus(qty, threshold) {
  if (qty <= 0) return 'out_of_stock';
  if (qty <= threshold) return 'low_stock';
  return 'in_stock';
}

/** Batch-load images, attributes and variants for product rows and map to public DTOs. */
export async function hydrateProducts(rows, { detail = false } = {}) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const settings = await getSettings();
  const [images, attrs, variants] = await Promise.all([
    query('SELECT product_id, url, alt_text, sort_order FROM product_images WHERE product_id IN (?) ORDER BY product_id, sort_order, id', [ids]),
    query(
      `SELECT pa.product_id, ao.type, ao.value, ao.label FROM product_attributes pa
         JOIN attribute_options ao ON ao.id = pa.option_id WHERE pa.product_id IN (?) ORDER BY ao.sort_order, ao.label`,
      [ids],
    ),
    query('SELECT * FROM product_variants WHERE product_id IN (?) AND is_active = 1 ORDER BY product_id, sort_order, id', [ids]),
  ]);
  const group = (list) => list.reduce((m, r) => (m.get(r.product_id)?.push(r) ?? m.set(r.product_id, [r]), m), new Map());
  const imgBy = group(images);
  const attrBy = group(attrs);
  const varBy = group(variants);

  return rows.map((p) => {
    const threshold = p.low_stock_threshold ?? settings.inventory.low_stock_default;
    const imgs = (imgBy.get(p.id) || []).map((i) => ({ url: i.url, alt: i.alt_text || p.name }));
    const attributes = Object.fromEntries(ATTRIBUTE_TYPES.map((t) => [t, []]));
    for (const a of attrBy.get(p.id) || []) attributes[a.type].push({ value: a.value, label: a.label });

    const vs = p.has_variants
      ? (varBy.get(p.id) || []).map((v) => {
          const pr = effectivePrice({ ...v, sale_starts_at: p.sale_starts_at, sale_ends_at: p.sale_ends_at });
          return {
            id: v.id,
            name: v.name,
            sku: v.sku,
            price: pr.price,
            compare_at: pr.compareAt,
            discount_percent: pr.discountPercent,
            in_stock: v.stock_quantity > 0,
            stock_status: stockStatus(v.stock_quantity, threshold),
            max_qty: Math.min(Math.max(v.stock_quantity, 0), MAX_QTY_PER_LINE),
          };
        })
      : [];

    let price;
    let qty;
    if (p.has_variants && vs.length) {
      const cheapest = [...vs].sort((a, b) => a.price - b.price)[0];
      price = { price: cheapest.price, compareAt: cheapest.compare_at, discountPercent: cheapest.discount_percent };
      qty = (varBy.get(p.id) || []).reduce((s, v) => s + Math.max(v.stock_quantity, 0), 0);
    } else {
      price = effectivePrice(p);
      qty = p.has_variants ? 0 : p.stock_quantity;
    }

    const dto = {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      short_description: p.short_description,
      tagline: p.tagline || null,
      badge: p.badge || null,
      is_combo: !!p.is_combo,
      care_category: p.care_category,
      category: { id: p.category_id, name: p.category_name, slug: p.category_slug },
      price: price.price,
      compare_at: price.compareAt,
      discount_percent: price.discountPercent,
      price_from: p.has_variants && new Set(vs.map((v) => v.price)).size > 1,
      in_stock: qty > 0,
      stock_status: stockStatus(qty, threshold),
      max_qty: Math.min(Math.max(qty, 0), MAX_QTY_PER_LINE),
      size_label: p.size_label,
      image: imgs[0] || null,
      images: detail ? imgs : imgs.slice(0, 2),
      has_variants: !!p.has_variants,
      variants: vs,
      attributes,
      flags: { featured: !!p.is_featured, bestseller: !!p.is_bestseller, new_arrival: !!p.is_new_arrival, combo: !!p.is_combo },
      rating_avg: p.rating_avg == null ? null : Number(p.rating_avg),
      rating_count: p.rating_count,
      routine_step: p.routine_step,
      routine_time: p.routine_time,
    };
    if (detail) {
      Object.assign(dto, {
        description_html: p.description_html || '',
        ingredients: p.ingredients,
        usage_instructions: p.usage_instructions,
        key_benefits: splitLines(p.key_benefits),
        suitable_for: p.suitable_for || null,
        faqs: parseJson(p.faqs) || [],
        seo: { title: p.seo_title, description: p.seo_description, canonical_url: p.canonical_url, og_image_url: p.og_image_url },
        category_care: p.care_category,
        updated_at: p.updated_at,
      });
    }
    return dto;
  });
}

const BASE_SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug
  FROM products p JOIN categories c ON c.id = p.category_id`;

/** Resolve a category slug into its id plus all descendant ids. */
async function categoryIdsForSlug(slug) {
  const cats = await query("SELECT id, parent_id, slug FROM categories WHERE status = 'active'");
  const root = cats.find((c) => c.slug === slug);
  if (!root) return null;
  const ids = [root.id];
  for (let i = 0; i < ids.length; i++) for (const c of cats) if (c.parent_id === ids[i]) ids.push(c.id);
  return ids;
}

/**
 * Server-side filtered, sorted and paginated product listing.
 * f: { q, category, care, min, max (paise), benefit[], skin_type[], hair_type[], preference[], flag, in_stock, sort, page, limit, exclude_ids }
 */
export async function listProducts(f) {
  const where = [PUBLIC_WHERE];
  const params = [];

  if (f.category) {
    const ids = await categoryIdsForSlug(f.category);
    if (!ids) return { items: [], total: 0, page: 1, pages: 0, limit: f.limit, facets: emptyFacets() };
    where.push('p.category_id IN (?)');
    params.push(ids);
  }
  if (f.care) { where.push('p.care_category = ?'); params.push(f.care); }
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    where.push(`(p.name LIKE ? OR p.short_description LIKE ? OR p.ingredients LIKE ? OR c.name LIKE ?
      OR EXISTS (SELECT 1 FROM product_attributes pa JOIN attribute_options ao ON ao.id = pa.option_id
                  WHERE pa.product_id = p.id AND ao.label LIKE ?))`);
    params.push(like, like, like, like, like);
  }
  const baseWhere = [...where];
  const baseParams = [...params];

  if (f.min != null) { where.push(`${EFFECTIVE_PRICE_SQL} >= ?`); params.push(f.min); }
  if (f.max != null) { where.push(`${EFFECTIVE_PRICE_SQL} <= ?`); params.push(f.max); }
  for (const t of ATTRIBUTE_TYPES) {
    if (f[t]?.length) {
      where.push(`EXISTS (SELECT 1 FROM product_attributes pa JOIN attribute_options ao ON ao.id = pa.option_id
                   WHERE pa.product_id = p.id AND ao.type = ? AND ao.value IN (?))`);
      params.push(t, f[t]);
    }
  }
  if (f.flag === 'featured') where.push('p.is_featured = 1');
  if (f.flag === 'bestseller') where.push('p.is_bestseller = 1');
  if (f.flag === 'new') where.push('p.is_new_arrival = 1');
  if (f.flag === 'sale') where.push(`${EFFECTIVE_PRICE_SQL} < p.regular_price_paise`);
  if (f.flag === 'combo') where.push('p.is_combo = 1');
  if (f.kind === 'combo') where.push('p.is_combo = 1');
  if (f.kind === 'single') where.push('p.is_combo = 0');
  if (f.ingredient) {
    where.push('EXISTS (SELECT 1 FROM product_ingredients pi JOIN ingredients i ON i.id = pi.ingredient_id WHERE pi.product_id = p.id AND i.slug = ?)');
    params.push(f.ingredient);
  }
  if (f.in_stock) where.push('p.stock_quantity > 0');
  if (f.exclude_ids?.length) { where.push('p.id NOT IN (?)'); params.push(f.exclude_ids); }

  const orderBy = {
    newest: 'p.published_at DESC, p.id DESC',
    price_asc: `${EFFECTIVE_PRICE_SQL} ASC, p.id`,
    price_desc: `${EFFECTIVE_PRICE_SQL} DESC, p.id`,
    popular: 'p.units_sold DESC, p.rating_count DESC, p.id DESC',
    rating: 'p.rating_avg IS NULL, p.rating_avg DESC, p.rating_count DESC',
    name: 'p.name ASC',
    discount: `(p.regular_price_paise - ${EFFECTIVE_PRICE_SQL}) / p.regular_price_paise DESC, p.id DESC`,
    featured: 'p.is_featured DESC, p.is_bestseller DESC, p.published_at DESC',
  }[f.sort || 'featured'] || 'p.is_featured DESC, p.published_at DESC';

  const limit = Math.min(Math.max(f.limit || 12, 1), 48);
  const page = Math.max(f.page || 1, 1);
  const whereSql = where.join(' AND ');

  const [countRow, rows, facets] = await Promise.all([
    one(`SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`, params),
    query(`${BASE_SELECT} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]),
    f.facets === false ? emptyFacets() : loadFacets(baseWhere.join(' AND '), baseParams),
  ]);
  const total = Number(countRow.n);
  return { items: await hydrateProducts(rows), total, page, pages: Math.ceil(total / limit), limit, facets };
}

const emptyFacets = () => ({ ...Object.fromEntries(ATTRIBUTE_TYPES.map((t) => [t, []])), price: { min: 0, max: 0 } });

/** Attribute options and price range present in the current (category / search) result set. */
async function loadFacets(whereSql, params) {
  const [opts, range] = await Promise.all([
    query(
      `SELECT ao.type, ao.value, ao.label, COUNT(DISTINCT p.id) AS count
         FROM products p JOIN categories c ON c.id = p.category_id
         JOIN product_attributes pa ON pa.product_id = p.id
         JOIN attribute_options ao ON ao.id = pa.option_id
        WHERE ${whereSql}
        GROUP BY ao.id, ao.type, ao.value, ao.label, ao.sort_order
        ORDER BY ao.sort_order, ao.label`,
      params,
    ),
    one(`SELECT MIN(${EFFECTIVE_PRICE_SQL}) AS min, MAX(${EFFECTIVE_PRICE_SQL}) AS max FROM products p JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`, params),
  ]);
  const facets = emptyFacets();
  for (const o of opts) facets[o.type].push({ value: o.value, label: o.label, count: Number(o.count) });
  facets.price = { min: Number(range?.min || 0), max: Number(range?.max || 0) };
  return facets;
}

export async function getPublicProductBySlug(slug) {
  const row = await one(`${BASE_SELECT} WHERE p.slug = ? AND ${PUBLIC_WHERE}`, [slug]);
  if (!row) return null;
  const [product] = await hydrateProducts([row], { detail: true });

  // Related: curated first, then same-category bestsellers.
  const curated = await query(
    `${BASE_SELECT} JOIN related_products rp ON rp.related_product_id = p.id
      WHERE rp.product_id = ? AND ${PUBLIC_WHERE} ORDER BY rp.sort_order LIMIT 4`,
    [row.id],
  );
  let related = curated;
  if (related.length < 4) {
    const exclude = [row.id, ...related.map((r) => r.id)];
    const more = await query(
      `${BASE_SELECT} WHERE ${PUBLIC_WHERE} AND p.care_category = ? AND p.id NOT IN (?)
        ORDER BY (p.category_id = ?) DESC, p.is_bestseller DESC, p.units_sold DESC LIMIT ?`,
      [row.care_category, exclude, row.category_id, 4 - related.length],
    );
    related = [...related, ...more];
  }
  product.related = await hydrateProducts(related);

  const [comboRows, ingRows, partOf] = await Promise.all([
    row.is_combo
      ? query(
          `SELECT p.id, p.name, p.slug, p.short_description, ci.quantity,
                  (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
             FROM combo_items ci JOIN products p ON p.id = ci.product_id
            WHERE ci.combo_id = ? ORDER BY ci.sort_order, p.name`,
          [row.id],
        )
      : [],
    query(
      `SELECT i.name, i.slug, i.description, i.image_url FROM product_ingredients pi JOIN ingredients i ON i.id = pi.ingredient_id
        WHERE pi.product_id = ? AND i.is_visible = 1 ORDER BY pi.sort_order, i.name`,
      [row.id],
    ),
    // Combos that include this product ("Also available in").
    query(
      `${BASE_SELECT} JOIN combo_items ci ON ci.combo_id = p.id WHERE ci.product_id = ? AND ${PUBLIC_WHERE} ORDER BY p.units_sold DESC LIMIT 4`,
      [row.id],
    ),
  ]);
  product.combo_items = comboRows.map((c) => ({ id: c.id, name: c.name, slug: c.slug, short_description: c.short_description, quantity: c.quantity, image_url: c.image_url }));
  product.key_ingredients = ingRows;
  product.in_combos = await hydrateProducts(partOf);
  return product;
}

export async function listApprovedReviews(productId, { page = 1, limit = 10 } = {}) {
  const offset = (Math.max(page, 1) - 1) * limit;
  const [rows, count, dist] = await Promise.all([
    query(
      `SELECT r.id, r.rating, r.title, r.body, r.is_verified_purchase, r.created_at,
              CONCAT(u.first_name, ' ', LEFT(u.last_name, 1), IF(u.last_name = '', '', '.')) AS author
         FROM reviews r JOIN users u ON u.id = r.user_id
        WHERE r.product_id = ? AND r.status = 'approved'
        ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
      [productId, limit, offset],
    ),
    one("SELECT COUNT(*) AS n FROM reviews WHERE product_id = ? AND status = 'approved'", [productId]),
    query("SELECT rating, COUNT(*) AS n FROM reviews WHERE product_id = ? AND status = 'approved' GROUP BY rating", [productId]),
  ]);
  return {
    items: rows.map((r) => ({ ...r, is_verified_purchase: !!r.is_verified_purchase, author: r.author.trim() })),
    total: Number(count.n),
    distribution: Object.fromEntries([5, 4, 3, 2, 1].map((s) => [s, Number(dist.find((d) => d.rating === s)?.n || 0)])),
  };
}

/** Published, in-stock candidates for the recommendation engine, with attribute values and labels. */
export async function loadRecommendationCandidates(category) {
  const rows = await query(`${BASE_SELECT} WHERE ${PUBLIC_WHERE} AND p.care_category = ? AND p.stock_quantity > 0`, [category]);
  const products = await hydrateProducts(rows);
  return products.map((p) => {
    const labels = {};
    const attrs = {};
    for (const [type, list] of Object.entries(p.attributes)) {
      attrs[type] = list.map((a) => a.value);
      for (const a of list) labels[a.value] = a.label;
    }
    return { ...p, attrs, labels, is_bestseller: p.flags.bestseller };
  });
}

/** Questionnaire options derived from attributes actually used by published products. */
export async function recommendationOptions() {
  const rows = await query(
    `SELECT p.care_category, ao.type, ao.value, ao.label, COUNT(DISTINCT p.id) AS n,
            MIN(${EFFECTIVE_PRICE_SQL}) AS min_price
       FROM products p JOIN categories c ON c.id = p.category_id
       JOIN product_attributes pa ON pa.product_id = p.id
       JOIN attribute_options ao ON ao.id = pa.option_id
      WHERE ${PUBLIC_WHERE} AND p.stock_quantity > 0
      GROUP BY p.care_category, ao.id, ao.type, ao.value, ao.label, ao.sort_order
      ORDER BY ao.sort_order, ao.label`,
  );
  const prices = await query(
    `SELECT p.care_category, MIN(${EFFECTIVE_PRICE_SQL}) AS min, MAX(${EFFECTIVE_PRICE_SQL}) AS max, COUNT(*) AS n
       FROM products p JOIN categories c ON c.id = p.category_id
      WHERE ${PUBLIC_WHERE} AND p.stock_quantity > 0 GROUP BY p.care_category`,
  );
  const out = {};
  for (const pr of prices) {
    out[pr.care_category] = { product_count: Number(pr.n), price: { min: Number(pr.min), max: Number(pr.max) }, skin_type: [], hair_type: [], benefit: [], preference: [] };
  }
  for (const r of rows) out[r.care_category]?.[r.type].push({ value: r.value, label: r.label, count: Number(r.n) });
  return out;
}

export async function getCategoryTree({ includeHidden = false } = {}) {
  const rows = await query(
    `SELECT c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.sort_order, c.is_visible,
            (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.status = 'published') AS product_count
       FROM categories c WHERE c.status = 'active' ${includeHidden ? '' : 'AND c.is_visible = 1'}
      ORDER BY c.sort_order, c.name`,
  );
  const byId = new Map(rows.map((r) => [r.id, { ...r, is_visible: !!r.is_visible, product_count: Number(r.product_count), children: [] }]));
  const roots = [];
  for (const c of byId.values()) {
    if (c.parent_id && byId.has(c.parent_id)) byId.get(c.parent_id).children.push(c);
    else if (!c.parent_id) roots.push(c);
  }
  return roots;
}

export async function getPublicCategory(slug) {
  const c = await one(
    "SELECT id, parent_id, name, slug, description, image_url, seo_title, seo_description FROM categories WHERE slug = ? AND status = 'active' AND is_visible = 1",
    [slug],
  );
  if (!c) return null;
  const [children, parent] = await Promise.all([
    query("SELECT name, slug FROM categories WHERE parent_id = ? AND status = 'active' AND is_visible = 1 ORDER BY sort_order, name", [c.id]),
    c.parent_id ? one('SELECT name, slug FROM categories WHERE id = ?', [c.parent_id]) : null,
  ]);
  return { ...c, children, parent };
}
