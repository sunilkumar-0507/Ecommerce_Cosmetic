/**
 * Deterministic, explainable recommendation engine shared by the Product Finder
 * and the Care Routine Builder. Pure functions: the caller loads candidate
 * products (published + purchasable) from MySQL and passes them in.
 *
 * Candidate shape:
 * { id, name, slug, care_category, price, in_stock, routine_step, routine_time,
 *   is_bestseller, rating_avg, rating_count,
 *   attrs: { skin_type: string[], hair_type: string[], benefit: string[], preference: string[] },
 *   labels: { [value]: label } }
 *
 * Answers shape:
 * { category: 'skincare'|'haircare'|'bodycare', type?: string, benefits?: string[],
 *   preferences?: string[], budgetMax?: number (paise), complexity?: 'simple'|'complete', limit?: number }
 */

export const WEIGHTS = Object.freeze({
  typeExact: 3,
  typeUniversal: 1.5,
  benefit: 2,
  preference: 1,
  missingPreference: -2,
  bestseller: 0.5,
  ratingPerStarAbove3: 0.25,
});

/** Which attribute type a category's "type" question uses. */
export const TYPE_ATTRIBUTE = { skincare: 'skin_type', haircare: 'hair_type', bodycare: 'skin_type' };
/** Tag value meaning "suitable for all types". */
export const UNIVERSAL_TYPE = 'all';

const rupees = (p) => `₹${(p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/**
 * Score a single product against the answers.
 * Returns { compatible, score, reasons, unmet, matchedBenefits, matchedPreferences }.
 */
export function scoreProduct(product, answers) {
  const labels = product.labels || {};
  const label = (v) => labels[v] || v;
  const reasons = [];
  const unmet = [];
  let score = 0;

  const typeAttr = TYPE_ATTRIBUTE[answers.category];
  const productTypes = product.attrs?.[typeAttr] || [];
  let compatible = true;
  if (answers.type) {
    if (productTypes.includes(answers.type)) {
      score += WEIGHTS.typeExact;
      reasons.push(`Made for ${label(answers.type).toLowerCase()} ${typeAttr === 'hair_type' ? 'hair' : 'skin'}`);
    } else if (productTypes.includes(UNIVERSAL_TYPE)) {
      score += WEIGHTS.typeUniversal;
      reasons.push(`Suitable for all ${typeAttr === 'hair_type' ? 'hair' : 'skin'} types`);
    } else if (productTypes.length > 0) {
      // Product is explicitly tagged for other types only.
      compatible = false;
    }
  }

  const benefits = answers.benefits || [];
  const matchedBenefits = benefits.filter((b) => product.attrs?.benefit?.includes(b));
  score += matchedBenefits.length * WEIGHTS.benefit;
  if (matchedBenefits.length) reasons.push(`Targets ${matchedBenefits.map((b) => label(b).toLowerCase()).join(', ')}`);

  const prefs = answers.preferences || [];
  const matchedPreferences = prefs.filter((p) => product.attrs?.preference?.includes(p));
  score += matchedPreferences.length * WEIGHTS.preference;
  if (matchedPreferences.length) reasons.push(matchedPreferences.map(label).join(' · '));
  for (const p of prefs) if (!matchedPreferences.includes(p)) { unmet.push(`Not tagged ${label(p).toLowerCase()}`); score += WEIGHTS.missingPreference; }

  if (product.is_bestseller) score += WEIGHTS.bestseller;
  if (product.rating_count >= 3 && product.rating_avg > 3) score += (product.rating_avg - 3) * WEIGHTS.ratingPerStarAbove3;

  return { compatible, score: Math.round(score * 100) / 100, reasons, unmet, matchedBenefits, matchedPreferences };
}

const byScoreThenPrice = (a, b) => b.score - a.score || a.product.price - b.product.price || a.product.id - b.product.id;

function toResult(product, s, answers, extra = {}) {
  const withinBudget = answers.budgetMax == null || product.price <= answers.budgetMax;
  const reasons = [...s.reasons];
  if (answers.budgetMax != null && withinBudget) reasons.push(`Within your ${rupees(answers.budgetMax)} budget`);
  return { product, score: s.score, reasons, unmet: s.unmet, withinBudget, ...extra };
}

/**
 * Product Finder.
 * - Excludes other categories, unavailable products and type-incompatible products.
 * - "matches": exact matches within budget (all chosen preferences met and, when benefits
 *    were chosen, at least one benefit matched).
 * - "alternatives": partial matches within budget, clearly labelled.
 * - "overBudget": exact matches above budget — only shown if the shopper opts in.
 */
export function recommendProducts(candidates, answers) {
  const limit = Math.min(Math.max(answers.limit || 6, 1), 24);
  const matches = [];
  const alternatives = [];
  const overBudget = [];

  for (const product of candidates) {
    if (product.care_category !== answers.category || !product.in_stock) continue;
    const s = scoreProduct(product, answers);
    if (!s.compatible) continue;
    const exact = s.unmet.length === 0 && (!(answers.benefits || []).length || s.matchedBenefits.length > 0);
    const r = toResult(product, s, answers);
    if (!r.withinBudget) {
      if (exact) overBudget.push({ ...r, note: `Above your budget by ${rupees(product.price - answers.budgetMax)}` });
    } else if (exact) {
      matches.push(r);
    } else {
      alternatives.push({ ...r, note: 'Closest available match — does not meet every selection' });
    }
  }

  matches.sort(byScoreThenPrice);
  alternatives.sort(byScoreThenPrice);
  overBudget.sort((a, b) => a.product.price - b.product.price || b.score - a.score);

  let message = null;
  if (!matches.length && alternatives.length) message = 'We could not find an exact match for every selection, so here are the closest products within your budget.';
  if (!matches.length && !alternatives.length && overBudget.length) message = 'No products match within your budget. You can view matching products above your budget.';
  if (!matches.length && !alternatives.length && !overBudget.length) message = 'No available products match these selections yet. Try removing a preference.';

  return {
    matches: matches.slice(0, limit),
    alternatives: matches.length >= limit ? [] : alternatives.slice(0, Math.max(3, limit - matches.length)),
    overBudget: overBudget.slice(0, limit),
    message,
  };
}

/** Routine step definitions. `essential` steps form the simple routine. */
export const ROUTINE_STEPS = {
  skincare: [
    { step: 'cleanse', label: 'Cleanse', essential: true },
    { step: 'treat', label: 'Treat', essential: false },
    { step: 'moisturize', label: 'Moisturise', essential: true },
    { step: 'protect', label: 'Protect', essential: true },
    { step: 'exfoliate', label: 'Exfoliate', essential: false },
  ],
  haircare: [
    { step: 'shampoo', label: 'Cleanse', essential: true },
    { step: 'condition', label: 'Condition', essential: true },
    { step: 'scalp', label: 'Scalp care', essential: false },
    { step: 'hair-treat', label: 'Treat', essential: false },
  ],
  bodycare: [
    { step: 'body-cleanse', label: 'Cleanse', essential: true },
    { step: 'body-moisturize', label: 'Moisturise', essential: true },
    { step: 'body-exfoliate', label: 'Exfoliate', essential: false },
    { step: 'body-treat', label: 'Treat', essential: false },
  ],
};

export const ROUTINE_STEP_CODES = Object.values(ROUTINE_STEPS).flat().map((s) => s.step);

/**
 * Care Routine Builder. Picks the best-scoring product per routine step, then fits
 * the routine into the total budget by (1) swapping to cheaper products in the same
 * step with the smallest score loss per rupee saved, then (2) dropping optional steps,
 * then essential steps from the end. Never returns a routine above budget.
 */
export function buildRoutine(candidates, answers) {
  const steps = (ROUTINE_STEPS[answers.category] || []).filter((s) => answers.complexity === 'complete' || s.essential);
  const notes = [];

  const perStep = steps.map((def) => {
    const options = candidates
      .filter((p) => p.care_category === answers.category && p.in_stock && p.routine_step === def.step)
      .map((p) => ({ p, s: scoreProduct(p, answers) }))
      .filter(({ s }) => s.compatible)
      .map(({ p, s }) => ({ product: p, score: s.score, reasons: s.reasons, unmet: s.unmet }))
      .sort(byScoreThenPrice);
    return { ...def, options };
  });

  for (const st of perStep) if (!st.options.length) notes.push(`No available product currently fits the "${st.label}" step for your selections.`);

  // Index of the chosen option per step (null = step dropped).
  const chosen = perStep.map((st) => (st.options.length ? 0 : null));
  const total = () => chosen.reduce((sum, idx, i) => sum + (idx == null ? 0 : perStep[i].options[idx].product.price), 0);

  const budget = answers.budgetMax;
  let budgetLimited = false;
  if (budget != null) {
    while (total() > budget) {
      // 1) cheapest swap by score loss per paise saved
      let best = null;
      perStep.forEach((st, i) => {
        if (chosen[i] == null) return;
        const cur = st.options[chosen[i]];
        st.options.forEach((opt, j) => {
          if (opt.product.price >= cur.product.price) return;
          const saved = cur.product.price - opt.product.price;
          const ratio = (cur.score - opt.score) / saved;
          if (!best || ratio < best.ratio) best = { i, j, ratio };
        });
      });
      if (best) { chosen[best.i] = best.j; continue; }
      // 2) drop a step: optional ones last-first, then essentials last-first
      budgetLimited = true;
      const order = [...perStep.keys()].reverse();
      const drop = order.find((i) => chosen[i] != null && !perStep[i].essential) ?? order.find((i) => chosen[i] != null);
      if (drop == null) break;
      notes.push(`"${perStep[drop].label}" was left out to stay within your ${rupees(budget)} budget.`);
      chosen[drop] = null;
    }
  }

  const routine = perStep.map((st, i) => {
    const sel = chosen[i] == null ? null : st.options[chosen[i]];
    return {
      step: st.step,
      label: st.label,
      essential: st.essential,
      selected: sel ? { ...sel, reasons: [...sel.reasons, `Fits the ${st.label.toLowerCase()} step`] } : null,
      // Replacement options for the UI (excluding the selection).
      alternatives: st.options.filter((_, j) => j !== chosen[i]).slice(0, 4),
    };
  });

  const selected = routine.filter((r) => r.selected);
  const totalPaise = total();
  if (budget != null && !selected.length) notes.push(`We could not build a routine within ${rupees(budget)}. Try a higher budget or the simple routine.`);
  if (budgetLimited && selected.length) notes.unshift('Your budget could not cover a complete routine, so this is a smaller routine that fits.');

  // Only group by time of day when every selected product has reliable routine_time data.
  const timed = selected.length > 0 && selected.every((r) => r.selected.product.routine_time);
  const schedule = timed
    ? {
        am: selected.filter((r) => ['am', 'both'].includes(r.selected.product.routine_time)).map((r) => r.step),
        pm: selected.filter((r) => ['pm', 'both'].includes(r.selected.product.routine_time)).map((r) => r.step),
      }
    : null;

  return { routine, totalPaise, budgetPaise: budget ?? null, withinBudget: budget == null || totalPaise <= budget, schedule, notes };
}
