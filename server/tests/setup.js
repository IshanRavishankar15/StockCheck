import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import { Category, Product, StockMovement, User } from '../src/models/index.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ||= 'test-only-secret-that-is-long-enough-for-validation';
process.env.CLIENT_ORIGIN ||= 'http://localhost:5173';

const baseUri = new URL(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/stockcheck');
const baseName = baseUri.pathname.replace(/^\//, '').replace(/\/$/, '') || 'stockcheck';
baseUri.pathname = `/${baseName}_test_${randomUUID().slice(0, 8)}`;
process.env.MONGODB_URI = baseUri.toString();

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
  await Promise.all([User, Category, Product, StockMovement].map((model) => model.createIndexes()));
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
