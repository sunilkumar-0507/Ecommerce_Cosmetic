import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { query, one } from '../db/pool.js';
import { cached } from '../lib/cache.js';
import { notFound } from '../lib/errors.js';
import { validateBody, validateQuery } from '../middleware/common.js';
import { csvList, page, rupeesToPaise, email } from '../lib/schemas.js';
import { getSettings, publicSettings } from '../services/settings.js';
import { getContent } from '../services/content.js';
import {
  listProducts, getPublicProductBySlug, listApprovedReviews, getCategoryTree, getPublicCategory,
  loadRecommendationCandidates, recommendationOptions, hydrateProducts, PUBLIC_WHERE,
} from '../services/catalog.js';
import { recommendProducts, buildRoutine } from '../lib/recommend.js';

export const publicRouter = Router();

/** Store-wide data needed on every page: settings, navigation, announcement and footer. */
publicRouter.get('/store', async (_req, res) => {
  const data = await cached('store', 30_000, async () => {
    const [settings, content, categories] = await Promise.all([getSettings(), getContent(), getCategoryTree()]);
    return {
      settings: publicSettings(settings),
      categories,
      announcement: content.announcement || { enabled: false, messages: [] },
      footer: content.footer || null,
      newsletter: content.newsletter || null,
      trust: content.trust || null,
      disclaimer: content.disclaimer || null,
      nav: {
        ingredients: await query('SELECT name, slug FROM ingredients WHERE is_visible = 1 ORDER BY sort_order, name LIMIT 12'),
        combos: await query(`SELECT p.name, p.slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_combo = 1 AND ${PUBLIC_WHERE} ORDER BY p.is_featured DESC, p.units_sold DESC LIMIT 8`),
      },
    };
  });
  res.json(data);
});

/** Homepage sections. Collections are resolved from admin-configured rules, never hard-coded. */
publicRouter.get('/home', async (_req, res) => {
  const data = await cached('home', 30_000, async () => {
    const content = await getContent();
    const collections = [];
    for (const col of content.home_collections?.items || []) {
      if (col.enabled === false) continue;
      const filters = col.rule.type === 'flag'
        ? { flag: col.rule.value, sort: col.rule.value === 'new' ? 'newest' : 'popular' }
        : { category: col.rule.value, sort: 'featured' };
      const r = await listProducts({ ...filters, limit: col.limit, facets: false });
      if (r.items.length) {
        const flagHref = { bestseller: '/best-sellers', new: '/new-launches', sale: '/offers', combo: '/combos', featured: '/all-products' };
        const href = col.rule.type === 'flag' ? flagHref[col.rule.value] || `/shop?flag=${col.rule.value}` : `/collections/${col.rule.value}`;
        collections.push({ title: col.title, subtitle: col.subtitle, href, products: r.items, style: col.style || 'rail' });
      }
    }

    const ids = content.featured_categories?.category_ids || [];
    const featuredCategories = ids.length
      ? (await query("SELECT id, name, slug, description, image_url FROM categories WHERE id IN (?) AND status = 'active' AND is_visible = 1", [ids]))
          .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      : [];

    // Featured testimonials come only from approved reviews; nothing is fabricated.
    const max = content.testimonials?.max ?? 6;
    const reviews = max
      ? await query(
          `SELECT r.id, r.rating, r.title, r.body, r.is_verified_purchase, r.created_at,
                  CONCAT(u.first_name, ' ', LEFT(u.last_name, 1), IF(u.last_name = '', '', '.')) AS author,
                  p.name AS product_name, p.slug AS product_slug
             FROM reviews r JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id
             JOIN categories c ON c.id = p.category_id
            WHERE r.status = 'approved' AND ${PUBLIC_WHERE}
            ORDER BY r.is_featured DESC, r.rating DESC, r.created_at DESC LIMIT ?`,
          [max],
        )
      : [];

    const banners = await activeBanners();
    return {
      banners: { hero: banners.filter((b) => b.placement === 'home_hero'), mid: banners.filter((b) => b.placement === 'home_mid') },
      pledges: content.pledges || null,
      hero: content.hero || null,
      promo_banners: (content.promo_banners?.items || []).filter((b) => b.enabled !== false),
      featured_categories: { title: content.featured_categories?.title, subtitle: content.featured_categories?.subtitle, items: featuredCategories },
      collections,
      routine_promo: content.routine_promo || null,
      finder_promo: content.finder_promo || null,
      benefits: content.benefits || null,
      brand_story: content.brand_story || null,
      trust: content.trust || null,
      testimonials: { title: content.testimonials?.title, subtitle: content.testimonials?.subtitle, items: reviews.map((r) => ({ ...r, is_verified_purchase: !!r.is_verified_purchase })) },
      faqs: content.faqs || null,
    };
  });
  res.json(data);
});

publicRouter.get('/categories', async (_req, res) => {
  res.json({ items: await cached('categories', 30_000, () => getCategoryTree()) });
});

publicRouter.get('/categories/:slug', async (req, res) => {
  const c = await getPublicCategory(req.params.slug);
  if (!c) throw notFound('Category not found.');
  res.json(c);
});

async function activeBanners(placement) {
  return query(
    `SELECT id, placement, eyebrow, title, subtitle, cta_label, href, image_url, mobile_image_url, theme FROM banners
      WHERE is_active = 1 ${placement ? 'AND placement = ?' : ''}
        AND (starts_at IS NULL OR starts_at <= UTC_TIMESTAMP()) AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP())
      ORDER BY sort_order, id`,
    placement ? [placement] : [],
  );
}

publicRouter.get('/banners', validateQuery(z.object({ placement: z.enum(['home_hero', 'home_mid', 'offers']).optional() })), async (req, res) => {
  res.json({ items: await cached(`banners:${req.q.placement || 'all'}`, 30_000, () => activeBanners(req.q.placement)) });
});

// ---------- Ingredients ----------
publicRouter.get('/ingredients', async (_req, res) => {
  const items = await cached('ingredients', 30_000, () => query(
    `SELECT i.id, i.name, i.slug, i.description, i.image_url,
            (SELECT COUNT(*) FROM product_ingredients pi JOIN products p ON p.id = pi.product_id JOIN categories c ON c.id = p.category_id
              WHERE pi.ingredient_id = i.id AND ${PUBLIC_WHERE}) AS product_count
       FROM ingredients i WHERE i.is_visible = 1 ORDER BY i.sort_order, i.name`,
  ));
  res.json({ items: items.map((i) => ({ ...i, product_count: Number(i.product_count) })) });
});

publicRouter.get('/ingredients/:slug', async (req, res) => {
  const i = await one('SELECT id, name, slug, description, image_url FROM ingredients WHERE slug = ? AND is_visible = 1', [req.params.slug]);
  if (!i) throw notFound('Ingredient not found.');
  res.json(i);
});

// ---------- Blog ----------
publicRouter.get('/blog', validateQuery(z.object({ page, limit: z.coerce.number().int().min(1).max(24).default(9) })), async (req, res) => {
  const { page: pg, limit } = req.q;
  const [rows, count] = await Promise.all([
    query(`SELECT id, title, slug, excerpt, cover_image_url, author_name, published_at FROM blog_posts
            WHERE status = 'published' AND published_at <= UTC_TIMESTAMP() ORDER BY published_at DESC LIMIT ? OFFSET ?`, [limit, (pg - 1) * limit]),
    one("SELECT COUNT(*) AS n FROM blog_posts WHERE status = 'published' AND published_at <= UTC_TIMESTAMP()"),
  ]);
  res.json({ items: rows, total: Number(count.n), page: pg, pages: Math.ceil(Number(count.n) / limit) });
});

publicRouter.get('/blog/:slug', async (req, res) => {
  const post = await one("SELECT id, title, slug, excerpt, body_html, cover_image_url, author_name, published_at, updated_at FROM blog_posts WHERE slug = ? AND status = 'published' AND published_at <= UTC_TIMESTAMP()", [req.params.slug]);
  if (!post) throw notFound('Post not found.');
  const more = await query("SELECT title, slug, excerpt, cover_image_url, published_at FROM blog_posts WHERE status = 'published' AND published_at <= UTC_TIMESTAMP() AND id <> ? ORDER BY published_at DESC LIMIT 3", [post.id]);
  res.json({ ...post, more });
});

// ---------- Contact & distributor enquiries ----------
const enquiryLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
publicRouter.post('/enquiries', enquiryLimiter, validateBody(z.object({
  type: z.enum(['contact', 'distributor']),
  name: z.string().trim().min(2, 'Enter your name').max(150),
  email,
  phone: z.string().trim().regex(/^[0-9+\-\s]{0,20}$/, 'Enter a valid phone number').default(''),
  city: z.string().trim().max(100).default(''),
  subject: z.string().trim().max(160).default(''),
  message: z.string().trim().min(5, 'Tell us a little more').max(3000),
})), async (req, res) => {
  const b = req.body;
  await query('INSERT INTO enquiries (type, name, email, phone, city, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?)', [b.type, b.name, b.email, b.phone, b.city, b.subject, b.message]);
  res.status(201).json({ ok: true, message: b.type === 'distributor' ? 'Thank you — our partnerships team will contact you within 2 business days.' : 'Thank you — we will get back to you within one business day.' });
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(140).optional(),
  care: z.enum(['skincare', 'haircare', 'bodycare']).optional(),
  min: rupeesToPaise,
  max: rupeesToPaise,
  benefit: csvList(),
  skin_type: csvList(),
  hair_type: csvList(),
  preference: csvList(),
  flag: z.enum(['featured', 'bestseller', 'new', 'sale', 'combo']).optional(),
  kind: z.enum(['combo', 'single']).optional(),
  ingredient: z.string().trim().max(120).optional(),
  in_stock: z.enum(['1', 'true']).optional().transform(Boolean),
  sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc', 'popular', 'rating', 'name', 'discount']).optional(),
  page,
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

publicRouter.get('/products', validateQuery(listQuery), async (req, res) => {
  res.json(await listProducts(req.q));
});

publicRouter.get('/products/:slug', async (req, res) => {
  const product = await getPublicProductBySlug(req.params.slug);
  if (!product) throw notFound('Product not found.');
  res.json(product);
});

publicRouter.get('/products/:slug/reviews', validateQuery(z.object({ page })), async (req, res) => {
  const p = await one(`SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND ${PUBLIC_WHERE}`, [req.params.slug]);
  if (!p) throw notFound('Product not found.');
  res.json(await listApprovedReviews(p.id, { page: req.q.page }));
});

/** Quick lookups for the header search box. */
publicRouter.get('/search/suggest', validateQuery(z.object({ q: z.string().trim().min(2).max(100) })), async (req, res) => {
  const r = await listProducts({ q: req.q.q, limit: 6, sort: 'popular', facets: false });
  res.json({ items: r.items.map((p) => ({ name: p.name, slug: p.slug, price: p.price, image: p.image, category: p.category.name })), total: r.total });
});

// ---------- Recommendations ----------
const care = z.enum(['skincare', 'haircare', 'bodycare']);
const value = z.string().regex(/^[a-z0-9-]{1,60}$/);
const answersSchema = z.object({
  category: care,
  type: value.optional().nullable().transform((v) => v || undefined),
  benefits: z.array(value).max(6).default([]),
  preferences: z.array(value).max(6).default([]),
  budget_max_rupees: z.number().positive().max(100_000).optional().nullable(),
});

publicRouter.get('/recommendations/options', async (_req, res) => {
  res.json(await cached('rec-options', 30_000, recommendationOptions));
});

const toEngineAnswers = (b) => ({
  category: b.category,
  type: b.type,
  benefits: b.benefits,
  preferences: b.preferences,
  budgetMax: b.budget_max_rupees ? Math.round(b.budget_max_rupees * 100) : undefined,
  complexity: b.complexity,
  limit: b.limit,
});

const stripEngineFields = ({ attrs, labels, ...p }) => { void attrs; void labels; return p; };
const mapResult = (r) => ({ ...r, product: stripEngineFields(r.product) });

publicRouter.post('/recommendations', validateBody(answersSchema.extend({ limit: z.number().int().min(1).max(12).default(6) })), async (req, res) => {
  const candidates = await loadRecommendationCandidates(req.body.category);
  const out = recommendProducts(candidates, toEngineAnswers(req.body));
  res.json({ matches: out.matches.map(mapResult), alternatives: out.alternatives.map(mapResult), over_budget: out.overBudget.map(mapResult), message: out.message });
});

publicRouter.post('/routines', validateBody(answersSchema.extend({ complexity: z.enum(['simple', 'complete']).default('simple') })), async (req, res) => {
  const candidates = await loadRecommendationCandidates(req.body.category);
  const out = buildRoutine(candidates, toEngineAnswers(req.body));
  res.json({
    ...out,
    routine: out.routine.map((st) => ({
      ...st,
      selected: st.selected ? mapResult(st.selected) : null,
      alternatives: st.alternatives.map(mapResult),
    })),
  });
});

// ---------- Newsletter & pages ----------
const newsletterLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
publicRouter.post('/newsletter', newsletterLimiter, validateBody(z.object({ email, source: z.string().max(40).optional() })), async (req, res) => {
  await query(
    "INSERT INTO newsletter_subscribers (email, source) VALUES (?, ?) ON DUPLICATE KEY UPDATE status = 'subscribed'",
    [req.body.email, req.body.source || 'footer'],
  );
  // Same response whether or not the address already existed (no enumeration).
  res.json({ ok: true, message: 'Thank you — you are subscribed.' });
});

publicRouter.get('/pages/:slug', async (req, res) => {
  const p = await one('SELECT slug, title, body_html, seo_description, updated_at FROM pages WHERE slug = ?', [req.params.slug]);
  if (!p) throw notFound('Page not found.');
  res.json(p);
});

/** Product ids → minimal cards (used by the client to refresh stale data). */
publicRouter.get('/products-by-ids', validateQuery(z.object({ ids: csvList(24) })), async (req, res) => {
  const ids = req.q.ids.map(Number).filter(Number.isInteger);
  if (!ids.length) return res.json({ items: [] });
  const rows = await query(`SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id IN (?) AND ${PUBLIC_WHERE}`, [ids]);
  res.json({ items: await hydrateProducts(rows) });
});
