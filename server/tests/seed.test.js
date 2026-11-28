import { describe, it, expect } from 'vitest';
import { PRODUCTS, CATEGORIES, ATTRIBUTES, PAGES, content, slugify, skuFor } from '../src/db/seed.js';
import { CONTENT_SCHEMAS } from '../src/services/content.js';
import { ROUTINE_STEP_CODES } from '../src/lib/recommend.js';
import { productArtwork } from '../src/db/artwork.js';

describe('seed data integrity', () => {
  it('has unique product slugs and SKUs (including variant SKUs)', () => {
    const slugs = PRODUCTS.map((p) => slugify(p.name));
    expect(new Set(slugs).size).toBe(slugs.length);
    const skus = PRODUCTS.flatMap((p) => [skuFor(p.name), ...(p.variants || []).map((v) => `${skuFor(p.name)}-${v.name.replace(/\D/g, '')}`)]);
    expect(new Set(skus).size).toBe(skus.length);
  });

  it('references only defined categories, attributes and routine steps', () => {
    const cats = new Set(CATEGORIES.map((c) => c.slug));
    const has = (type, v) => ATTRIBUTES[type].some(([value]) => value === v);
    for (const p of PRODUCTS) {
      expect(cats.has(p.cat), p.name).toBe(true);
      for (const v of p.skin || []) expect(has('skin_type', v), `${p.name} ${v}`).toBe(true);
      for (const v of p.hair || []) expect(has('hair_type', v), `${p.name} ${v}`).toBe(true);
      for (const v of p.benefit) expect(has('benefit', v), `${p.name} ${v}`).toBe(true);
      for (const v of p.pref) expect(has('preference', v), `${p.name} ${v}`).toBe(true);
      if (p.step) expect(ROUTINE_STEP_CODES).toContain(p.step);
      if (p.sale) expect(p.sale).toBeLessThan(p.price);
      for (const v of p.variants || []) if (v.sale) expect(v.sale).toBeLessThan(v.price);
    }
  });

  it('covers every essential routine step for each care category', () => {
    for (const [care, steps] of [['skincare', ['cleanse', 'moisturize', 'protect']], ['haircare', ['shampoo', 'condition']], ['bodycare', ['body-cleanse', 'body-moisturize']]]) {
      for (const s of steps) expect(PRODUCTS.some((p) => p.care === care && p.step === s && (p.status || 'published') === 'published'), `${care}/${s}`).toBe(true);
    }
  });

  it('seed content passes the same validation the admin uses', () => {
    const blocks = content([1, 2, 3, 4]);
    for (const [key, data] of Object.entries(blocks)) expect(() => CONTENT_SCHEMAS[key].parse(data), key).not.toThrow();
    expect(PAGES.map((p) => p.slug)).toEqual(expect.arrayContaining(['shipping', 'returns', 'privacy', 'terms']));
  });

  it('generates well-formed, script-free SVG artwork', () => {
    const svg = productArtwork({ name: 'Oat & Honey <Body> Wash', care: 'bodycare', shape: 'bottle', sub: '300 ml' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toMatch(/<script|<Body>/);
    expect(svg).toContain('&amp;');
  });
});
