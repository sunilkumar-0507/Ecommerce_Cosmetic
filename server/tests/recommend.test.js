import { describe, it, expect } from 'vitest';
import { recommendProducts, buildRoutine, scoreProduct } from '../src/lib/recommend.js';

let nextId = 1;
const prod = (o) => ({
  id: nextId++, name: o.name || `P${nextId}`, slug: `p-${nextId}`, care_category: 'skincare', price: 50000, in_stock: true,
  routine_step: null, routine_time: null, is_bestseller: false, rating_avg: null, rating_count: 0,
  attrs: { skin_type: [], hair_type: [], benefit: [], preference: [] }, labels: { oily: 'Oily', hydration: 'Hydration', vegan: 'Vegan', 'fragrance-free': 'Fragrance-free', all: 'All skin types' },
  ...o,
  attrs: { skin_type: [], hair_type: [], benefit: [], preference: [], ...(o.attrs || {}) },
});

describe('scoreProduct', () => {
  it('is deterministic and explains matches', () => {
    const p = prod({ attrs: { skin_type: ['oily'], benefit: ['hydration'], preference: ['vegan'] } });
    const a = { category: 'skincare', type: 'oily', benefits: ['hydration'], preferences: ['vegan'] };
    const s1 = scoreProduct(p, a);
    expect(s1).toEqual(scoreProduct(p, a));
    expect(s1.compatible).toBe(true);
    expect(s1.score).toBe(3 + 2 + 1);
    expect(s1.reasons.join(' ')).toMatch(/oily skin/i);
    expect(s1.reasons.join(' ')).toMatch(/hydration/i);
  });
  it('marks products tagged only for other types as incompatible; universal is compatible', () => {
    expect(scoreProduct(prod({ attrs: { skin_type: ['dry'] } }), { category: 'skincare', type: 'oily' }).compatible).toBe(false);
    expect(scoreProduct(prod({ attrs: { skin_type: ['all'] } }), { category: 'skincare', type: 'oily' }).compatible).toBe(true);
  });
});

describe('recommendProducts (finder)', () => {
  const catalogue = [
    prod({ name: 'Cheap match', price: 40000, attrs: { skin_type: ['oily'], benefit: ['hydration'], preference: ['vegan'] } }),
    prod({ name: 'Pricey match', price: 150000, attrs: { skin_type: ['oily'], benefit: ['hydration'], preference: ['vegan'] } }),
    prod({ name: 'Partial', price: 30000, attrs: { skin_type: ['all'], benefit: ['hydration'], preference: [] } }),
    prod({ name: 'Wrong type', price: 30000, attrs: { skin_type: ['dry'], benefit: ['hydration'], preference: ['vegan'] } }),
    prod({ name: 'Out of stock', in_stock: false, attrs: { skin_type: ['oily'], benefit: ['hydration'], preference: ['vegan'] } }),
    prod({ name: 'Haircare', care_category: 'haircare', attrs: { benefit: ['hydration'] } }),
  ];
  const answers = { category: 'skincare', type: 'oily', benefits: ['hydration'], preferences: ['vegan'], budgetMax: 100000 };

  it('never places over-budget products among matches or alternatives', () => {
    const r = recommendProducts(catalogue, answers);
    const inBudget = [...r.matches, ...r.alternatives];
    expect(inBudget.every((x) => x.product.price <= 100000)).toBe(true);
    expect(r.matches.map((m) => m.product.name)).toEqual(['Cheap match']);
    expect(r.overBudget.map((m) => m.product.name)).toEqual(['Pricey match']);
    expect(r.overBudget[0].withinBudget).toBe(false);
    expect(r.overBudget[0].note).toMatch(/Above your budget/);
  });

  it('excludes unavailable, other-category and incompatible products', () => {
    const names = (r) => [...r.matches, ...r.alternatives, ...r.overBudget].map((x) => x.product.name);
    const all = names(recommendProducts(catalogue, answers));
    expect(all).not.toContain('Out of stock');
    expect(all).not.toContain('Haircare');
    expect(all).not.toContain('Wrong type');
  });

  it('labels partial matches as alternatives with an explanation', () => {
    const r = recommendProducts(catalogue, answers);
    const partial = r.alternatives.find((a) => a.product.name === 'Partial');
    expect(partial.note).toMatch(/Closest available/);
    expect(partial.unmet[0]).toMatch(/vegan/i);
  });

  it('returns a helpful message when nothing matches', () => {
    const r = recommendProducts(catalogue, { ...answers, budgetMax: 100 });
    expect(r.matches).toHaveLength(0);
    expect(r.message).toMatch(/budget/);
  });
});

describe('buildRoutine', () => {
  const step = (name, s, price, extra = {}) => prod({ name, routine_step: s, price, routine_time: 'both', attrs: { skin_type: ['all'] }, ...extra });
  const cat = [
    step('Cleanser A', 'cleanse', 60000, { attrs: { skin_type: ['oily'], benefit: ['hydration'] } }),
    step('Cleanser B', 'cleanse', 30000),
    step('Serum A', 'treat', 120000),
    step('Moist A', 'moisturize', 70000),
    step('Moist B', 'moisturize', 40000),
    step('SPF A', 'protect', 80000, { routine_time: 'am' }),
  ];
  const base = { category: 'skincare', type: 'oily', benefits: ['hydration'], preferences: [] };

  it('builds the simple routine from essential steps only', () => {
    const r = buildRoutine(cat, { ...base, complexity: 'simple' });
    expect(r.routine.map((s) => s.step)).toEqual(['cleanse', 'moisturize', 'protect']);
    expect(r.routine[0].selected.product.name).toBe('Cleanser A');
    // Equal scores tie-break to the cheaper product (Moist B).
    expect(r.routine[1].selected.product.name).toBe('Moist B');
    expect(r.totalPaise).toBe(60000 + 40000 + 80000);
  });

  it('includes optional steps in the complete routine and notes missing steps', () => {
    const r = buildRoutine(cat, { ...base, complexity: 'complete' });
    expect(r.routine.find((s) => s.step === 'treat').selected.product.name).toBe('Serum A');
    expect(r.notes.join(' ')).toMatch(/Exfoliate/);
  });

  it('swaps to cheaper products, then drops steps, and never exceeds the budget', () => {
    const swap = buildRoutine(cat, { ...base, complexity: 'simple', budgetMax: 160000 });
    expect(swap.totalPaise).toBeLessThanOrEqual(160000);
    expect(swap.withinBudget).toBe(true);
    expect(swap.routine.filter((s) => s.selected)).toHaveLength(3);

    const drop = buildRoutine(cat, { ...base, complexity: 'complete', budgetMax: 100000 });
    expect(drop.totalPaise).toBeLessThanOrEqual(100000);
    expect(drop.notes[0]).toMatch(/smaller routine/);

    const none = buildRoutine(cat, { ...base, complexity: 'simple', budgetMax: 1000 });
    expect(none.totalPaise).toBe(0);
    expect(none.notes.join(' ')).toMatch(/could not build/);
  });

  it('only groups by AM/PM when every selected product has timing data', () => {
    const timed = buildRoutine(cat, { ...base, complexity: 'simple' });
    expect(timed.schedule.am).toContain('protect');
    expect(timed.schedule.pm).not.toContain('protect');
    const untimed = buildRoutine(cat.map((p) => ({ ...p, routine_time: p.routine_step === 'cleanse' ? null : p.routine_time })), { ...base, complexity: 'simple' });
    expect(untimed.schedule).toBeNull();
  });

  it('offers replacement alternatives per step', () => {
    const r = buildRoutine(cat, { ...base, complexity: 'simple' });
    expect(r.routine[0].alternatives.map((a) => a.product.name)).toContain('Cleanser B');
  });
});
