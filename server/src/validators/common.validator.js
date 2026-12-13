import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid MongoDB ObjectId.');

export const categoryBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().default(''),
}).strict();
export const updateCategorySchema = categoryBodySchema.partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one category field must be provided.' });

const optionalCategoryId = objectIdSchema.nullable().optional();
const numberInput = (schema) => z.preprocess((value) => {
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return value;
}, schema);
const productFields = {
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(64).transform((value) => value.toUpperCase()),
  description: z.string().trim().max(2000).optional().default(''),
  categoryId: optionalCategoryId,
  supplier: z.string().trim().max(160).optional().default(''),
  unit: z.string().trim().min(1).max(40),
  costPrice: numberInput(z.number().finite().min(0)),
  reorderThreshold: numberInput(z.number().int().min(0)),
  targetStock: numberInput(z.number().int().min(0)),
};

export const createProductSchema = z.object(productFields).strict()
  .refine((value) => value.targetStock >= value.reorderThreshold, {
    path: ['targetStock'], message: 'Target stock must be at least the reorder threshold.',
  });

export const updateProductSchema = z.object(productFields).partial().strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one product field must be provided.' })
  .refine((value) => value.targetStock === undefined || value.reorderThreshold === undefined || value.targetStock >= value.reorderThreshold, {
    path: ['targetStock'], message: 'Target stock must be at least the reorder threshold.',
  });

export const productListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  categoryId: objectIdSchema.optional(),
  status: z.enum(['active', 'archived', 'all']).default('active'),
  stockStatus: z.enum(['low', 'out', 'in_stock']).optional(),
  sortBy: z.enum(['name', 'sku', 'costPrice', 'currentStock', 'createdAt', 'updatedAt']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

export const categoryListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'archived', 'all']).default('active'),
});

const movementNote = z.string().trim().max(500).optional().default('');
export const stockMovementBodySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('receive'), quantity: z.number().int().positive().safe(), note: movementNote }).strict(),
  z.object({ type: z.literal('issue'), quantity: z.number().int().positive().safe(), note: movementNote }).strict(),
  z.object({
    type: z.literal('adjustment'),
    quantity: z.number().int().safe().refine((quantity) => quantity !== 0, 'Adjustment quantity must be nonzero.'),
    note: movementNote,
  }).strict(),
]);

export const movementListQuerySchema = paginationQuerySchema.extend({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  path: ['to'], message: 'The to date must be on or after the from date.',
});

export const dashboardQuerySchema = z.object({
  days: z.coerce.number().int().refine((days) => [7, 30, 90].includes(days), 'Choose a range of 7, 30, or 90 days.').default(30),
});
