import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { one, closePool } from '../src/db/pool.js';

/**
 * End-to-end flow against a real MySQL database.
 * Run with: TEST_DB=1 npm test   (after `npm run db:setup` on a disposable database)
 */
const RUN = process.env.TEST_DB === '1';
const H = { 'X-Qirevane-Client': 'web' };

describe.skipIf(!RUN)('order lifecycle (MySQL)', () => {
  const app = createApp();
  const customer = request.agent(app);
  const admin = request.agent(app);
  const content = request.agent(app);
  const email = `it-${Date.now()}@example.com`;
  let product;
  let orderNumber;

  afterAll(async () => { await closePool(); });

  it('registers a customer', async () => {
    const r = await customer.post('/api/auth/register').set(H).send({ first_name: 'Test', last_name: 'Buyer', email, password: 'Testing12345' });
    expect(r.status).toBe(201);
    expect(r.body.user.is_staff).toBe(false);
  });

  it('adds a simple in-stock product to the cart and gets a server-side quote', async () => {
    const list = await customer.get('/api/products?in_stock=1&limit=48');
    product = list.body.items.find((p) => !p.has_variants && p.max_qty >= 2);
    expect(product).toBeTruthy();
    const add = await customer.post('/api/cart/items').set(H).send({ product_id: product.id, quantity: 2 });
    expect(add.status).toBe(201);
    expect(add.body.subtotal).toBe(product.price * 2);
    const q = await customer.post('/api/checkout/quote').set(H).send({ shipping_method: 'standard', coupon_code: 'NOPE' });
    expect(q.body.totals.coupon.ok).toBe(false);
  });

  it('rejects quantities above available stock', async () => {
    const r = await customer.post('/api/cart/items').set(H).send({ product_id: product.id, quantity: 10 });
    expect(r.status).toBe(400);
  });

  const checkout = (extra = {}) => customer.post('/api/checkout').set(H).send({
    email, phone: '9876543210', shipping_method: 'standard', payment_method: 'dev_simulated',
    address: { full_name: 'Test Buyer', line1: '12 Lake Road', city: 'Bengaluru', state: 'Karnataka', postal_code: '560001' }, ...extra,
  });

  it('a declined simulated payment creates no order and reserves no stock', async () => {
    const before = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    const r = await checkout({ simulate_decline: true });
    expect(r.status).toBe(402);
    const after = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    expect(after.stock_quantity).toBe(before.stock_quantity);
  });

  it('places an order inside a transaction and decrements stock', async () => {
    const before = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    const r = await checkout();
    expect(r.status).toBe(201);
    orderNumber = r.body.order_number;
    const after = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    expect(after.stock_quantity).toBe(before.stock_quantity - 2);
    const o = await customer.get(`/api/account/orders/${orderNumber}`);
    expect(o.body.payment_status).toBe('paid');
    expect((await customer.get('/api/cart')).body.items).toHaveLength(0);
  });

  it('cancelling restores stock and moves payment to refund_pending (not refunded)', async () => {
    const login = await admin.post('/api/auth/login').set(H).send({ email: process.env.SEED_ADMIN_EMAIL || 'admin@qirevane.test', password: process.env.SEED_ADMIN_PASSWORD });
    expect(login.status).toBe(200);
    const o = await one('SELECT id FROM orders WHERE order_number = ?', [orderNumber]);
    const before = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    const bad = await admin.patch(`/api/admin/orders/${o.id}/status`).set(H).send({ status: 'delivered' });
    expect(bad.status).toBe(400);
    const r = await admin.patch(`/api/admin/orders/${o.id}/status`).set(H).send({ status: 'cancelled', note: 'integration test' });
    expect(r.status).toBe(200);
    const after = await one('SELECT stock_quantity FROM products WHERE id = ?', [product.id]);
    expect(after.stock_quantity).toBe(before.stock_quantity + 2);
    const detail = await admin.get(`/api/admin/orders/${o.id}`);
    expect(detail.body.payment_status).toBe('refund_pending');
  });

  it('customers cannot read other customers’ orders or admin APIs', async () => {
    expect((await customer.get('/api/admin/dashboard')).status).toBe(403);
    const other = request.agent(app);
    await other.post('/api/auth/register').set(H).send({ first_name: 'Other', email: `o-${email}`, password: 'Testing12345' });
    expect((await other.get(`/api/account/orders/${orderNumber}`)).status).toBe(404);
    expect((await other.get(`/api/orders/${orderNumber}`)).status).toBe(404);
  });

  it('content managers cannot modify products or roles', async () => {
    const domain = (process.env.SEED_ADMIN_EMAIL || 'admin@qirevane.test').split('@')[1];
    const r = await content.post('/api/auth/login').set(H).send({ email: `content@${domain}`, password: process.env.SEED_ADMIN_PASSWORD });
    expect(r.status).toBe(200);
    expect((await content.post('/api/admin/products').set(H).send({})).status).toBe(403);
    expect((await content.patch('/api/admin/staff/1').set(H).send({ roles: ['super_admin'] })).status).toBe(403);
    expect((await content.get('/api/admin/content')).status).toBe(200);
  });

  it('unpublished products are not exposed publicly', async () => {
    const draft = await one("SELECT slug FROM products WHERE status = 'draft' LIMIT 1");
    if (draft) expect((await customer.get(`/api/products/${draft.slug}`)).status).toBe(404);
    const sitemap = await customer.get('/sitemap.xml');
    if (draft) expect(sitemap.text).not.toContain(draft.slug);
  });
});
