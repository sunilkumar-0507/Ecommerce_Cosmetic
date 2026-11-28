import { describe, it, expect } from 'vitest';
import { effectivePrice, computeTotals, isSaleActive } from '../src/lib/pricing.js';
import { evaluateCoupon } from '../src/lib/coupons.js';
import { canTransition, paymentStatusAfterCancel } from '../src/lib/orderStatus.js';
import { slugify, SLUG_RE } from '../src/lib/slug.js';
import { sanitizeRichText, stripHtml } from '../src/lib/sanitize.js';
import { buildCartView } from '../src/services/cart.js';
import { DEFAULT_SETTINGS, settingsSchema } from '../src/services/settings.js';
import { CONTENT_SCHEMAS } from '../src/services/content.js';
import { PERMISSIONS, ROLES } from '../src/lib/permissions.js';

const now = new Date('2026-06-01T12:00:00Z');

describe('pricing', () => {
  it('uses the sale price only inside its schedule', () => {
    const p = { regular_price_paise: 100000, sale_price_paise: 80000, sale_starts_at: '2026-05-01T00:00:00Z', sale_ends_at: '2026-07-01T00:00:00Z' };
    expect(effectivePrice(p, now)).toEqual({ price: 80000, compareAt: 100000, discountPercent: 20 });
    expect(effectivePrice({ ...p, sale_ends_at: '2026-05-31T00:00:00Z' }, now).price).toBe(100000);
    expect(effectivePrice({ ...p, sale_starts_at: '2026-06-02T00:00:00Z' }, now).compareAt).toBeNull();
  });

  it('ignores invalid sale prices (not lower than regular)', () => {
    expect(isSaleActive({ regular: 500, sale: 500 })).toBe(false);
    expect(effectivePrice({ regular_price_paise: 500, sale_price_paise: 900 }).price).toBe(500);
  });

  it('applies free shipping threshold after discount and reports inclusive GST', () => {
    const s = DEFAULT_SETTINGS;
    const t = computeTotals({ subtotal: 100000, discount: 0, shippingMethod: 'standard', settings: s });
    expect(t.shipping).toBe(0);
    expect(t.total).toBe(100000);
    expect(t.tax).toBe(Math.round(100000 - 100000 / 1.18));
    const t2 = computeTotals({ subtotal: 100000, discount: 5000, shippingMethod: 'standard', settings: s });
    expect(t2.shipping).toBe(7900); // 950 < 999 threshold
    expect(t2.total).toBe(95000 + 7900);
  });

  it('adds exclusive tax on top', () => {
    const s = { ...DEFAULT_SETTINGS, tax: { enabled: true, rate_percent: 10, inclusive: false } };
    const t = computeTotals({ subtotal: 10000, discount: 0, shippingMethod: 'express', settings: s });
    expect(t.tax).toBe(1000);
    expect(t.total).toBe(10000 + 1000 + 14900);
  });

  it('rejects unknown or disabled shipping methods', () => {
    expect(() => computeTotals({ subtotal: 1, shippingMethod: 'drone', settings: DEFAULT_SETTINGS })).toThrow();
  });
});

describe('coupons', () => {
  const base = { is_active: 1, discount_type: 'percent', discount_value: 10, max_discount_paise: 30000, min_order_paise: 99900, usage_limit: null, per_customer_limit: 1, used_count: 0, applies_to: 'all' };
  const lines = [{ productId: 1, categoryId: 5, lineTotal: 150000 }, { productId: 2, categoryId: 6, lineTotal: 50000 }];

  it('calculates a capped percentage discount', () => {
    expect(evaluateCoupon(base, lines, { subtotal: 200000, now })).toMatchObject({ ok: true, discount: 20000 });
    expect(evaluateCoupon({ ...base, discount_value: 50 }, lines, { subtotal: 200000, now }).discount).toBe(30000);
  });

  it('enforces minimum order, expiry, usage and per-customer limits', () => {
    expect(evaluateCoupon(base, lines, { subtotal: 50000, now }).ok).toBe(false);
    expect(evaluateCoupon({ ...base, expires_at: '2026-05-01' }, lines, { subtotal: 200000, now }).error).toMatch(/expired/);
    expect(evaluateCoupon({ ...base, starts_at: '2026-07-01' }, lines, { subtotal: 200000, now }).error).toMatch(/not active/);
    expect(evaluateCoupon({ ...base, usage_limit: 5, used_count: 5 }, lines, { subtotal: 200000, now }).ok).toBe(false);
    expect(evaluateCoupon(base, lines, { subtotal: 200000, now, customerUses: 1 }).ok).toBe(false);
    expect(evaluateCoupon({ ...base, is_active: 0 }, lines, { subtotal: 200000, now }).ok).toBe(false);
    expect(evaluateCoupon(null, lines, { subtotal: 200000, now }).ok).toBe(false);
  });

  it('scopes discounts to categories or products, never exceeding eligible value', () => {
    const fixed = { ...base, discount_type: 'fixed', discount_value: 80000, min_order_paise: 0, per_customer_limit: null, applies_to: 'categories' };
    expect(evaluateCoupon(fixed, lines, { subtotal: 200000, now, scopeCategoryIds: new Set([6]) })).toMatchObject({ ok: true, discount: 50000 });
    expect(evaluateCoupon({ ...fixed, applies_to: 'products' }, lines, { subtotal: 200000, now, scopeProductIds: new Set([9]) }).ok).toBe(false);
  });
});

describe('order status rules', () => {
  it('only permits valid fulfillment transitions', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true);
    expect(canTransition('processing', 'shipped')).toBe(true);
    expect(canTransition('shipped', 'cancelled')).toBe(false);
    expect(canTransition('delivered', 'pending')).toBe(false);
    expect(canTransition('cancelled', 'confirmed')).toBe(false);
    expect(canTransition('pending', 'delivered')).toBe(false);
  });
  it('never marks a cancelled paid order as refunded automatically', () => {
    expect(paymentStatusAfterCancel('paid')).toBe('refund_pending');
    expect(paymentStatusAfterCancel('pending')).toBe('void');
  });
});

describe('slug & sanitisation', () => {
  it('creates valid slugs', () => {
    expect(slugify('Oat & Honey Body Wash!')).toBe('oat-and-honey-body-wash');
    expect(slugify('Crème Brûlée  ')).toBe('creme-brulee');
    expect(SLUG_RE.test('a--b')).toBe(false);
  });
  it('strips executable HTML from rich text', () => {
    const out = sanitizeRichText('<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a></p>');
    expect(out).not.toMatch(/script|onerror|onclick|javascript:|<img/);
    expect(out).toContain('<p>Hi');
    expect(stripHtml('<b>bold</b> text')).toBe('bold text');
  });
});

describe('cart view pricing', () => {
  const row = (o) => ({
    id: 1, quantity: 2, variant_id: null, product_id: 10, name: 'A', slug: 'a', status: 'published', category_id: 1, has_variants: 0,
    stock_quantity: 5, regular_price_paise: 50000, sale_price_paise: null, category_status: 'active', sku: 'A1', ...o,
  });
  it('recalculates totals from database prices and excludes problem lines', () => {
    const v = buildCartView(1, [row(), row({ id: 2, product_id: 11, stock_quantity: 0 }), row({ id: 3, product_id: 12, status: 'draft' }), row({ id: 4, product_id: 13, quantity: 9 })], now);
    expect(v.subtotal).toBe(100000);
    expect(v.item_count).toBe(2);
    expect(v.items.map((i) => i.issue)).toEqual([null, 'Out of stock', 'No longer available', 'Only 5 available']);
    expect(v.has_issues).toBe(true);
  });
  it('prices variants from the variant row with the parent sale schedule', () => {
    const v = buildCartView(1, [row({ variant_id: 3, has_variants: 1, v_regular: 120000, v_sale: 100000, v_stock: 3, v_active: 1, variant_name: '30 ml', variant_sku: 'A1-30' })], now);
    expect(v.items[0]).toMatchObject({ unit_price: 100000, compare_at: 120000, line_total: 200000, issue: null, sku: 'A1-30' });
  });
});

describe('configuration integrity', () => {
  it('default settings satisfy the settings schema', () => {
    expect(() => settingsSchema.parse(DEFAULT_SETTINGS)).not.toThrow();
  });
  it('content schemas reject script URLs', () => {
    expect(() => CONTENT_SCHEMAS.hero.parse({ title: 'x', cta_label: 'Go', cta_href: 'javascript:alert(1)' })).toThrow();
    expect(() => CONTENT_SCHEMAS.hero.parse({ title: 'x', cta_label: 'Go', cta_href: '//evil.example' })).toThrow();
    expect(CONTENT_SCHEMAS.hero.parse({ title: 'x', cta_label: 'Go', cta_href: '/shop' }).cta_href).toBe('/shop');
  });
  it('every role references known permissions and super admin has all', () => {
    for (const r of Object.values(ROLES)) for (const p of r.permissions) expect(PERMISSIONS).toHaveProperty(p);
    expect(ROLES.super_admin.permissions.length).toBe(Object.keys(PERMISSIONS).length);
    expect(ROLES.content_manager.permissions).not.toContain('users.manage');
    expect(ROLES.order_manager.permissions).not.toContain('products.write');
  });
});
