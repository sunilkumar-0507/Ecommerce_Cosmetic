import crypto from 'node:crypto';
import { query, one } from '../db/pool.js';
import { effectivePrice } from '../lib/pricing.js';
import { badRequest, notFound } from '../lib/errors.js';
import { hashToken } from '../middleware/auth.js';
import { config } from '../config.js';

export const CART_COOKIE = 'qv_cart';
export const MAX_QTY_PER_LINE = 10;
const GUEST_CART_DAYS = 60;

/** Find the current cart (customer cart when signed in, else guest cart via cookie). */
export async function findCart(req) {
  if (req.user) return one('SELECT id FROM carts WHERE user_id = ?', [req.user.id]);
  const token = req.cookies?.[CART_COOKIE];
  if (!token) return null;
  return one('SELECT id FROM carts WHERE guest_token_hash = ?', [hashToken(token)]);
}

export async function findOrCreateCart(req, res) {
  const existing = await findCart(req);
  if (existing) return existing.id;
  if (req.user) {
    await query('INSERT IGNORE INTO carts (user_id) VALUES (?)', [req.user.id]);
    return (await one('SELECT id FROM carts WHERE user_id = ?', [req.user.id])).id;
  }
  const token = crypto.randomBytes(24).toString('base64url');
  const r = await query('INSERT INTO carts (guest_token_hash) VALUES (?)', [hashToken(token)]);
  res.cookie(CART_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: GUEST_CART_DAYS * 86400_000 });
  return r.insertId;
}

/** Move a guest cart's lines into the customer's cart after sign-in. */
export async function mergeGuestCart(req, res, userId) {
  const token = req.cookies?.[CART_COOKIE];
  if (!token) return;
  const guest = await one('SELECT id FROM carts WHERE guest_token_hash = ?', [hashToken(token)]);
  res.clearCookie(CART_COOKIE, { path: '/' });
  if (!guest) return;
  await query('INSERT IGNORE INTO carts (user_id) VALUES (?)', [userId]);
  const userCart = await one('SELECT id FROM carts WHERE user_id = ?', [userId]);
  await query(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, variant_key, quantity)
       SELECT ?, product_id, variant_id, variant_key, quantity FROM cart_items WHERE cart_id = ?
     ON DUPLICATE KEY UPDATE quantity = LEAST(cart_items.quantity + VALUES(quantity), ?)`,
    [userCart.id, guest.id, MAX_QTY_PER_LINE],
  );
  await query('DELETE FROM carts WHERE id = ?', [guest.id]);
}

/** Load purchasable state for a product/variant pair. Throws for anything that cannot be bought. */
export async function loadPurchasable(productId, variantId) {
  const p = await one(
    `SELECT p.id, p.name, p.status, p.has_variants, p.stock_quantity, c.status AS category_status
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    [productId],
  );
  if (!p || p.status !== 'published' || p.category_status !== 'active') throw notFound('This product is not available.');
  if (p.has_variants) {
    if (!variantId) throw badRequest('Please choose a size.');
    const v = await one('SELECT id, name, stock_quantity FROM product_variants WHERE id = ? AND product_id = ? AND is_active = 1', [variantId, productId]);
    if (!v) throw badRequest('This size is not available.');
    return { name: `${p.name} (${v.name})`, stock: v.stock_quantity };
  }
  if (variantId) throw badRequest('This product has no size options.');
  return { name: p.name, stock: p.stock_quantity };
}

export async function addItem(cartId, productId, variantId, qty) {
  const item = await loadPurchasable(productId, variantId);
  const existing = await one('SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND variant_key = ?', [cartId, productId, variantId || 0]);
  const next = (existing?.quantity || 0) + qty;
  if (item.stock <= 0) throw badRequest(`${item.name} is out of stock.`);
  if (next > item.stock) throw badRequest(`Only ${item.stock} of ${item.name} available.`);
  if (next > MAX_QTY_PER_LINE) throw badRequest(`You can add up to ${MAX_QTY_PER_LINE} of each item.`);
  await query(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, variant_key, quantity) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = ?`,
    [cartId, productId, variantId || null, variantId || 0, next, next],
  );
}

export async function setItemQuantity(cartId, itemId, qty) {
  const line = await one('SELECT product_id, variant_id FROM cart_items WHERE id = ? AND cart_id = ?', [itemId, cartId]);
  if (!line) throw notFound('Cart item not found.');
  if (qty === 0) return query('DELETE FROM cart_items WHERE id = ?', [itemId]);
  const item = await loadPurchasable(line.product_id, line.variant_id);
  if (qty > item.stock) throw badRequest(`Only ${item.stock} of ${item.name} available.`);
  if (qty > MAX_QTY_PER_LINE) throw badRequest(`You can add up to ${MAX_QTY_PER_LINE} of each item.`);
  await query('UPDATE cart_items SET quantity = ? WHERE id = ?', [qty, itemId]);
}

export async function removeItem(cartId, itemId) {
  await query('DELETE FROM cart_items WHERE id = ? AND cart_id = ?', [itemId, cartId]);
}

/**
 * Current cart with prices and availability recalculated from the database.
 * Lines that can no longer be bought are returned with an `issue` and excluded from the subtotal.
 */
export async function getCartView(cartId) {
  if (!cartId) return { id: null, items: [], subtotal: 0, item_count: 0, has_issues: false };
  const rows = await query(
    `SELECT ci.id, ci.quantity, ci.variant_id,
            p.id AS product_id, p.name, p.slug, p.status, p.category_id, p.has_variants, p.stock_quantity,
            p.regular_price_paise, p.sale_price_paise, p.sale_starts_at, p.sale_ends_at, c.status AS category_status,
            v.name AS variant_name, v.sku AS variant_sku, v.regular_price_paise AS v_regular, v.sale_price_paise AS v_sale,
            v.stock_quantity AS v_stock, v.is_active AS v_active, p.sku,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_variants v ON v.id = ci.variant_id
      WHERE ci.cart_id = ? ORDER BY ci.id`,
    [cartId],
  );
  return buildCartView(cartId, rows);
}

export function buildCartView(cartId, rows, now = new Date()) {
  let subtotal = 0;
  let count = 0;
  const items = rows.map((r) => {
    const isVariant = r.variant_id != null;
    const pricing = isVariant
      ? effectivePrice({ regular_price_paise: r.v_regular, sale_price_paise: r.v_sale, sale_starts_at: r.sale_starts_at, sale_ends_at: r.sale_ends_at }, now)
      : effectivePrice(r, now);
    const stock = isVariant ? r.v_stock : r.stock_quantity;
    let issue = null;
    if (r.status !== 'published' || r.category_status !== 'active') issue = 'No longer available';
    else if (isVariant && !r.v_active) issue = 'This size is no longer available';
    else if (!isVariant && r.has_variants) issue = 'Please choose a size';
    else if (stock <= 0) issue = 'Out of stock';
    else if (r.quantity > stock) issue = `Only ${stock} available`;
    const line = pricing.price * r.quantity;
    if (!issue) { subtotal += line; count += r.quantity; }
    return {
      id: r.id,
      product_id: r.product_id,
      category_id: r.category_id,
      variant_id: r.variant_id,
      name: r.name,
      slug: r.slug,
      variant_name: r.variant_name || null,
      sku: isVariant ? r.variant_sku : r.sku,
      image_url: r.image_url,
      quantity: r.quantity,
      unit_price: pricing.price,
      compare_at: pricing.compareAt,
      line_total: line,
      available_qty: Math.max(0, Math.min(stock ?? 0, MAX_QTY_PER_LINE)),
      issue,
    };
  });
  return { id: cartId, items, subtotal, item_count: count, has_issues: items.some((i) => i.issue) };
}
