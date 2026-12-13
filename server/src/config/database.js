import mongoose from 'mongoose';
import { Category, Product, StockMovement, User } from '../models/index.js';
import { env } from './env.js';

const models = [User, Category, Product, StockMovement];

export async function connectDatabase() {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
  await Promise.all(models.map((model) => model.createIndexes()));
  console.info(JSON.stringify({ level: 'info', event: 'database.ready', modelCount: models.length }));
}

export { mongoose };
