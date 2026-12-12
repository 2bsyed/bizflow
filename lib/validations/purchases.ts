import { z } from 'zod';

const uuidString = z.string().uuid('Valid identifier required');

export const createSupplierSchema = z.object({
  code: z.string().trim().min(2, 'Supplier code is required').max(40),
  name: z.string().trim().min(2, 'Supplier name is required').max(150),
  contactPerson: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(0),
  openingBalance: z.coerce.number().min(0).default(0),
});

export const updateSupplierSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  address: z.string().trim().max(240).optional().nullable(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).optional(),
  isActive: z.boolean().optional(),
});

export const purchaseOrderLineSchema = z.object({
  productId: uuidString,
  unitId: uuidString.optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitCost: z.coerce.number().min(0, 'Unit cost cannot be negative').optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: uuidString,
  warehouseId: uuidString,
  orderDate: z.string().trim().optional(),
  expectedDate: z.string().trim().optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(['DRAFT', 'ISSUED']).default('ISSUED'),
  lines: z.array(purchaseOrderLineSchema).min(1, 'Add at least one line item'),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const goodsReceiptLineSchema = z
  .object({
    purchaseOrderLineId: uuidString.optional().or(z.literal('')),
    productId: uuidString,
    unitId: uuidString.optional(),
    batchNumber: z.string().trim().max(80).optional().or(z.literal('')),
    expiryDate: z.string().trim().optional().or(z.literal('')),
    receivedQuantity: z.coerce.number().min(0).default(0),
    damagedQuantity: z.coerce.number().min(0).default(0),
    unitCost: z.coerce.number().min(0).optional(),
  })
  .refine((row) => row.receivedQuantity + row.damagedQuantity > 0, {
    message: 'Received or damaged quantity must be greater than zero',
  });

export const confirmGoodsReceiptSchema = z.object({
  supplierId: uuidString,
  warehouseId: uuidString,
  purchaseOrderId: uuidString.optional().or(z.literal('')),
  receiptDate: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
  lines: z.array(goodsReceiptLineSchema).min(1, 'Add at least one receipt item'),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const createPurchaseInvoiceSchema = z
  .object({
    supplierId: uuidString,
    purchaseOrderId: uuidString.optional().or(z.literal('')),
    goodsReceiptId: uuidString.optional().or(z.literal('')),
    supplierInvoiceRef: z.string().trim().max(80).optional().or(z.literal('')),
    invoiceDate: z.string().trim().optional(),
    dueDate: z.string().trim().optional().or(z.literal('')),
    notes: z.string().trim().max(500).optional(),
    lines: z.array(purchaseOrderLineSchema).optional().default([]),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .refine(
    (data) => Boolean(data.goodsReceiptId || data.purchaseOrderId || (data.lines && data.lines.length > 0)),
    { message: 'Link a GRN/PO or provide at least one invoice line' },
  );

export const supplierPaymentAllocationSchema = z.object({
  purchaseInvoiceId: uuidString,
  amount: z.coerce.number().positive(),
});

export const recordSupplierPaymentSchema = z.object({
  supplierId: uuidString,
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE']),
  paymentDate: z.string().trim().optional(),
  referenceNumber: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  allocations: z.array(supplierPaymentAllocationSchema).optional().default([]),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const purchaseReturnLineSchema = z.object({
  productId: uuidString,
  unitId: uuidString.optional(),
  batchId: uuidString.optional().or(z.literal('')),
  quantity: z.coerce.number().positive('Return quantity must be positive'),
  unitCost: z.coerce.number().min(0).optional(),
});

export const createPurchaseReturnSchema = z.object({
  supplierId: uuidString,
  warehouseId: uuidString,
  purchaseInvoiceId: uuidString.optional().or(z.literal('')),
  returnDate: z.string().trim().optional(),
  reason: z.string().trim().max(300).optional(),
  lines: z.array(purchaseReturnLineSchema).min(1, 'Add at least one item to return'),
  idempotencyKey: z.string().trim().max(120).optional(),
});
