import { Router } from 'express';
import {
  getCategories, getCategoryById, getProductById, getProducts, patchCategory,
  getStockMovements, patchProduct, postArchiveCategory, postArchiveProduct, postCategory,
  postProduct, postStockMovement,
} from '../controllers/catalog.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateRequest } from '../middleware/validate-request.js';
import {
  categoryBodySchema, categoryListQuerySchema, createProductSchema, movementListQuerySchema,
  objectIdSchema, productListQuerySchema, stockMovementBodySchema, updateCategorySchema,
  updateProductSchema,
} from '../validators/common.validator.js';
import { z } from 'zod';

const idParamsSchema = z.object({ id: objectIdSchema });
export const catalogRouter = Router();
catalogRouter.use('/categories', authenticate);
catalogRouter.use('/products', authenticate);

catalogRouter.get('/categories', validateRequest(categoryListQuerySchema, 'query'), getCategories);
catalogRouter.post('/categories', validateRequest(categoryBodySchema), postCategory);
catalogRouter.get('/categories/:id', validateRequest(idParamsSchema, 'params'), getCategoryById);
catalogRouter.patch('/categories/:id', validateRequest(idParamsSchema, 'params'), validateRequest(updateCategorySchema), patchCategory);
catalogRouter.post('/categories/:id/archive', validateRequest(idParamsSchema, 'params'), postArchiveCategory);

catalogRouter.get('/products', validateRequest(productListQuerySchema, 'query'), getProducts);
catalogRouter.post('/products', validateRequest(createProductSchema), postProduct);
catalogRouter.get('/products/:id', validateRequest(idParamsSchema, 'params'), getProductById);
catalogRouter.patch('/products/:id', validateRequest(idParamsSchema, 'params'), validateRequest(updateProductSchema), patchProduct);
catalogRouter.post('/products/:id/archive', validateRequest(idParamsSchema, 'params'), postArchiveProduct);
catalogRouter.post('/products/:id/movements', validateRequest(idParamsSchema, 'params'), validateRequest(stockMovementBodySchema), postStockMovement);
catalogRouter.get('/products/:id/movements', validateRequest(idParamsSchema, 'params'), validateRequest(movementListQuerySchema, 'query'), getStockMovements);
