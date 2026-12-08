import { describe, expect, it } from 'vitest';
import {
  createCustomerSchema,
  createSalesInvoiceSchema,
  createSalesOrderSchema,
  dispatchDeliverySchema,
  recordPaymentSchema,
} from '@/lib/validations/sales';

describe('Sales, Customers & Collections Validation Schemas', () => {
  it('validates customer creation with credit limit and terms', () => {
    const valid = createCustomerSchema.safeParse({
      code: 'CUST-101',
      name: 'Bismillah General Store',
      territory: 'Mirpur Zone A',
      credit_limit: 50000,
      payment_terms_days: 15,
      opening_balance: 0,
    });
    expect(valid.success).toBe(true);

    const negativeLimit = createCustomerSchema.safeParse({
      code: 'CUST-102',
      name: 'Negative Limit Store',
      credit_limit: -100,
    });
    expect(negativeLimit.success).toBe(false);
  });

  it('requires at least one line in a sales order', () => {
    const invalid = createSalesOrderSchema.safeParse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      warehouse_id: '22222222-2222-4222-8222-222222222222',
      lines: [],
    });
    expect(invalid.success).toBe(false);

    const valid = createSalesOrderSchema.safeParse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      warehouse_id: '22222222-2222-4222-8222-222222222222',
      lines: [
        {
          product_id: '33333333-3333-4333-8333-333333333333',
          unit_id: '44444444-4444-4444-8444-444444444444',
          quantity: 10,
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it('validates delivery requires sales_order_id or sales_invoice_id', () => {
    const missingRef = dispatchDeliverySchema.safeParse({
      lines: [
        {
          product_id: '33333333-3333-4333-8333-333333333333',
          unit_id: '44444444-4444-4444-8444-444444444444',
          quantity: 5,
        },
      ],
    });
    expect(missingRef.success).toBe(false);

    const withInvoice = dispatchDeliverySchema.safeParse({
      sales_invoice_id: '55555555-5555-4555-8555-555555555555',
      lines: [
        {
          product_id: '33333333-3333-4333-8333-333333333333',
          unit_id: '44444444-4444-4444-8444-444444444444',
          quantity: 5,
        },
      ],
    });
    expect(withInvoice.success).toBe(true);
  });

  it('rejects payment where allocations exceed payment amount', () => {
    const overAllocated = recordPaymentSchema.safeParse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      amount: 20000,
      payment_method: 'CASH',
      allocations: [
        {
          sales_invoice_id: '55555555-5555-4555-8555-555555555555',
          amount: 25000,
        },
      ],
    });
    expect(overAllocated.success).toBe(false);

    const partialAllocated = recordPaymentSchema.safeParse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      amount: 20000,
      payment_method: 'MFS',
      allocations: [
        {
          sales_invoice_id: '55555555-5555-4555-8555-555555555555',
          amount: 15000,
        },
      ],
    });
    expect(partialAllocated.success).toBe(true);
  });

  it('allows sales invoice from order without overriding lines', () => {
    const valid = createSalesInvoiceSchema.safeParse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      warehouse_id: '22222222-2222-4222-8222-222222222222',
      sales_order_id: '66666666-6666-4666-8666-666666666666',
    });
    expect(valid.success).toBe(true);
  });
});
