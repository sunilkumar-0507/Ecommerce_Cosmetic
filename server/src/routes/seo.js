import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { query } from '../db/pool.js';
import { config } from '../config.js';
import { cached } from '../lib/cache.js';
import { getPublicProductBySlug, getPublicCategory, PUBLIC_WHERE } from '../services/catalog.js';
import { getSettings } from '../services/settings.js';
import { getContent } from '../services/content.js';

export const seoRouter = Router();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const abs = (u) => (!u ? null : /^https?:\/\//.test(u) ? u : `${config.publicSiteUrl}${u}`);

/** XML sitemap: published products in active categories, visible categories, and static pages only. */
seoRouter.get('/sitemap.xml', async (_req, res) => {
  const xml = await cached('sitemap', 5 * 60_000, async () => {
    const [products, categories, pages] = await Promise.all([
      query(`SELECT p.slug, p.updated_at, p.canonical_url FROM products p JOIN categories c ON c.id = p.category_id WHERE ${PUBLIC_WHERE} ORDER BY p.id`),
      query("SELECT slug, updated_at FROM categories WHERE status = 'active' AND is_visible = 1"),
      query('SELECT slug, updated_at FROM pages'),
    ]);
    const urls = [
      { loc: '/', priority: '1.0' },
      { loc: '/shop', priority: '0.8' },
      { loc: '/find-your-products', priority: '0.7' },
      { loc: '/build-your-routine', priority: '0.7' },
      ...categories.map((c) => ({ loc: `/collections/${c.slug}`, lastmod: c.updated_at, priority: '0.8' })),
      // Products with an external canonical URL are not listed (the canonical page should be indexed instead).
      ...products.filter((p) => !p.canonical_url).map((p) => ({ loc: `/products/${p.slug}`, lastmod: p.updated_at, priority: '0.9' })),
      ...pages.map((p) => ({ loc: `/pages/${p.slug}`, lastmod: p.updated_at, priority: '0.3' })),
    ];
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${esc(config.publicSiteUrl + u.loc)}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${u.priority}</priority></url>`)
      .join('\n')}\n</urlset>\n`;
  });
  res.type('application/xml').send(xml);
});

seoRouter.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nDisallow: /cart\nAllow: /\n\nSitemap: ${config.publicSiteUrl}/sitemap.xml\n`);
});

/** Product JSON-LD built only from real catalogue data. */
export function productJsonLd(p, storeName) {
  const offers = (p.variants?.length ? p.variants : [p]).map((v) => ({
    '@type': 'Offer',
    priceCurrency: 'INR',
    price: (v.price / 100).toFixed(2),
    availability: v.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    url: `${config.publicSiteUrl}/products/${p.slug}`,
    sku: v.sku,
    ...(v.name && p.variants?.length ? { name: v.name } : {}),
  }));
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.seo?.description || p.short_description,
    sku: p.sku,
    image: (p.images || []).map((i) => abs(i.url)),
    brand: { '@type': 'Brand', name: storeName },
    category: p.category?.name,
    offers: offers.length === 1 ? offers[0] : { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: (Math.min(...offers.map((o) => Number(o.price)))).toFixed(2), highPrice: (Math.max(...offers.map((o) => Number(o.price)))).toFixed(2), offerCount: offers.length, offers },
    // Ratings are included only when real approved reviews exist.
    ...(p.rating_count > 0 && p.rating_avg ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating_avg.toFixed(1), reviewCount: p.rating_count } } : {}),
  };
}

/**
 * In production the server returns the built SPA with page-specific <head> tags
 * so crawlers and link previews get correct metadata without client-side JS.
 */
export function spaHandler(distDir) {
  const indexPath = path.join(distDir, 'index.html');
  return async (req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    if (!fs.existsSync(indexPath)) return next();
    const template = fs.readFileSync(indexPath, 'utf8');
    let storeName = 'Qirevane';
    let meta = { title: 'Qirevane — Thoughtful everyday care', description: 'Thoughtful everyday personal care.', canonical: `${config.publicSiteUrl}${req.path === '/' ? '/' : req.path}`, image: null, jsonLd: null, robots: null, status: 200 };

    // Metadata is best-effort: if the database is unavailable the app shell is still served.
    try {
      const settings = await getSettings();
      storeName = settings.store.name;
      meta = { ...meta, title: `${storeName} — ${settings.store.tagline}`, description: (await getContent()).hero?.subtitle || settings.store.tagline };
      const pm = req.path.match(/^\/products\/([a-z0-9-]+)\/?$/);
      const cm = req.path.match(/^\/collections\/([a-z0-9-]+)\/?$/);
      if (pm) {
        const p = await getPublicProductBySlug(pm[1]);
        if (!p) meta = { ...meta, title: `Product not found — ${storeName}`, robots: 'noindex', status: 404 };
        else meta = {
          ...meta,
          title: p.seo.title || `${p.name} — ${storeName}`,
          description: p.seo.description || p.short_description,
          canonical: p.seo.canonical_url || `${config.publicSiteUrl}/products/${p.slug}`,
          image: abs(p.seo.og_image_url || p.images[0]?.url),
          jsonLd: productJsonLd(p, storeName),
          ogType: 'product',
        };
      } else if (cm) {
        const c = await getPublicCategory(cm[1]);
        if (!c) meta = { ...meta, title: `Collection not found — ${storeName}`, robots: 'noindex', status: 404 };
        else meta = { ...meta, title: c.seo_title || `${c.name} — ${storeName}`, description: c.seo_description || c.description || meta.description, image: abs(c.image_url) };
      }
    } catch (e) {
      console.error('SEO metadata unavailable:', e.message);
    }
    // Private areas are never indexed, independent of database availability.
    if (/^\/(admin|account|checkout|cart|login|register|order)(\/|$)/.test(req.path)) meta.robots = 'noindex';

    const head = [
      `<title>${esc(meta.title)}</title>`,
      `<meta name="description" content="${esc(meta.description)}" />`,
      `<link rel="canonical" href="${esc(meta.canonical)}" />`,
      `<meta property="og:site_name" content="${esc(storeName)}" />`,
      `<meta property="og:title" content="${esc(meta.title)}" />`,
      `<meta property="og:description" content="${esc(meta.description)}" />`,
      `<meta property="og:type" content="${meta.ogType || 'website'}" />`,
      `<meta property="og:url" content="${esc(meta.canonical)}" />`,
      meta.image && `<meta property="og:image" content="${esc(meta.image)}" />`,
      `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}" />`,
      meta.robots && `<meta name="robots" content="${meta.robots}" />`,
      meta.jsonLd && `<script type="application/ld+json" data-seo="product">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`,
    ].filter(Boolean).join('\n    ');

    const html = template.replace(/<title>[\s\S]*?<\/title>/, '').replace('<!--seo-head-->', head);
    res.status(meta.status).type('html').send(html);
  };
}
