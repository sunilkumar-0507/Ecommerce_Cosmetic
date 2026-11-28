import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

/**
 * HTTP-level guards that must hold before any database access.
 * (Unauthenticated requests carry no session cookie, so no query runs.)
 */
const app = createApp();
const H = { 'X-Qirevane-Client': 'web' };

describe('API guards', () => {
  it('health check responds', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
  });

  it('rejects state-changing requests without the CSRF header', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
    expect(r.status).toBe(403);
  });

  it('requires authentication for every admin endpoint', async () => {
    for (const [method, path] of [['get', '/api/admin/dashboard'], ['get', '/api/admin/products'], ['post', '/api/admin/products'], ['put', '/api/admin/settings'], ['patch', '/api/admin/staff/1'], ['get', '/api/admin/customers']]) {
      const r = await request(app)[method](path).set(H).send({});
      expect(r.status, `${method} ${path}`).toBe(401);
    }
  });

  it('requires authentication for account endpoints', async () => {
    expect((await request(app).get('/api/account/orders')).status).toBe(401);
    expect((await request(app).get('/api/account/addresses')).status).toBe(401);
    expect((await request(app).post('/api/account/reviews').set(H).send({})).status).toBe(401);
  });

  it('validates registration input with field errors', async () => {
    const r = await request(app).post('/api/auth/register').set(H).send({ email: 'not-an-email', password: 'short', first_name: '' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.fields)).toEqual(expect.arrayContaining(['email', 'password', 'first_name']));
  });

  it('validates recommendation questionnaire input', async () => {
    const r = await request(app).post('/api/recommendations').set(H).send({ category: 'pets', benefits: ['<script>'] });
    expect(r.status).toBe(400);
    expect(r.body.fields).toHaveProperty('category');
  });

  it('returns JSON 404 for unknown API routes and sets security headers', async () => {
    const r = await request(app).get('/api/nope');
    expect(r.status).toBe(404);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('serves robots.txt that blocks private areas', async () => {
    const r = await request(app).get('/robots.txt');
    expect(r.text).toMatch(/Disallow: \/admin/);
    expect(r.text).toMatch(/Sitemap:/);
  });
});
