import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { validateBody, validateQuery } from '../middleware/common.js';
import { findCart, findOrCreateCart, addItem, setItemQuantity, removeItem, getCartView } from '../services/cart.js';
import { quote, placeOrder, getOrderDetail } from '../services/orders.js';
import { addressSchema, email, phoneIN, intParam } from '../lib/schemas.js';
import { hashToken } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { config } from '../config.js';

export const cartRouter = Router();

const itemSchema = z.object({
  product_id: z.number().int().positive(),
  variant_id: z.number().int().positive().nullable().optional(),
  quantity: z.number().int().min(1).max(10).default(1),
});

async function currentCartView(req) {
  const cart = await findCart(req);
  return getCartView(cart?.id);
}

cartRouter.get('/cart', async (req, res) => {
  res.json(await currentCartView(req));
});

cartRouter.post('/cart/items', validateBody(itemSchema), async (req, res) => {
  const cartId = await findOrCreateCart(req, res);
  await addItem(cartId, req.body.product_id, req.body.variant_id ?? null, req.body.quantity);
  res.status(201).json(await getCartView(cartId));
});

/** Add several items (e.g. a whole routine). Each item is validated independently against live stock. */
cartRouter.post('/cart/items/bulk', validateBody(z.object({ items: z.array(itemSchema).min(1).max(10) })), async (req, res) => {
  const cartId = await findOrCreateCart(req, res);
  const results = [];
  for (const it of req.body.items) {
    try {
      await addItem(cartId, it.product_id, it.variant_id ?? null, it.quantity);
      results.push({ product_id: it.product_id, ok: true });
    } catch (e) {
      results.push({ product_id: it.product_id, ok: false, error: e.message });
    }
  }
  res.json({ results, cart: await getCartView(cartId) });
});

cartRouter.patch('/cart/items/:id', validateBody(z.object({ quantity: z.number().int().min(0).max(10) })), async (req, res) => {
  const cart = await findCart(req);
  if (!cart) throw notFound('Cart not found.');
  await setItemQuantity(cart.id, intParam.parse(req.params.id), req.body.quantity);
  res.json(await getCartView(cart.id));
});

cartRouter.delete('/cart/items/:id', async (req, res) => {
  const cart = await findCart(req);
  if (cart) await removeItem(cart.id, intParam.parse(req.params.id));
  res.json(await getCartView(cart?.id));
});

// ---------- Checkout ----------
const quoteSchema = z.object({
  coupon_code: z.string().trim().max(40).optional().nullable(),
  shipping_method: z.string().trim().max(30).optional(),
  email: z.string().trim().max(255).optional(),
});

cartRouter.post('/checkout/quote', validateBody(quoteSchema), async (req, res) => {
  const cart = await currentCartView(req);
  const totals = await quote(cart, {
    couponCode: req.body.coupon_code || null,
    shippingMethod: req.body.shipping_method,
    userId: req.user?.id,
    email: req.user?.email || req.body.email,
  });
  res.json({ cart, totals });
});

const checkoutLimiter = rateLimit({ windowMs: 10 * 60_000, limit: config.isTest ? 1000 : 20, standardHeaders: 'draft-7', legacyHeaders: false });
const checkoutSchema = z.object({
  email,
  phone: phoneIN,
  address: addressSchema.omit({ label: true, is_default: true, phone: true }),
  shipping_method: z.string().trim().min(1).max(30),
  payment_method: z.enum(['cod', 'dev_simulated']),
  coupon_code: z.string().trim().max(40).optional().nullable(),
  note: z.string().trim().max(500).optional(),
  save_address: z.boolean().optional(),
  /** Development payment mode only: simulate a declined payment to test failure handling. */
  simulate_decline: z.boolean().optional(),
});

cartRouter.post('/checkout', checkoutLimiter, validateBody(checkoutSchema), async (req, res) => {
  const cart = await findCart(req);
  if (!cart) throw badRequest('Your cart is empty.');
  if (req.user?.is_staff) throw badRequest('Staff accounts cannot place orders. Please use a customer account.');
  const result = await placeOrder({ cartId: cart.id, user: req.user, input: req.body });
  res.status(201).json({ order_number: result.orderNumber, access_token: result.guestToken });
});

/**
 * Order confirmation lookup. Customers see their own orders; guests need the
 * one-time access token returned at checkout (never guessable from the order number).
 */
cartRouter.get('/orders/:number', validateQuery(z.object({ token: z.string().max(100).optional() })), async (req, res) => {
  const num = String(req.params.number).slice(0, 20);
  let order = null;
  if (req.user) order = await getOrderDetail('order_number = ? AND user_id = ?', [num, req.user.id]);
  if (!order && req.q.token) order = await getOrderDetail('order_number = ? AND guest_access_hash = ?', [num, hashToken(req.q.token)]);
  if (!order) throw notFound('Order not found.');
  res.json(order);
});
