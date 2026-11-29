import { z } from 'zod';
import { query } from '../db/pool.js';
import { cached } from '../lib/cache.js';

/** Links may only be site-relative paths or http(s) URLs — never javascript: or data: URLs. */
const href = z.string().trim().max(300).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v) || /^mailto:/i.test(v), 'Use a path starting with / or an http(s) URL');
const imageUrl = z.string().trim().max(500).refine((v) => v === '' || /^\/(?!\/)/.test(v) || /^https:\/\//i.test(v), 'Use an uploaded image or an https URL').default('');
const text = (max) => z.string().trim().max(max).default('');

export const CONTENT_SCHEMAS = {
  announcement: z.object({ enabled: z.boolean(), messages: z.array(z.object({ text: z.string().trim().min(1).max(140), href: href.default('') })).max(5) }),
  disclaimer: z.object({ title: text(60), items: z.array(z.string().trim().min(1).max(300)).max(15) }),
  hero: z.object({
    eyebrow: text(60),
    title: z.string().trim().min(1).max(120),
    subtitle: text(300),
    image_url: imageUrl,
    image_alt: text(160),
    cta_label: z.string().trim().min(1).max(40),
    cta_href: href,
    secondary_cta_label: text(40),
    secondary_cta_href: href.default(''),
  }),
  promo_banners: z.object({
    items: z.array(z.object({
      eyebrow: text(40), title: z.string().trim().min(1).max(100), body: text(240), image_url: imageUrl, image_alt: text(160),
      cta_label: text(40), cta_href: href.default(''), tone: z.enum(['sage', 'clay', 'ivory', 'forest']).default('sage'),
      enabled: z.boolean().default(true),
    })).max(4),
  }),
  featured_categories: z.object({ title: text(80), subtitle: text(200), category_ids: z.array(z.number().int().positive()).max(8) }),
  home_collections: z.object({
    items: z.array(z.object({
      title: z.string().trim().min(1).max(80),
      subtitle: text(200),
      rule: z.discriminatedUnion('type', [
        z.object({ type: z.literal('flag'), value: z.enum(['bestseller', 'new', 'featured', 'sale', 'combo']) }),
        z.object({ type: z.literal('category'), value: z.string().trim().min(1).max(140) }),
      ]),
      limit: z.number().int().min(2).max(16).default(4),
      style: z.enum(['rail', 'grid']).default('rail'),
      enabled: z.boolean().default(true),
    })).max(10),
  }),
  routine_promo: z.object({ eyebrow: text(40), title: z.string().trim().min(1).max(100), body: text(300), cta_label: z.string().trim().min(1).max(40), image_url: imageUrl, image_alt: text(160) }),
  finder_promo: z.object({ eyebrow: text(40), title: z.string().trim().min(1).max(100), body: text(300), cta_label: z.string().trim().min(1).max(40) }),
  benefits: z.object({ title: text(80), items: z.array(z.object({ title: z.string().trim().min(1).max(60), body: text(200), icon: z.enum(['leaf', 'drop', 'shield', 'sparkle', 'recycle', 'flask']).default('leaf') })).max(6) }),
  brand_story: z.object({
    eyebrow: text(40), title: z.string().trim().min(1).max(120), body: text(1200), image_url: imageUrl, image_alt: text(160),
    cta_label: text(40), cta_href: href.default(''),
  }),
  trust: z.object({ items: z.array(z.object({ title: z.string().trim().min(1).max(60), body: text(160), icon: z.enum(['truck', 'return', 'lock', 'chat', 'leaf', 'cash']).default('truck') })).max(4) }),
  testimonials: z.object({ title: text(80), subtitle: text(200), max: z.number().int().min(0).max(12).default(6) }),
  faqs: z.object({ title: text(80), items: z.array(z.object({ q: z.string().trim().min(1).max(200), a: z.string().trim().min(1).max(1200) })).max(20) }),
  newsletter: z.object({ title: text(80), body: text(240) }),
  pledges: z.object({
    eyebrow: text(40), title: text(80),
    items: z.array(z.object({ title: z.string().trim().min(1).max(80), body: text(300), icon: z.enum(['shield', 'leaf', 'flask', 'sparkle', 'drop', 'recycle']).default('shield') })).max(6),
    badges: z.array(z.object({ title: z.string().trim().min(1).max(40), body: text(80) })).max(4).default([]),
  }),
  footer: z.object({
    blurb: text(300),
    columns: z.array(z.object({ title: z.string().trim().min(1).max(40), links: z.array(z.object({ label: z.string().trim().min(1).max(40), href })).max(8) })).max(4),
    socials: z.array(z.object({ network: z.enum(['instagram', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin']), href: z.string().trim().url().max(300) })).max(6),
    legal: text(200),
  }),
};

export const CONTENT_KEYS = Object.keys(CONTENT_SCHEMAS);

export async function getContent() {
  return cached('content', 30_000, async () => {
    const rows = await query('SELECT block_key, data, updated_at FROM content_blocks');
    const out = {};
    for (const r of rows) out[r.block_key] = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    return out;
  });
}

export async function saveContentBlock(key, data, userId) {
  const parsed = CONTENT_SCHEMAS[key].parse(data);
  await query(
    'INSERT INTO content_blocks (block_key, data, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_by = VALUES(updated_by)',
    [key, JSON.stringify(parsed), userId],
  );
  return parsed;
}
