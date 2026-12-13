import { Category, Product } from '../models/index.js';
import { HttpError } from '../utils/http-error.js';

const duplicateError = (field) => new HttpError(409, 'DUPLICATE_RESOURCE', `A record with this ${field} already exists.`);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function notFound(resource) {
  return new HttpError(404, 'NOT_FOUND', `${resource} was not found.`);
}

async function assertActiveOwnedCategory(categoryId, userId) {
  if (categoryId == null) return null;
  const category = await Category.findOne({ _id: categoryId, userId, status: 'active' }).select('_id');
  if (!category) throw new HttpError(400, 'INVALID_CATEGORY', 'Category must be active and belong to the current user.');
  return category._id;
}

async function withDuplicateMapping(operation, field) {
  try {
    return await operation;
  } catch (error) {
    if (error?.code === 11000) throw duplicateError(field);
    throw error;
  }
}

export async function listCategories(userId, query) {
  const filter = { userId };
  if (query.status !== 'all') filter.status = query.status;
  if (query.search) filter.name = { $regex: escapeRegex(query.search), $options: 'i' };
  const [categories, total] = await Promise.all([
    Category.find(filter).sort({ name: 1, _id: 1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Category.countDocuments(filter),
  ]);
  return { categories, pagination: pagination(query, total) };
}

export async function createCategory(userId, input) {
  return withDuplicateMapping(Category.create({ ...input, userId }), 'category name');
}

export async function getCategory(userId, categoryId) {
  const category = await Category.findOne({ _id: categoryId, userId }).lean();
  if (!category) throw notFound('Category');
  return category;
}

export async function updateCategory(userId, categoryId, input) {
  const category = await Category.findOne({ _id: categoryId, userId, status: 'active' });
  if (!category) throw notFound('Category');
  Object.assign(category, input);
  return withDuplicateMapping(category.save(), 'category name');
}

export async function archiveCategory(userId, categoryId) {
  const category = await Category.findOneAndUpdate(
    { _id: categoryId, userId, status: 'active' },
    { $set: { status: 'archived' } },
    { new: true },
  );
  if (!category) throw notFound('Category');
  return category;
}

export async function listProducts(userId, query) {
  const filter = { userId };
  if (query.status !== 'all') filter.status = query.status;
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.search) {
    const pattern = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [{ name: pattern }, { sku: pattern }, { supplier: pattern }];
  }
  if (query.stockStatus === 'out') filter.currentStock = 0;
  if (query.stockStatus === 'low') filter.$expr = { $and: [{ $gt: ['$currentStock', 0] }, { $lte: ['$currentStock', '$reorderThreshold'] }] };
  if (query.stockStatus === 'in_stock') filter.$expr = { $gt: ['$currentStock', '$reorderThreshold'] };

  const direction = query.sortOrder === 'desc' ? -1 : 1;
  const sort = { [query.sortBy]: direction, _id: direction };
  const [products, total] = await Promise.all([
    Product.find(filter).populate({ path: 'categoryId', select: 'name status' }).sort(sort)
      .skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Product.countDocuments(filter),
  ]);
  return { products, pagination: pagination(query, total) };
}

export async function createProduct(userId, input) {
  const data = { ...input, userId, currentStock: 0 };
  data.categoryId = await assertActiveOwnedCategory(input.categoryId, userId);
  return withDuplicateMapping(Product.create(data), 'SKU');
}

export async function getProduct(userId, productId) {
  const product = await Product.findOne({ _id: productId, userId })
    .populate({ path: 'categoryId', select: 'name status' }).lean();
  if (!product) throw notFound('Product');
  return product;
}

export async function updateProduct(userId, productId, input) {
  const update = { ...input };
  if (Object.hasOwn(input, 'categoryId')) update.categoryId = await assertActiveOwnedCategory(input.categoryId, userId);
  const existing = await Product.findOne({ _id: productId, userId, status: 'active' });
  if (!existing) throw notFound('Product');
  const nextThreshold = update.reorderThreshold ?? existing.reorderThreshold;
  const nextTarget = update.targetStock ?? existing.targetStock;
  if (nextTarget < nextThreshold) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Target stock must be at least the reorder threshold.', [
      { path: 'targetStock', message: 'Target stock must be at least the reorder threshold.' },
    ]);
  }
  Object.assign(existing, update);
  return withDuplicateMapping(existing.save(), 'SKU');
}

export async function archiveProduct(userId, productId) {
  const product = await Product.findOneAndUpdate(
    { _id: productId, userId, status: 'active' },
    { $set: { status: 'archived' } },
    { new: true },
  ).lean();
  if (!product) throw notFound('Product');
  return product;
}

export function pagination(query, total) {
  return { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) };
}
