import crypto from 'node:crypto';
import { query, one, transaction } from '../db/pool.js';
import { effectivePrice, computeTotals } from '../lib/pricing.js';
import { evaluateCoupon } from '../lib/coupons.js';
import { HttpError, badRequest, conflict } from '../lib/errors.js';
import { canTransition, paymentStatusAfterCancel } from '../lib/orderStatus.js';
import { hashToken } from '../middleware/auth.js';
import { getSettings } from './settings.js';

/** Load a coupon and the data needed to evaluate it. `exec` may be a transaction query fn. */
async function loadCouponContext(code, { userId, email }, exec = query, lock = false) {
  const coupon = (await exec(`SELECT * FROM coupons WHERE code = ? ${lock ? 'FOR UPDATE' : ''}`, [code.trim().toUpperCase()]))[0];
  if (!coupon) return { coupon: null };
  const [prods, cats, uses] = await Promise.all([
    coupon.applies_to === 'products' ? exec('SELECT product_id FROM coupon_products WHERE coupon_id = ?', [coupon.id]) : [],
    coupon.applies_to === 'categories' ? exec('SELECT category_id FROM coupon_categories WHERE coupon_id = ?', [coupon.id]) : [],
    coupon.per_customer_limit != null
      ? exec('SELECT COUNT(*) AS n FROM coupon_usages WHERE coupon_id = ? AND (email = ? OR (user_id IS NOT NULL AND user_id = ?))', [coupon.id, (email || '').toLowerCase(), userId ?? 0])
      : [{ n: 0 }],
  ]);
  // Child categories inherit category-scoped coupons.
  let categoryIds = new Set(cats.map((c) => c.category_id));
  if (categoryIds.size) {
    const all = await exec('SELECT id, parent_id FROM categories');
    let grew = true;
    while (grew) { grew = false; for (const c of all) if (c.parent_id && categoryIds.has(c.parent_id) && !categoryIds.has(c.id)) { categoryIds.add(c.id); grew = true; } }
  }
  return { coupon, scopeProductIds: new Set(prods.map((p) => p.product_id)), scopeCategoryIds: categoryIds, customerUses: Number(uses[0]?.n || 0) };
}

/**
 * Price quote for a cart view: coupon, shipping, tax and total — all computed server-side.
 * Returns { ...totals, coupon: { code, ok, error } | null }.
 */
export async function quote(cart, { couponCode, shippingMethod, userId, email }) {
  const settings = await getSettings();
  const valid = cart.items.filter((i) => !i.issue);
  let discount = 0;
  let couponResult = null;
  if (couponCode) {
    const ctx = await loadCouponContext(couponCode, { userId, email });
    const r = evaluateCoupon(ctx.coupon, valid.map((i) => ({ productId: i.product_id, categoryId: i.category_id, lineTotal: i.line_total })), { ...ctx, subtotal: cart.subtotal });
    couponResult = { code: couponCode.trim().toUpperCase(), ok: r.ok, error: r.ok ? null : r.error, description: r.ok ? ctx.coupon.description : null };
    if (r.ok) discount = r.discount;
  }
  const method = shippingMethod || settings.shipping.methods.find((m) => m.enabled)?.code;
  const totals = computeTotals({ subtotal: cart.subtotal, discount, shippingMethod: method, settings });
  return { ...totals, coupon: couponResult };
}

function newOrderNumber() {
  const d = new Date();
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `QV${ymd}-${crypto.randomInt(10000, 99999)}`;
}

export class PaymentDeclined extends HttpError {
  constructor() { super(402, 'The test payment was declined (simulated). No order was created and no stock was reserved.'); }
}

/**
 * Place an order from the cart inside one transaction:
 *  - locks product/variant rows (FOR UPDATE, in id order to avoid deadlocks)
 *  - revalidates availability, stock and prices
 *  - revalidates and consumes the coupon under lock
 *  - decrements stock with a guarded UPDATE and records inventory movements
 *  - records order items, status history and payment record
 * Any failure (including a simulated payment decline) rolls everything back.
 */
export async function placeOrder({ cartId, user, input }) {
  const settings = await getSettings();
  const pm = input.payment_method;
  if (pm === 'cod' && !settings.payments.cod.enabled) throw badRequest('Cash on delivery is not available.');
  if (pm === 'dev_simulated' && !settings.payments.dev_simulated.enabled) throw badRequest('Test payments are disabled.');

  return transaction(async (tx) => {
    const lines = await tx.q('SELECT id, product_id, variant_id, quantity FROM cart_items WHERE cart_id = ? ORDER BY product_id, variant_key', [cartId]);
    if (!lines.length) throw badRequest('Your cart is empty.');

    const productIds = [...new Set(lines.map((l) => l.product_id))].sort((a, b) => a - b);
    const products = await tx.q(
      `SELECT p.*, c.status AS category_status,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
         FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id IN (?) ORDER BY p.id FOR UPDATE`,
      [productIds],
    );
    const variantIds = lines.map((l) => l.variant_id).filter(Boolean).sort((a, b) => a - b);
    const variants = variantIds.length ? await tx.q('SELECT * FROM product_variants WHERE id IN (?) ORDER BY id FOR UPDATE', [variantIds]) : [];
    const pById = new Map(products.map((p) => [p.id, p]));
    const vById = new Map(variants.map((v) => [v.id, v]));

    const problems = [];
    const priced = lines.map((l) => {
      const p = pById.get(l.product_id);
      const v = l.variant_id ? vById.get(l.variant_id) : null;
      if (!p || p.status !== 'published' || p.category_status !== 'active') { problems.push(`${p?.name || 'An item'} is no longer available.`); return null; }
      if (p.has_variants && (!v || v.product_id !== p.id || !v.is_active)) { problems.push(`${p.name}: the selected size is unavailable.`); return null; }
      const stock = v ? v.stock_quantity : p.stock_quantity;
      if (stock < l.quantity) { problems.push(stock <= 0 ? `${p.name} is out of stock.` : `Only ${stock} of ${p.name} left.`); return null; }
      const pr = v ? effectivePrice({ ...v, sale_starts_at: p.sale_starts_at, sale_ends_at: p.sale_ends_at }) : effectivePrice(p);
      return { l, p, v, unit: pr.price, lineTotal: pr.price * l.quantity };
    });
    if (problems.length) throw conflict('Some items in your cart changed. Please review your cart.', problems);

    const subtotal = priced.reduce((s, x) => s + x.lineTotal, 0);
    const email = input.email.toLowerCase();

    let discount = 0;
    let coupon = null;
    if (input.coupon_code) {
      const ctx = await loadCouponContext(input.coupon_code, { userId: user?.id, email }, tx.q, true);
      const r = evaluateCoupon(ctx.coupon, priced.map((x) => ({ productId: x.p.id, categoryId: x.p.category_id, lineTotal: x.lineTotal })), { ...ctx, subtotal });
      if (!r.ok) throw badRequest(r.error);
      discount = r.discount;
      coupon = ctx.coupon;
    }

    const totals = computeTotals({ subtotal, discount, shippingMethod: input.shipping_method, settings });
    if (pm === 'cod' && settings.payments.cod.max_order_paise != null && totals.total > settings.payments.cod.max_order_paise)
      throw badRequest('Cash on delivery is not available for orders of this value.');

    // Simulated payment happens before anything is written; a decline rolls back cleanly.
    if (pm === 'dev_simulated' && input.simulate_decline) throw new PaymentDeclined();

    const guestToken = crypto.randomBytes(24).toString('base64url');
    const a = input.address;
    let orderId;
    let orderNumber;
    for (let attempt = 0; attempt < 5; attempt++) {
      orderNumber = newOrderNumber();
      try {
        const r = await tx.q(
          `INSERT INTO orders (order_number, user_id, guest_access_hash, email, phone, customer_name,
             ship_line1, ship_line2, ship_city, ship_state, ship_postal_code, ship_country, shipping_method,
             subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise, coupon_id, coupon_code,
             payment_method, payment_status, fulfillment_status, customer_note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
          [orderNumber, user?.id ?? null, hashToken(guestToken), email, input.phone, a.full_name,
            a.line1, a.line2 || null, a.city, a.state, a.postal_code, totals.shippingMethod.code,
            totals.subtotal, totals.discount, totals.shipping, totals.tax, totals.total, coupon?.id ?? null, coupon?.code ?? null,
            pm, pm === 'dev_simulated' ? 'paid' : 'pending', input.note || null],
        );
        orderId = r.insertId;
        break;
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' || attempt === 4) throw e;
      }
    }

    for (const x of priced) {
      const { l, p, v } = x;
      await tx.q(
        `INSERT INTO order_items (order_id, product_id, variant_id, product_name, product_slug, variant_name, sku, image_url, unit_price_paise, quantity, line_total_paise)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, p.id, v?.id ?? null, p.name, p.slug, v?.name ?? null, v?.sku ?? p.sku, p.image_url, x.unit, l.quantity, x.lineTotal],
      );
      // Guarded decrement: never lets stock go negative even if a lock was somehow bypassed.
      if (v) {
        const r = await tx.q('UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?', [l.quantity, v.id, l.quantity]);
        if (r.affectedRows !== 1) throw conflict(`${p.name} just sold out.`);
        await tx.q('UPDATE products SET stock_quantity = GREATEST(stock_quantity - ?, 0), units_sold = units_sold + ? WHERE id = ?', [l.quantity, l.quantity, p.id]);
      } else {
        const r = await tx.q('UPDATE products SET stock_quantity = stock_quantity - ?, units_sold = units_sold + ? WHERE id = ? AND stock_quantity >= ?', [l.quantity, l.quantity, p.id, l.quantity]);
        if (r.affectedRows !== 1) throw conflict(`${p.name} just sold out.`);
      }
      await tx.q(
        `INSERT INTO inventory_movements (product_id, variant_id, change_qty, quantity_after, reason, order_id, note)
         VALUES (?, ?, ?, ?, 'order', ?, ?)`,
        [p.id, v?.id ?? null, -l.quantity, (v ? v.stock_quantity : p.stock_quantity) - l.quantity, orderId, `Order ${orderNumber}`],
      );
    }

    if (coupon) {
      await tx.q('INSERT INTO coupon_usages (coupon_id, order_id, user_id, email, discount_paise) VALUES (?, ?, ?, ?, ?)', [coupon.id, orderId, user?.id ?? null, email, discount]);
      await tx.q('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [coupon.id]);
    }

    await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note) VALUES (?, 'fulfillment', NULL, 'pending', 'Order placed')", [orderId]);
    if (pm === 'dev_simulated') {
      await tx.q(
        "INSERT INTO payments (order_id, provider, type, amount_paise, status, provider_reference, note) VALUES (?, 'dev_simulated', 'charge', ?, 'succeeded', ?, 'Simulated development payment — no money was charged')",
        [orderId, totals.total, `SIM-${crypto.randomBytes(6).toString('hex')}`],
      );
      await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note) VALUES (?, 'payment', 'pending', 'paid', 'Simulated payment succeeded (development mode)')", [orderId]);
    } else {
      await tx.q("INSERT INTO payments (order_id, provider, type, amount_paise, status, note) VALUES (?, 'cod', 'charge', ?, 'pending', 'To be collected on delivery')", [orderId, totals.total]);
    }

    if (user && input.save_address) {
      const hasDefault = await tx.one('SELECT id FROM addresses WHERE user_id = ? AND is_default = 1', [user.id]);
      await tx.q(
        `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, is_default)
         VALUES (?, 'Home', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, a.full_name, input.phone, a.line1, a.line2 || null, a.city, a.state, a.postal_code, hasDefault ? 0 : 1],
      );
    }

    await tx.q('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
    return { orderId, orderNumber, guestToken };
  });
}

/** Full order with items and history. */
export async function getOrderDetail(where, params, { admin = false } = {}) {
  const o = await one(`SELECT * FROM orders WHERE ${where}`, params);
  if (!o) return null;
  const [items, history, payments] = await Promise.all([
    query('SELECT id, product_id, variant_id, product_name, product_slug, variant_name, sku, image_url, unit_price_paise, quantity, line_total_paise FROM order_items WHERE order_id = ? ORDER BY id', [o.id]),
    query(
      `SELECT h.kind, h.from_status, h.to_status, h.note, h.created_at ${admin ? ", CONCAT(u.first_name, ' ', u.last_name) AS changed_by_name" : ''}
         FROM order_status_history h ${admin ? 'LEFT JOIN users u ON u.id = h.changed_by' : ''}
        WHERE h.order_id = ? ORDER BY h.created_at, h.id`,
      [o.id],
    ),
    admin ? query('SELECT id, provider, type, amount_paise, status, provider_reference, note, created_at FROM payments WHERE order_id = ? ORDER BY id', [o.id]) : [],
  ]);
  const { guest_access_hash, ...rest } = o;
  void guest_access_hash;
  return { ...rest, items, history, ...(admin ? { payments } : {}) };
}

/**
 * Change fulfillment status through a valid transition (admin only).
 * Cancelling restores stock, releases coupon usage and moves payment to void/refund_pending.
 */
export async function updateFulfillment(orderId, to, { userId, note, carrier, tracking_number }) {
  return transaction(async (tx) => {
    const o = await tx.one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) throw new HttpError(404, 'Order not found.');
    if (!canTransition(o.fulfillment_status, to)) throw badRequest(`An order cannot move from ${o.fulfillment_status} to ${to}.`);
    if (to === 'shipped' && !(tracking_number || o.tracking_number)) throw badRequest('Add a tracking number before marking the order as shipped.');

    const sets = ['fulfillment_status = ?'];
    const vals = [to];
    if (carrier !== undefined) { sets.push('carrier = ?'); vals.push(carrier || null); }
    if (tracking_number !== undefined) { sets.push('tracking_number = ?'); vals.push(tracking_number || null); }

    if (to === 'cancelled') {
      const items = await tx.q('SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id, variant_id', [orderId]);
      for (const it of items) {
        if (!it.product_id) continue; // product deleted; nothing to restore
        if (it.variant_id) {
          await tx.q('UPDATE product_variants SET stock_quantity = stock_quantity + ? WHERE id = ?', [it.quantity, it.variant_id]);
        }
        await tx.q('UPDATE products SET stock_quantity = stock_quantity + ?, units_sold = GREATEST(units_sold - ?, 0) WHERE id = ?', [it.quantity, it.quantity, it.product_id]);
        const after = it.variant_id
          ? await tx.one('SELECT stock_quantity AS q FROM product_variants WHERE id = ?', [it.variant_id])
          : await tx.one('SELECT stock_quantity AS q FROM products WHERE id = ?', [it.product_id]);
        await tx.q(
          "INSERT INTO inventory_movements (product_id, variant_id, change_qty, quantity_after, reason, order_id, user_id, note) VALUES (?, ?, ?, ?, 'cancellation', ?, ?, ?)",
          [it.product_id, it.variant_id, it.quantity, after?.q ?? 0, orderId, userId, `Order ${o.order_number} cancelled`],
        );
      }
      if (o.coupon_id) {
        const del = await tx.q('DELETE FROM coupon_usages WHERE order_id = ?', [orderId]);
        if (del.affectedRows) await tx.q('UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?', [o.coupon_id]);
      }
      const nextPay = paymentStatusAfterCancel(o.payment_status);
      if (nextPay !== o.payment_status) {
        sets.push('payment_status = ?');
        vals.push(nextPay);
        await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, changed_by) VALUES (?, 'payment', ?, ?, ?, ?)",
          [orderId, o.payment_status, nextPay, nextPay === 'refund_pending' ? 'Refund required — record it once the provider confirms' : 'Payment voided on cancellation', userId]);
      }
    }

    await tx.q(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`, [...vals, orderId]);
    await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, changed_by) VALUES (?, 'fulfillment', ?, ?, ?, ?)", [orderId, o.fulfillment_status, to, note || null, userId]);
    return { from: o.fulfillment_status, to, order_number: o.order_number };
  });
}

/** Record a confirmed refund (only for refund_pending orders). */
export async function recordRefund(orderId, { userId, reference, note }) {
  return transaction(async (tx) => {
    const o = await tx.one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) throw new HttpError(404, 'Order not found.');
    if (o.payment_status !== 'refund_pending') throw badRequest('Only orders awaiting a refund can be marked as refunded.');
    await tx.q("INSERT INTO payments (order_id, provider, type, amount_paise, status, provider_reference, note, recorded_by) VALUES (?, ?, 'refund', ?, 'succeeded', ?, ?, ?)",
      [orderId, o.payment_method, o.total_paise, reference, note || 'Refund confirmed by provider', userId]);
    await tx.q("UPDATE orders SET payment_status = 'refunded' WHERE id = ?", [orderId]);
    await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, changed_by) VALUES (?, 'payment', 'refund_pending', 'refunded', ?, ?)",
      [orderId, `Refund confirmed (ref ${reference})`, userId]);
    return { order_number: o.order_number };
  });
}

/** Record cash collected for a delivered COD order. */
export async function recordCodCollected(orderId, { userId, note }) {
  return transaction(async (tx) => {
    const o = await tx.one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) throw new HttpError(404, 'Order not found.');
    if (o.payment_method !== 'cod' || o.payment_status !== 'pending') throw badRequest('Only unpaid cash-on-delivery orders can be marked as collected.');
    if (o.fulfillment_status !== 'delivered') throw badRequest('Cash can only be recorded as collected after delivery.');
    await tx.q("UPDATE payments SET status = 'succeeded', note = ?, recorded_by = ? WHERE order_id = ? AND provider = 'cod' AND type = 'charge'", [note || 'Cash collected on delivery', userId, orderId]);
    await tx.q("UPDATE orders SET payment_status = 'paid' WHERE id = ?", [orderId]);
    await tx.q("INSERT INTO order_status_history (order_id, kind, from_status, to_status, note, changed_by) VALUES (?, 'payment', 'pending', 'paid', ?, ?)", [orderId, note || 'Cash collected on delivery', userId]);
    return { order_number: o.order_number };
  });
}
