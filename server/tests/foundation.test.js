import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Category, Product, StockMovement, User } from '../src/models/index.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { validateRequest } from '../src/middleware/validate-request.js';
import { HttpError } from '../src/utils/http-error.js';
import { paginationQuerySchema } from '../src/validators/common.validator.js';

const ownerId = () => new User({ name: 'Test owner', email: 'owner@example.test', passwordHash: 'hashed' })._id;

describe('API foundation', () => {
  it('reports live and database-ready status using the standard data envelope', async () => {
    const live = await request(app).get('/health/live').expect(200);
    const ready = await request(app).get('/api/v1/health').expect(200);

    expect(live.body).toEqual({ data: { status: 'ok' } });
    expect(ready.body).toEqual({ data: { status: 'ok', database: 'connected' } });
    expect(ready.headers['x-request-id']).toBeTruthy();
  });

  it('returns a consistent not-found response', async () => {
    const response = await request(app).get('/api/v1/missing').expect(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(response.body.error.requestId).toBeTruthy();
  });

  it('rejects malformed JSON with a safe client error', async () => {
    const response = await request(app)
      .post('/api/v1/health')
      .set('Origin', 'http://localhost:5173')
      .set('Content-Type', 'application/json')
      .send('{broken')
      .expect(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('returns a safe 413 response for oversized JSON bodies', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ payload: 'x'.repeat(33_000) })
      .expect(413);

    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('validates request inputs and returns field-level details', async () => {
    const validationApp = express();
    validationApp.use(express.json());
    validationApp.post(
      '/example',
      validateRequest(paginationQuerySchema, 'query'),
      (req, res) => res.json({ data: req.validated.query }),
    );
    validationApp.get('/example-error', (_req, _res, next) => {
      next(new HttpError(400, 'EXAMPLE_ERROR', 'Example failure.'));
    });
    validationApp.use(errorHandler);

    const valid = await request(validationApp).post('/example?page=3&limit=4').expect(200);
    const invalid = await request(validationApp).post('/example?page=0&limit=101').expect(400);
    const knownError = await request(validationApp).get('/example-error').expect(400);

    expect(valid.body).toEqual({ data: { page: 3, limit: 4 } });
    expect(invalid.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(invalid.body.error.details[0].path).toBe('page');
    expect(knownError.body.error.code).toBe('EXAMPLE_ERROR');
  });
});

describe('Mongoose models and indexes', () => {
  it('normalizes user email and category names and retains timestamps', async () => {
    const user = await User.create({ name: 'Example', email: ' User@Example.com ', passwordHash: 'hash' });
    const category = await Category.create({ userId: user._id, name: '  Office Supplies  ' });

    expect(user.email).toBe('user@example.com');
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(category.name).toBe('Office Supplies');
    expect(category.normalizedName).toBe('office supplies');
  });

  it('enforces required fields, stock integer bounds, and target threshold rules', async () => {
    const userId = ownerId();
    const product = new Product({
      userId,
      name: 'Notebook',
      sku: ' book-1 ',
      unit: 'each',
      costPrice: 2.5,
      currentStock: 1.5,
      reorderThreshold: 5,
      targetStock: 4,
    });
    const error = await product.validate().catch((value) => value);

    expect(product.sku).toBe('BOOK-1');
    expect(error.errors.currentStock).toBeTruthy();
    expect(error.errors.targetStock).toBeTruthy();
  });

  it('rejects invalid stock movement deltas and negative resulting stock', async () => {
    const movement = new StockMovement({
      userId: ownerId(),
      productId: new Product()._id,
      productNameSnapshot: 'Notebook',
      skuSnapshot: 'book-1',
      type: 'issue',
      quantity: -2,
      previousStock: 3,
      resultingStock: -1,
      actorUserId: ownerId(),
    });
    const error = await movement.validate().catch((value) => value);

    expect(error.errors.quantity).toBeTruthy();
    expect(error.errors.resultingStock).toBeTruthy();
  });

  it('creates database indexes including user-scoped uniqueness', async () => {
    const [userIndexes, categoryIndexes, productIndexes, movementIndexes] = await Promise.all(
      [User, Category, Product, StockMovement].map((model) => model.collection.indexes()),
    );

    expect(userIndexes.some((index) => index.name === 'user_email_unique' && index.unique)).toBe(true);
    expect(categoryIndexes.some((index) => index.name === 'category_user_name_unique' && index.unique)).toBe(true);
    expect(productIndexes.some((index) => index.name === 'product_user_sku_unique' && index.unique)).toBe(true);
    expect(movementIndexes.some((index) => index.name === 'movement_user_product_date')).toBe(true);
  });

  it('rejects duplicate email values through the database unique index', async () => {
    await User.create({ name: 'First', email: 'duplicate@example.test', passwordHash: 'hash' });
    await expect(
      User.create({ name: 'Second', email: 'DUPLICATE@example.test', passwordHash: 'hash' }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
