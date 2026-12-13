import {
  archiveCategory, archiveProduct, createCategory, createProduct, getCategory, getProduct,
  listCategories, listProducts, updateCategory, updateProduct,
} from '../services/catalog.service.js';
import { listStockMovements, recordStockMovement } from '../services/stock-movement.service.js';

const userId = (request) => request.user._id;
const id = (request) => request.validated.params.id;
const withoutOwnerId = (value) => {
  const result = value.toObject ? value.toObject() : { ...value };
  delete result.userId;
  delete result.normalizedName;
  return result;
};

export async function getCategories(request, response) {
  const result = await listCategories(userId(request), request.validated.query);
  return response.status(200).json({ data: { ...result, categories: result.categories.map(withoutOwnerId) } });
}

export async function postCategory(request, response) {
  const category = await createCategory(userId(request), request.validated.body);
  return response.status(201).json({ data: { category: withoutOwnerId(category) } });
}

export async function getCategoryById(request, response) {
  return response.status(200).json({ data: { category: withoutOwnerId(await getCategory(userId(request), id(request))) } });
}

export async function patchCategory(request, response) {
  const category = await updateCategory(userId(request), id(request), request.validated.body);
  return response.status(200).json({ data: { category: withoutOwnerId(category) } });
}

export async function postArchiveCategory(request, response) {
  const category = await archiveCategory(userId(request), id(request));
  return response.status(200).json({ data: { category: withoutOwnerId(category) } });
}

export async function getProducts(request, response) {
  const result = await listProducts(userId(request), request.validated.query);
  return response.status(200).json({ data: { ...result, products: result.products.map(withoutOwnerId) } });
}

export async function postProduct(request, response) {
  const product = await createProduct(userId(request), request.validated.body);
  return response.status(201).json({ data: { product: withoutOwnerId(product) } });
}

export async function getProductById(request, response) {
  return response.status(200).json({ data: { product: withoutOwnerId(await getProduct(userId(request), id(request))) } });
}

export async function patchProduct(request, response) {
  const product = await updateProduct(userId(request), id(request), request.validated.body);
  return response.status(200).json({ data: { product: withoutOwnerId(product) } });
}

export async function postArchiveProduct(request, response) {
  const product = await archiveProduct(userId(request), id(request));
  return response.status(200).json({ data: { product: withoutOwnerId(product) } });
}

export async function postStockMovement(request, response) {
  const movement = await recordStockMovement(userId(request), id(request), request.validated.body);
  const result = movement.toObject();
  delete result.userId;
  return response.status(201).json({ data: { movement: result } });
}

export async function getStockMovements(request, response) {
  const result = await listStockMovements(userId(request), id(request), request.validated.query);
  return response.status(200).json({ data: result });
}
