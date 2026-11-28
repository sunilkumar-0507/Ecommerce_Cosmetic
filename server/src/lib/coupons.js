import { rupees } from './pricing.js';

/**
 * Pure coupon evaluation. The caller loads the coupon, its scope, and usage counts.
 *
 * lines: [{ productId, categoryId, lineTotal }]
 * ctx:   { subtotal, now, customerUses, scopeProductIds: Set, scopeCategoryIds: Set }
 * Returns { ok: true, discount, eligibleSubtotal } or { ok: false, error }.
 */
export function evaluateCoupon(coupon, lines, ctx) {
  const now = ctx.now || new Date();
  if (!coupon || !coupon.is_active) return { ok: false, error: 'This coupon code is not valid.' };
  if (coupon.starts_at && new Date(coupon.starts_at) > now) return { ok: false, error: 'This coupon is not active yet.' };
  if (coupon.expires_at && new Date(coupon.expires_at) <= now) return { ok: false, error: 'This coupon has expired.' };
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit)
    return { ok: false, error: 'This coupon has reached its usage limit.' };
  if (coupon.per_customer_limit != null && (ctx.customerUses || 0) >= coupon.per_customer_limit)
    return { ok: false, error: 'You have already used this coupon the maximum number of times.' };
  if (ctx.subtotal < coupon.min_order_paise)
    return { ok: false, error: `Add items worth ${rupees(coupon.min_order_paise - ctx.subtotal)} more to use this coupon.` };

  let eligible = 0;
  for (const l of lines) {
    if (coupon.applies_to === 'all') eligible += l.lineTotal;
    else if (coupon.applies_to === 'products' && ctx.scopeProductIds?.has(l.productId)) eligible += l.lineTotal;
    else if (coupon.applies_to === 'categories' && ctx.scopeCategoryIds?.has(l.categoryId)) eligible += l.lineTotal;
  }
  if (eligible <= 0) return { ok: false, error: 'This coupon does not apply to the items in your cart.' };

  let discount;
  if (coupon.discount_type === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.discount_value));
    discount = Math.floor((eligible * pct) / 100);
    if (coupon.max_discount_paise != null) discount = Math.min(discount, coupon.max_discount_paise);
  } else {
    discount = Math.min(coupon.discount_value, eligible);
  }
  return { ok: true, discount, eligibleSubtotal: eligible };
}
