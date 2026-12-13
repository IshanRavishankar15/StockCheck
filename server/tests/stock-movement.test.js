import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Product, StockMovement } from '../src/models/index.js';
import { AUTH_COOKIE_NAME } from '../src/services/auth.service.js';

const origin = 'http://localhost:5173';
const password = 'inventory-password-1';
let sequence = 0;

function sessionCookie(headers) {
  return headers.find((value) => value.startsWith(`${AUTH_COOKIE_NAME}=`)).split(';', 1)[0];
}

async function register() {
  sequence += 1;
  const response = await request(app).post('/api/v1/auth/register').set('Origin', origin)
    .send({ name: 'Stock Operator', email: `stock-${sequence}@example.test`, password }).expect(201);
  return { cookie: sessionCookie(response.headers['set-cookie']), userId: response.body.data.user.id };
}

async function createProduct(cookie) {
  sequence += 1;
  const response = await request(app).post('/api/v1/products').set('Origin', origin).set('Cookie', [cookie])
    .send({
      name: `Stock Item ${sequence}`,
      sku: `stock-${sequence}`,
      unit: 'each',
      costPrice: 2.75,
      reorderThreshold: 3,
      targetStock: 20,
    }).expect(201);
  return response.body.data.product;
}

function movementRequest(cookie, productId, body) {
  return request(app).post(`/api/v1/products/${productId}/movements`)
    .set('Origin', origin).set('Cookie', [cookie]).send(body);
}

async function receive(cookie, productId, quantity, note = '') {
  return movementRequest(cookie, productId, { type: 'receive', quantity, note }).expect(201);
}

describe('transactional stock movements', () => {
  it('receives stock and commits the product quantity with a matching ledger entry', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    const response = await receive(cookie, product._id, 8, 'Supplier delivery');
    const updated = await Product.findById(product._id);

    expect(updated.currentStock).toBe(8);
    expect(response.body.data.movement).toMatchObject({
      type: 'receive', quantity: 8, previousStock: 0, resultingStock: 8,
      note: 'Supplier delivery', actorUserId: userId,
      productNameSnapshot: product.name, skuSnapshot: product.sku,
    });
    expect(await StockMovement.countDocuments({ productId: product._id, userId })).toBe(1);
  });

  it('issues available stock, allows exact depletion, and rejects overselling atomically', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    await receive(cookie, product._id, 5);
    const issued = await movementRequest(cookie, product._id, { type: 'issue', quantity: 5, note: 'Order fulfilled' }).expect(201);
    const rejected = await movementRequest(cookie, product._id, { type: 'issue', quantity: 1 }).expect(409);

    expect(issued.body.data.movement).toMatchObject({ previousStock: 5, resultingStock: 0, quantity: 5 });
    expect(rejected.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(await Product.findById(product._id).then((value) => value.currentStock)).toBe(0);
    expect(await StockMovement.countDocuments({ productId: product._id, userId })).toBe(2);
  });

  it('rejects zero, negative receive/issue values, and zero adjustments before database writes', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    for (const body of [
      { type: 'receive', quantity: 0 },
      { type: 'receive', quantity: -1 },
      { type: 'issue', quantity: 0 },
      { type: 'issue', quantity: -1 },
      { type: 'adjustment', quantity: 0 },
      { type: 'unknown', quantity: 2 },
    ]) {
      const response = await movementRequest(cookie, product._id, body).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await Product.findById(product._id).then((value) => value.currentStock)).toBe(0);
    expect(await StockMovement.countDocuments({ productId: product._id, userId })).toBe(0);
  });

  it('uses signed deltas for adjustments and prevents adjustments below zero', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    await receive(cookie, product._id, 10);
    const correctionDown = await movementRequest(cookie, product._id, {
      type: 'adjustment', quantity: -3, note: 'Damaged units',
    }).expect(201);
    const correctionUp = await movementRequest(cookie, product._id, {
      type: 'adjustment', quantity: 5, note: 'Count correction',
    }).expect(201);
    const insufficient = await movementRequest(cookie, product._id, {
      type: 'adjustment', quantity: -13,
    }).expect(409);

    expect(correctionDown.body.data.movement).toMatchObject({ previousStock: 10, quantity: -3, resultingStock: 7 });
    expect(correctionUp.body.data.movement).toMatchObject({ previousStock: 7, quantity: 5, resultingStock: 12 });
    expect(insufficient.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(await Product.findById(product._id).then((value) => value.currentStock)).toBe(12);
    expect(await StockMovement.countDocuments({ productId: product._id, userId })).toBe(3);
  });

  it('enforces user ownership and only permits movements on active products', async () => {
    const owner = await register();
    const other = await register();
    const product = await createProduct(owner.cookie);
    const foreignWrite = await movementRequest(other.cookie, product._id, { type: 'receive', quantity: 4 }).expect(404);
    const foreignHistory = await request(app).get(`/api/v1/products/${product._id}/movements`)
      .set('Cookie', [other.cookie]).expect(404);
    await request(app).post(`/api/v1/products/${product._id}/archive`).set('Origin', origin)
      .set('Cookie', [owner.cookie]).expect(200);
    const archivedWrite = await movementRequest(owner.cookie, product._id, { type: 'receive', quantity: 4 }).expect(404);

    expect(foreignWrite.body.error.code).toBe('NOT_FOUND');
    expect(foreignHistory.body.error.code).toBe('NOT_FOUND');
    expect(archivedWrite.body.error.code).toBe('NOT_FOUND');
    expect(await Product.findById(product._id).then((value) => value.currentStock)).toBe(0);
  });

  it('lists a product ledger newest-first with date filters and pagination after archive', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    const start = new Date(Date.now() - 1000).toISOString();
    await receive(cookie, product._id, 4, 'First batch');
    await movementRequest(cookie, product._id, { type: 'adjustment', quantity: 1, note: 'Counted one extra' }).expect(201);
    const end = new Date(Date.now() + 1000).toISOString();
    await request(app).post(`/api/v1/products/${product._id}/archive`).set('Origin', origin)
      .set('Cookie', [cookie]).expect(200);

    const page = await request(app).get(`/api/v1/products/${product._id}/movements?page=1&limit=1&from=${encodeURIComponent(start)}&to=${encodeURIComponent(end)}`)
      .set('Cookie', [cookie]).expect(200);
    const all = await request(app).get(`/api/v1/products/${product._id}/movements?from=${encodeURIComponent(start)}&to=${encodeURIComponent(end)}`)
      .set('Cookie', [cookie]).expect(200);
    const invalidRange = await request(app).get(`/api/v1/products/${product._id}/movements?from=${encodeURIComponent(end)}&to=${encodeURIComponent(start)}`)
      .set('Cookie', [cookie]).expect(400);

    expect(page.body.data.pagination).toMatchObject({ page: 1, limit: 1, total: 2, pages: 2 });
    expect(page.body.data.movements[0]).toMatchObject({ type: 'adjustment', resultingStock: 5 });
    expect(all.body.data.movements).toHaveLength(2);
    expect(all.body.data.movements[1]).toMatchObject({ type: 'receive', note: 'First batch', actorUserId: userId });
    expect(all.body.data.movements[0].createdAt >= all.body.data.movements[1].createdAt).toBe(true);
    expect(invalidRange.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('serializes concurrent issues so stock and ledger remain consistent', async () => {
    const { cookie, userId } = await register();
    const product = await createProduct(cookie);
    await receive(cookie, product._id, 10);

    const results = await Promise.all([
      movementRequest(cookie, product._id, { type: 'issue', quantity: 7 }),
      movementRequest(cookie, product._id, { type: 'issue', quantity: 7 }),
    ]);
    const finalProduct = await Product.findById(product._id);
    const ledger = await StockMovement.find({ productId: product._id, userId }).sort({ createdAt: 1 });
    const successes = results.filter((result) => result.status === 201);
    const failures = results.filter((result) => result.status === 409);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(finalProduct.currentStock).toBe(3);
    expect(ledger).toHaveLength(2);
    expect(ledger.at(-1)).toMatchObject({ type: 'issue', quantity: 7, previousStock: 10, resultingStock: 3 });
  });
});
