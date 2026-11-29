import { describe, it, expect } from 'vitest';
import { money, slugify, statusLabel } from '../src/lib/format';
import { toQuery } from '../src/api/client';
import { validateCheckout } from '../src/pages/Checkout';
import { validateProduct } from '../src/admin/pages/ProductForm';
import { budgetPresets, toRequest } from '../src/components/finder/Questionnaire';

describe('format helpers', () => {
  it('formats paise as INR', () => {
    expect(money(129900)).toBe('₹1,299');
    expect(money(54950)).toBe('₹549.50');
    expect(money(null)).toBe('—');
  });
  it('slugifies like the server', () => {
    expect(slugify('Oat & Honey Body Wash')).toBe('oat-and-honey-body-wash');
  });
  it('labels statuses', () => { expect(statusLabel('refund_pending')).toBe('Refund pending'); });
  it('builds query strings without empty values', () => {
    expect(toQuery({ q: 'serum', page: 2, empty: '', no: undefined, list: ['a', 'b'], off: false })).toBe('?q=serum&page=2&list=a%2Cb');
  });
});

describe('checkout validation', () => {
  const ok = { email: 'a@b.co', phone: '9876543210', full_name: 'Asha K', line1: '12 Lake Rd', line2: '', city: 'Pune', state: 'Maharashtra', postal_code: '411001', note: '' };
  it('accepts a valid Indian address', () => { expect(validateCheckout(ok)).toEqual({}); });
  it('rejects bad phone, PIN and missing state', () => {
    const e = validateCheckout({ ...ok, phone: '12345', postal_code: '011001', state: '' });
    expect(Object.keys(e).sort()).toEqual(['phone', 'postal_code', 'state']);
  });
});

describe('product form validation', () => {
  const base = {
    name: 'Test Serum', slug: 'test-serum', sku: 'QV-TS-1', short_description: '', description_html: '', category_id: '3', care_category: 'skincare',
    regular_price: '999', sale_price: '', sale_starts_at: '', sale_ends_at: '', stock_quantity: '5', low_stock_threshold: '', size_label: '',
    status: 'draft' as const, is_featured: false, is_bestseller: false, is_new_arrival: false, ingredients: '', usage_instructions: '', routine_step: '', routine_time: '',
    images: [], variants: [], attribute_option_ids: [], related: [], seo_title: '', seo_description: '', canonical_url: '', og_image_url: '',
    tagline: '', badge: '', is_combo: false, combo_items: [], ingredient_ids: [], key_benefits: '', suitable_for: '', faqs: [],
  };
  it('passes a valid draft', () => { expect(validateProduct(base)).toEqual({}); });
  it('requires an image to publish and a sale below the price', () => {
    const e = validateProduct({ ...base, status: 'published', sale_price: '1200' });
    expect(e.images).toBeTruthy();
    expect(e.sale_price).toBeTruthy();
  });
  it('requires at least two products in a published combo and complete FAQs', () => {
    const e = validateProduct({ ...base, status: 'published', images: [{ url: '/a.png', alt: '' }], is_combo: true, combo_items: [{ id: 2, name: 'A', quantity: 1, price: 100 }], faqs: [{ q: 'Q?', a: '' }] });
    expect(e.combo_items).toBeTruthy();
    expect(e['faqs.0']).toBeTruthy();
  });
  it('flags duplicate variant SKUs and bad slugs', () => {
    const e = validateProduct({ ...base, slug: 'Bad Slug', variants: [
      { name: '15 ml', sku: 'QV-TS-1', regular_price: '500', sale_price: '', stock_quantity: '1', is_active: true },
    ] });
    expect(e.slug).toBeTruthy();
    expect(e['variants.0.sku']).toMatch(/unique/);
  });
});

describe('questionnaire helpers', () => {
  it('derives budget presets from the real price range', () => {
    expect(budgetPresets(44900, 129900, false)).toEqual([500, 750, 1000]);
    expect(budgetPresets(44900, 129900, true)[0]).toBe(1000);
  });
  it('maps answers to the API request', () => {
    expect(toRequest({ category: 'skincare', type: null, benefits: ['hydration'], preferences: [], budget: 800, complexity: 'simple' }))
      .toEqual({ category: 'skincare', type: null, benefits: ['hydration'], preferences: [], budget_max_rupees: 800, complexity: 'simple' });
  });
});
