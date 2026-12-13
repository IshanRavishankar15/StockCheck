import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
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
    .send({ name: 'Dashboard Owner', email: `dashboard-${sequence}@example.test`, password }).expect(201);
  return { cookie: sessionCookie(response.headers['set-cookie']) };
}

async function createProduct(cookie, overrides = {}) {
  sequence += 1;
  const response = await request(app).post('/api/v1/products').set('Origin', origin).set('Cookie', [cookie])
    .send({
      name: `Dashboard Item ${sequence}`,
      sku: `dashboard-${sequence}`,
      unit: 'each',
      costPrice: 4,
      reorderThreshold: 5,
      targetStock: 20,
      ...overrides,
    }).expect(201);
  return response.body.data.product;
}

function movement(cookie, productId, type, quantity) {
  return request(app).post(`/api/v1/products/${productId}/movements`)
    .set('Origin', origin).set('Cookie', [cookie]).send({ type, quantity });
}

describe('dashboard intelligence API', () => {
  it('calculates real inventory totals, valuation, category mix, movement trend, reorder quantities and issue volume', async () => {
    const { cookie } = await register();
    const categoryResponse = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [cookie])
      .send({ name: 'Materials' }).expect(201);
    const categoryId = categoryResponse.body.data.category._id;
    const material = await createProduct(cookie, { name: 'Material', categoryId, costPrice: 4, reorderThreshold: 5, targetStock: 20 });
    const outOfStock = await createProduct(cookie, { name: 'Empty item', costPrice: 3, reorderThreshold: 3, targetStock: 12 });

    await movement(cookie, material._id, 'receive', 10).expect(201);
    await movement(cookie, material._id, 'issue', 2).expect(201);
    await movement(cookie, material._id, 'issue', 2).expect(201);
    await movement(cookie, material._id, 'issue', 2).expect(201);
    const dashboard = await request(app).get('/api/v1/dashboard?days=7').set('Cookie', [cookie]).expect(200);
    const data = dashboard.body.data;
    const materialCategory = data.categoryDistribution.find((item) => item.name === 'Materials');
    const uncategorized = data.categoryDistribution.find((item) => item.name === 'Uncategorized');
    const materialRecommendation = data.reorderRecommendations.items.find((item) => item._id === material._id);
    const emptyRecommendation = data.reorderRecommendations.items.find((item) => item._id === outOfStock._id);
    const todayTrend = data.movementTrend.items.at(-1);

    expect(data.summary).toMatchObject({
      totalActiveProducts: 2,
      totalUnitsInStock: 4,
      lowStockProducts: 1,
      outOfStockProducts: 1,
      inventoryValuation: 16,
    });
    expect(materialCategory).toMatchObject({ productCount: 1, totalUnits: 4, inventoryValue: 16 });
    expect(uncategorized).toMatchObject({ productCount: 1, totalUnits: 0, inventoryValue: 0 });
    expect(materialRecommendation).toMatchObject({ currentStock: 4, targetStock: 20, recommendedQuantity: 16 });
    expect(emptyRecommendation).toMatchObject({ currentStock: 0, recommendedQuantity: 12 });
    expect(data.reorderRecommendations.total).toBe(2);
    expect(todayTrend).toMatchObject({ movementCount: 4, receivedUnits: 10, issuedUnits: 6, adjustmentDelta: 0, netUnits: 4 });
    expect(data.movementTrend.items).toHaveLength(7);
    expect(data.recentMovements).toHaveLength(4);
    expect(data.fastMovingProducts).toMatchObject({ days: 7, minimumIssueCount: 3 });
    expect(data.fastMovingProducts.items[0]).toMatchObject({ name: 'Material', issueCount: 3, unitsIssued: 6 });
  });

  it('isolates dashboard calculations and recent activity by user', async () => {
    const first = await register();
    const second = await register();
    const product = await createProduct(first.cookie);
    await movement(first.cookie, product._id, 'receive', 25).expect(201);

    const own = await request(app).get('/api/v1/dashboard').set('Cookie', [first.cookie]).expect(200);
    const empty = await request(app).get('/api/v1/dashboard').set('Cookie', [second.cookie]).expect(200);
    await request(app).get('/api/v1/dashboard').expect(401);

    expect(own.body.data.summary.totalUnitsInStock).toBe(25);
    expect(own.body.data.recentMovements).toHaveLength(1);
    expect(empty.body.data.summary).toMatchObject({
      totalActiveProducts: 0, totalUnitsInStock: 0, lowStockProducts: 0,
      outOfStockProducts: 0, inventoryValuation: 0,
    });
    expect(empty.body.data.categoryDistribution).toEqual([]);
    expect(empty.body.data.recentMovements).toEqual([]);
  });

  it('returns a real empty-state series and rejects unsupported trend windows', async () => {
    const { cookie } = await register();
    const empty = await request(app).get('/api/v1/dashboard?days=7').set('Cookie', [cookie]).expect(200);
    const invalid = await request(app).get('/api/v1/dashboard?days=14').set('Cookie', [cookie]).expect(400);

    expect(empty.body.data.movementTrend.items).toHaveLength(7);
    expect(empty.body.data.movementTrend.items.every((day) => day.movementCount === 0 && day.netUnits === 0)).toBe(true);
    expect(empty.body.data.reorderRecommendations).toMatchObject({ items: [], total: 0 });
    expect(empty.body.data.fastMovingProducts.items).toEqual([]);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});
