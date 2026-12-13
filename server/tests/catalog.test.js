import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Product, StockMovement } from '../src/models/index.js';
import { AUTH_COOKIE_NAME } from '../src/services/auth.service.js';

const origin = 'http://localhost:5173';
let sequence = 0;
const password = 'inventory-password-1';

function cookiePair(headers) {
  return headers.find((value) => value.startsWith(`${AUTH_COOKIE_NAME}=`)).split(';', 1)[0];
}

async function createSession(label = 'owner') {
  sequence += 1;
  const response = await request(app).post('/api/v1/auth/register').set('Origin', origin)
    .send({ name: label, email: `catalog-${sequence}@example.test`, password }).expect(201);
  return { cookie: cookiePair(response.headers['set-cookie']), user: response.body.data.user };
}

function productInput(overrides = {}) {
  sequence += 1;
  return {
    name: `Product ${sequence}`,
    sku: `sku-${sequence}`,
    unit: 'each',
    costPrice: 4.25,
    reorderThreshold: 3,
    targetStock: 10,
    ...overrides,
  };
}

function createProduct(cookie, input = productInput()) {
  return request(app).post('/api/v1/products').set('Origin', origin).set('Cookie', [cookie]).send(input);
}

describe('catalog API', () => {
  it('requires authentication and keeps category data scoped to its owner', async () => {
    const first = await createSession();
    const second = await createSession();
    await request(app).get('/api/v1/categories').expect(401);

    const category = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [first.cookie])
      .send({ name: 'Office', description: 'Office supplies' }).expect(201);
    const foreign = await request(app).get(`/api/v1/categories/${category.body.data.category._id}`)
      .set('Cookie', [second.cookie]).expect(404);
    const own = await request(app).get('/api/v1/categories').set('Cookie', [first.cookie]).expect(200);

    expect(foreign.body.error.code).toBe('NOT_FOUND');
    expect(own.body.data.categories).toHaveLength(1);
    expect(own.body.data.categories[0]).not.toHaveProperty('normalizedName');
  });

  it('normalizes category names and rejects duplicate names without regard to case', async () => {
    const { cookie } = await createSession();
    await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [cookie])
      .send({ name: ' Office ' }).expect(201);
    const duplicate = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [cookie])
      .send({ name: 'office' }).expect(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE_RESOURCE');
  });

  it('creates, searches, filters, sorts, and paginates products while protecting stock fields', async () => {
    const { cookie } = await createSession();
    const category = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [cookie])
      .send({ name: 'Tools' }).expect(201);
    const firstInput = productInput({ name: 'Hammer', sku: ' hm-1 ', categoryId: category.body.data.category._id });
    const created = await createProduct(cookie, firstInput).expect(201);
    await createProduct(cookie, productInput({ name: 'Screwdriver' })).expect(201);

    expect(created.body.data.product.sku).toBe('HM-1');
    expect(created.body.data.product.currentStock).toBe(0);
    expect(created.body.data.product).not.toHaveProperty('userId');
    const changedStock = await request(app).patch(`/api/v1/products/${created.body.data.product._id}`)
      .set('Origin', origin).set('Cookie', [cookie]).send({ currentStock: 90 }).expect(400);
    expect(changedStock.body.error.code).toBe('VALIDATION_ERROR');

    const search = await request(app).get('/api/v1/products?search=ham&categoryId='
      + category.body.data.category._id + '&sortBy=name&page=1&limit=1').set('Cookie', [cookie]).expect(200);
    expect(search.body.data.products).toHaveLength(1);
    expect(search.body.data.pagination).toMatchObject({ page: 1, limit: 1, total: 1, pages: 1 });
    expect(search.body.data.products[0].name).toBe('Hammer');
  });

  it('rejects blank numeric product fields rather than silently treating them as zero', async () => {
    const { cookie } = await createSession();
    const beforeCount = await Product.countDocuments();
    const blankCost = await createProduct(cookie, productInput({ costPrice: '' })).expect(400);
    const blankThreshold = await createProduct(cookie, productInput({ reorderThreshold: '' })).expect(400);

    expect(blankCost.body.error.code).toBe('VALIDATION_ERROR');
    expect(blankThreshold.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Product.countDocuments()).toBe(beforeCount);
  });

  it('enforces SKU uniqueness per user and does not expose another owner’s product', async () => {
    const first = await createSession();
    const second = await createSession();
    const created = await createProduct(first.cookie, productInput({ sku: 'same-sku' })).expect(201);
    const duplicate = await createProduct(first.cookie, productInput({ sku: 'SAME-SKU' })).expect(409);
    const otherOwnerSameSku = await createProduct(second.cookie, productInput({ sku: 'same-sku' })).expect(201);
    const foreign = await request(app).get(`/api/v1/products/${created.body.data.product._id}`)
      .set('Cookie', [second.cookie]).expect(404);

    expect(duplicate.body.error.code).toBe('DUPLICATE_RESOURCE');
    expect(foreign.body.error.code).toBe('NOT_FOUND');
    expect(otherOwnerSameSku.body.data.product.sku).toBe('SAME-SKU');
  });

  it('validates category ownership and target/reorder rules on edits', async () => {
    const owner = await createSession();
    const other = await createSession();
    const category = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [other.cookie])
      .send({ name: 'Private' }).expect(201);
    const product = await createProduct(owner.cookie).expect(201);

    const invalidCategory = await request(app).patch(`/api/v1/products/${product.body.data.product._id}`)
      .set('Origin', origin).set('Cookie', [owner.cookie]).send({ categoryId: category.body.data.category._id }).expect(400);
    const invalidThreshold = await request(app).patch(`/api/v1/products/${product.body.data.product._id}`)
      .set('Origin', origin).set('Cookie', [owner.cookie]).send({ reorderThreshold: 12 }).expect(400);

    expect(invalidCategory.body.error.code).toBe('INVALID_CATEGORY');
    expect(invalidThreshold.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('archives products and categories while retaining product movement history', async () => {
    const { cookie, user } = await createSession();
    const category = await request(app).post('/api/v1/categories').set('Origin', origin).set('Cookie', [cookie])
      .send({ name: 'Archive test' }).expect(201);
    const product = await createProduct(cookie, productInput({ categoryId: category.body.data.category._id })).expect(201);
    const item = product.body.data.product;
    await Product.updateOne({ _id: item._id }, { $set: { currentStock: 5 } });
    await StockMovement.create({
      userId: user.id,
      productId: item._id,
      productNameSnapshot: item.name,
      skuSnapshot: item.sku,
      type: 'receive',
      quantity: 5,
      previousStock: 0,
      resultingStock: 5,
      actorUserId: user.id,
    });

    await request(app).post(`/api/v1/products/${item._id}/archive`).set('Origin', origin).set('Cookie', [cookie]).expect(200);
    await request(app).post(`/api/v1/categories/${category.body.data.category._id}/archive`)
      .set('Origin', origin).set('Cookie', [cookie]).expect(200);
    const active = await request(app).get('/api/v1/products').set('Cookie', [cookie]).expect(200);
    const archived = await request(app).get('/api/v1/products?status=archived').set('Cookie', [cookie]).expect(200);

    expect(active.body.data.products).toHaveLength(0);
    expect(archived.body.data.products[0].categoryId.status).toBe('archived');
    expect(await StockMovement.countDocuments({ userId: user.id, productId: item._id })).toBe(1);
    expect(await Product.countDocuments({ _id: item._id, status: 'archived' })).toBe(1);
  });
});
