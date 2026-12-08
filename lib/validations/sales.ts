import { z } from 'zod';

const optionalUuid = z.preprocess(
  (val) => (val === '' || val === undefined ? null : val),
  z.string().uuid().nullable(),
);

export const createCustomerSchema = z.object({
  code: z.string().trim().min(1, 'Customer code is required').max(40),
  name: z.string().trim().min(2, 'Customer name is required').max(160),
  owner_name: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  territory: z.string().trim().max(120).optional().nullable(),
  price_list_id: optionalUuid.optional(),
  assigned_sales_rep_id: optionalUuid.optional(),
  credit_limit: z.coerce.number().min(0, 'Credit limit cannot be negative').default(0),
  payment_terms_days: z.coerce.number().int().min(0).max(365).default(0),
  opening_balance: z.coerce.number().min(-100000000).max(100000000).default(0),
  is_active: z.boolean().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial().extend({
  name: z.string().trim().min(2).max(160).optional(),
});

export const upsertPriceListSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, 'Price list name is required').max(120),
  description: z.string().trim().max(300).optional().nullable(),
  is_default: z.boolean().default(false),
  is_active: z.boolean().default(true),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        unit_id: optionalUuid.optional(),
        unit_price: z.coerce.number().min(0),
      }),
    )
    .default([]),
});

export const salesLineSchema = z.object({
  product_id: z.string().uuid(),
  unit_id: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be positive'),
  unit_price: z.coerce.number().min(0).optional().nullable(),
  discount_amount: z.coerce.number().min(0).default(0),
  sales_order_line_id: optionalUuid.optional(),
});

export const createSalesOrderSchema = z.object({
  customer_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  order_date: z.string().optional(),
  delivery_date: z.string().optional().nullable(),
  sales_rep_id: optionalUuid.optional(),
  status: z.enum(['DRAFT', 'CONFIRMED']).default('CONFIRMED'),
  notes: z.string().trim().max(500).optional().nullable(),
  credit_override: z.boolean().default(false),
  credit_override_reason: z.string().trim().max(300).optional().nullable(),
  idempotency_key: z.string().trim().max(120).optional().nullable(),
  lines: z.array(salesLineSchema).min(1, 'At least one order line is required'),
});

export const createSalesInvoiceSchema = z.object({
  customer_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  sales_order_id: optionalUuid.optional(),
  invoice_date: z.string().optional(),
  due_date: z.string().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  credit_override: z.boolean().default(false),
  credit_override_reason: z.string().trim().max(300).optional().nullable(),
  idempotency_key: z.string().trim().max(120).optional().nullable(),
  lines: z.array(salesLineSchema).optional().nullable(),
});

export const dispatchDeliverySchema = z
  .object({
    warehouse_id: optionalUuid.optional(),
    sales_order_id: optionalUuid.optional(),
    sales_invoice_id: optionalUuid.optional(),
    dispatch_date: z.string().optional(),
    driver_name: z.string().trim().max(120).optional().nullable(),
    vehicle_number: z.string().trim().max(60).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    allow_negative_override: z.boolean().default(false),
    idempotency_key: z.string().trim().max(120).optional().nullable(),
    lines: z
      .array(
        z.object({
          sales_order_line_id: optionalUuid.optional(),
          product_id: z.string().uuid(),
          unit_id: z.string().uuid(),
          quantity: z.coerce.number().positive(),
          batch_id: optionalUuid.optional(),
        }),
      )
      .min(1, 'At least one delivery line is required'),
  })
  .refine((data) => Boolean(data.sales_order_id || data.sales_invoice_id), {
    message: 'Either sales_order_id or sales_invoice_id is required',
  });

export const createSalesReturnSchema = z.object({
  customer_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  sales_invoice_id: optionalUuid.optional(),
  return_date: z.string().optional(),
  reason: z.string().trim().max(400).optional().nullable(),
  idempotency_key: z.string().trim().max(120).optional().nullable(),
  lines: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        unit_id: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        batch_id: optionalUuid.optional(),
        condition: z.enum(['SALEABLE', 'DAMAGED', 'EXPIRED']).default('SALEABLE'),
        unit_price: z.coerce.number().min(0).optional().nullable(),
      }),
    )
    .min(1, 'At least one return line is required'),
});

export const paymentAllocationItemSchema = z.object({
  sales_invoice_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
});

export const recordPaymentSchema = z
  .object({
    customer_id: z.string().uuid(),
    amount: z.coerce.number().positive('Payment amount must be positive'),
    payment_method: z.enum(['CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE']).default('CASH'),
    payment_date: z.string().optional(),
    reference_number: z.string().trim().max(100).optional().nullable(),
    collector_name: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    idempotency_key: z.string().trim().max(120).optional().nullable(),
    allocations: z.array(paymentAllocationItemSchema).default([]),
  })
  .refine(
    (data) => {
      const allocSum = data.allocations.reduce((sum, item) => sum + item.amount, 0);
      return allocSum <= data.amount + 0.001;
    },
    { message: 'Total invoice allocations cannot exceed payment amount' },
  );

export const allocatePaymentSchema = z.object({
  payment_id: z.string().uuid(),
  allocations: z.array(paymentAllocationItemSchema).min(1),
});

export const applyCreditNoteSchema = z.object({
  credit_note_id: z.string().uuid(),
  sales_invoice_id: z.string().uuid(),
  amount: z.coerce.number().positive().optional().nullable(),
});
