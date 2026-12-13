import mongoose from 'mongoose';
import { Product, StockMovement } from '../models/index.js';
import { HttpError } from '../utils/http-error.js';
import { pagination } from './catalog.service.js';

function productNotFound() {
  return new HttpError(404, 'NOT_FOUND', 'Active product was not found.');
}

export async function recordStockMovement(userId, productId, input) {
  const session = await mongoose.startSession();
  let createdMovement;
  try {
    await session.withTransaction(async () => {
      const product = await Product.findOne({ _id: productId, userId, status: 'active' }).session(session);
      if (!product) throw productNotFound();

      const previousStock = product.currentStock;
      const delta = input.type === 'issue' ? -input.quantity : input.quantity;
      const resultingStock = previousStock + delta;

      if (!Number.isSafeInteger(resultingStock)) {
        throw new HttpError(400, 'INVALID_QUANTITY', 'The resulting stock must be a safe integer.');
      }
      if (resultingStock < 0) {
        throw new HttpError(409, 'INSUFFICIENT_STOCK', 'The operation would reduce stock below zero.', [
          { path: 'quantity', message: `Only ${previousStock} units are currently available.` },
        ]);
      }

      const update = await Product.updateOne(
        { _id: product._id, userId, status: 'active', currentStock: previousStock },
        { $set: { currentStock: resultingStock } },
        { session, runValidators: true },
      );
      if (update.matchedCount !== 1) {
        throw new HttpError(409, 'STOCK_CONFLICT', 'Stock changed during this operation. Please retry.');
      }

      const [movement] = await StockMovement.create([{
        userId,
        productId: product._id,
        productNameSnapshot: product.name,
        skuSnapshot: product.sku,
        type: input.type,
        quantity: input.quantity,
        previousStock,
        resultingStock,
        note: input.note,
        actorUserId: userId,
      }], { session });
      createdMovement = movement;
    });
    return createdMovement;
  } finally {
    await session.endSession();
  }
}

export async function listStockMovements(userId, productId, query) {
  const product = await Product.exists({ _id: productId, userId });
  if (!product) throw new HttpError(404, 'NOT_FOUND', 'Product was not found.');

  const filter = { userId, productId };
  if (query.from || query.to) filter.createdAt = {};
  if (query.from) filter.createdAt.$gte = new Date(query.from);
  if (query.to) filter.createdAt.$lte = new Date(query.to);

  const [movements, total] = await Promise.all([
    StockMovement.find(filter).select('-userId').sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    StockMovement.countDocuments(filter),
  ]);
  return { movements, pagination: pagination(query, total) };
}
