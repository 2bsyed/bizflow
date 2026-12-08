import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(100),
});

export const createBrandSchema = z.object({
  name: z.string().trim().min(1, 'Brand name is required').max(100),
  code: z.string().trim().max(30).optional().or(z.literal('')),
});

export const createUnitSchema = z.object({
  name: z.string().trim().min(1, 'Unit name is required').max(60),
  short_code: z.string().trim().min(1, 'Short code is required').max(16).toUpperCase(),
  is_base: z.boolean().default(false),
});

export const createWarehouseSchema = z.object({
  code: z.string().trim().min(1, 'Warehouse code is required').max(30).toUpperCase(),
  name: z.string().trim().min(2, 'Warehouse name is required').max(120),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  manager_name: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  is_default: z.boolean().optional(),
});

export const productUnitConversionSchema = z.object({
  unit_id: z.string().uuid(),
  conversion_factor: z.coerce.number().positive('Conversion factor must be > 0'),
  is_purchase_unit: z.boolean().default(true),
  is_selling_unit: z.boolean().default(true),
  purchase_price: z.coerce.number().nonnegative().optional().nullable(),
  selling_price: z.coerce.number().nonnegative().optional().nullable(),
});

export const createProductSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is required').max(60),
  barcode: z.string().trim().max(80).optional().or(z.literal('')),
  name: z.string().trim().min(2, 'Product name is required').max(160),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  brand_id: z.string().uuid().optional().nullable().or(z.literal('')),
  category_id: z.string().uuid().optional().nullable().or(z.literal('')),
  base_unit_id: z.string().uuid(),
  default_purchase_unit_id: z.string().uuid().optional().nullable().or(z.literal('')),
  default_selling_unit_id: z.string().uuid().optional().nullable().or(z.literal('')),
  purchase_price: z.coerce.number().nonnegative(),
  selling_price: z.coerce.number().nonnegative(),
  reorder_threshold: z.coerce.number().nonnegative().default(0),
  track_batches: z.boolean().default(true),
  track_expiry: z.boolean().default(false),
  is_active: z.boolean().default(true),
  conversions: z.array(productUnitConversionSchema).optional().default([]),
});

export const updateProductSchema = createProductSchema.partial().extend({
  id: z.string().uuid().optional(),
});

export const receiveStockSchema = z.object({
  warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  unit_id: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit_cost: z.coerce.number().nonnegative('Unit cost cannot be negative'),
  batch_number: z.string().trim().max(80).optional().default('DEFAULT'),
  expiry_date: z.string().trim().optional().nullable().or(z.literal('')),
  manufactured_date: z.string().trim().optional().nullable().or(z.literal('')),
  reference_number: z.string().trim().max(80).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  idempotency_key: z.string().trim().max(120).optional(),
});

export const dispatchStockSchema = z.object({
  warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  unit_id: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  batch_id: z.string().uuid().optional().nullable().or(z.literal('')),
  reference_number: z.string().trim().max(80).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  allow_negative_override: z.boolean().optional().default(false),
  idempotency_key: z.string().trim().max(120).optional(),
});

export const returnStockSchema = z.object({
  warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  unit_id: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  batch_id: z.string().uuid().optional().nullable().or(z.literal('')),
  return_kind: z.enum(['SALES_RETURN', 'PURCHASE_RETURN']).default('SALES_RETURN'),
  condition: z.enum(['SALEABLE', 'DAMAGED']).default('SALEABLE'),
  reference_number: z.string().trim().max(80).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  idempotency_key: z.string().trim().max(120).optional(),
});

export const transferStockSchema = z.object({
  from_warehouse_id: z.string().uuid(),
  to_warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  unit_id: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  batch_id: z.string().uuid().optional().nullable().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  idempotency_key: z.string().trim().max(120).optional(),
});

export const adjustStockSchema = z.object({
  warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  reason_type: z.enum(['PHYSICAL_COUNT', 'DAMAGE', 'EXPIRY_WRITEOFF', 'OPENING_STOCK', 'CORRECTION']),
  delta_quantity_base: z.coerce
    .number()
    .refine((val) => val !== 0, 'Adjustment delta cannot be zero'),
  batch_id: z.string().uuid().optional().nullable().or(z.literal('')),
  unit_cost: z.coerce.number().nonnegative().optional().nullable(),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  allow_negative_override: z.boolean().optional().default(false),
  idempotency_key: z.string().trim().max(120).optional(),
});
