/**
 * Pricing helpers. All amounts are integer paise.
 */

/** True when a sale price is valid and active at `now`. */
export function isSaleActive({ regular, sale, startsAt, endsAt }, now = new Date()) {
  if (sale == null || !(sale < regular) || sale < 0) return false;
  if (startsAt && new Date(startsAt) > now) return false;
  if (endsAt && new Date(endsAt) <= now) return false;
  return true;
}

/**
 * Effective price of a product or variant row.
 * Variants pass their own prices plus the parent's sale schedule.
 * Returns { price, compareAt, discountPercent } — compareAt/discountPercent are null without a valid sale.
 */
export function effectivePrice(p, now = new Date()) {
  const regular = Number(p.regular_price_paise);
  const sale = p.sale_price_paise == null ? null : Number(p.sale_price_paise);
  const active = isSaleActive({ regular, sale, startsAt: p.sale_starts_at, endsAt: p.sale_ends_at }, now);
  if (!active) return { price: regular, compareAt: null, discountPercent: null };
  return { price: sale, compareAt: regular, discountPercent: Math.round(((regular - sale) / regular) * 100) };
}

/**
 * Shipping, tax and grand total.
 * settings: { shipping: { methods: [{ code, label, fee_paise, free_over_paise, enabled }] },
 *             tax: { enabled, rate_percent, inclusive } }
 */
export function computeTotals({ subtotal, discount = 0, shippingMethod, settings }) {
  const methods = settings?.shipping?.methods || [];
  const method = methods.find((m) => m.code === shippingMethod && m.enabled !== false);
  if (!method) throw Object.assign(new Error('Please choose an available shipping method.'), { code: 'INVALID_SHIPPING_METHOD' });
  const afterDiscount = Math.max(0, subtotal - discount);
  let shipping = method.fee_paise;
  if (method.free_over_paise != null && afterDiscount >= method.free_over_paise) shipping = 0;
  if (subtotal === 0) shipping = 0;

  let tax = 0;
  let total = afterDiscount + shipping;
  const t = settings?.tax;
  if (t?.enabled && t.rate_percent > 0) {
    if (t.inclusive) {
      // Prices already include tax: report the included portion only.
      tax = Math.round(afterDiscount - afterDiscount / (1 + t.rate_percent / 100));
    } else {
      tax = Math.round((afterDiscount * t.rate_percent) / 100);
      total += tax;
    }
  }
  return {
    subtotal,
    discount,
    shipping,
    tax,
    taxInclusive: !!t?.inclusive,
    taxLabel: t?.label || 'Tax',
    total,
    shippingMethod: { code: method.code, label: method.label },
  };
}

export const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
