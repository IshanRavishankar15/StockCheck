import { z } from 'zod';

const requiredNumber = (schema) => z.preprocess((value) => {
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
}, z.coerce.number().pipe(schema));

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Enter a product name.').max(160),
  sku: z.string().trim().min(1, 'Enter an SKU.').max(64),
  description: z.string().max(2000).optional().default(''),
  categoryId: z.string().optional(),
  supplier: z.string().max(160).optional().default(''),
  unit: z.string().trim().min(1, 'Enter a unit.').max(40),
  costPrice: requiredNumber(z.number().finite().min(0, 'Cost cannot be negative.')),
  reorderThreshold: requiredNumber(z.number().int().min(0)),
  targetStock: requiredNumber(z.number().int().min(0)),
}).refine((value) => value.targetStock >= value.reorderThreshold, {
  path: ['targetStock'], message: 'Target stock must be at least the reorder threshold.',
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name.').max(80),
  description: z.string().max(500).optional().default(''),
});

export const movementSchema = z.object({
  type: z.enum(['receive', 'issue', 'adjustment']),
  quantity: z.coerce.number().int().refine((quantity) => quantity !== 0, 'Enter a nonzero whole quantity.'),
  note: z.string().max(500).optional().default(''),
}).refine((value) => value.type === 'adjustment' || value.quantity > 0, {
  path: ['quantity'], message: 'Receive and issue quantities must be positive.',
});
