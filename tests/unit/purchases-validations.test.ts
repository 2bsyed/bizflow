import { describe, expect, it } from 'vitest';
import {
  confirmGoodsReceiptSchema,
  createPurchaseInvoiceSchema,
  createPurchaseOrderSchema,
  createPurchaseReturnSchema,
  createSupplierSchema,
  recordSupplierPaymentSchema,
} from '@/lib/validations/purchases';

describe('Purchasing & Supplier validation schemas', () => {
  const validUuid = '11111111-1111-4111-8111-111111111111';

  it('validates supplier creation with credit terms and opening balance', () => {
    const ok = createSupplierSchema.safeParse({
      code: 'SUP-01',
      name: 'Meghna Group Principal',
      phone: '+8801711000000',
      paymentTermsDays: 15,
      openingBalance: 12000,
    });
    expect(ok.success).toBe(true);

    const bad = createSupplierSchema.safeParse({
      code: 'S',
      name: 'X',
      openingBalance: -50,
    });
    expect(bad.success).toBe(false);
  });

  it('validates purchase orders and goods receipt received/damaged quantities', () => {
    const po = createPurchaseOrderSchema.safeParse({
      supplierId: validUuid,
      warehouseId: validUuid,
      lines: [{ productId: validUuid, unitId: validUuid, quantity: 10, unitCost: 1200 }],
    });
    expect(po.success).toBe(true);

    const grnOk = confirmGoodsReceiptSchema.safeParse({
      supplierId: validUuid,
      warehouseId: validUuid,
      lines: [{ productId: validUuid, receivedQuantity: 8, damagedQuantity: 2, unitCost: 1200 }],
    });
    expect(grnOk.success).toBe(true);

    const grnZero = confirmGoodsReceiptSchema.safeParse({
      supplierId: validUuid,
      warehouseId: validUuid,
      lines: [{ productId: validUuid, receivedQuantity: 0, damagedQuantity: 0 }],
    });
    expect(grnZero.success).toBe(false);
  });

  it('validates purchase invoice linkage, supplier payment allocations, and returns', () => {
    const invNoLinesOrRef = createPurchaseInvoiceSchema.safeParse({
      supplierId: validUuid,
    });
    expect(invNoLinesOrRef.success).toBe(false);

    const invFromGrn = createPurchaseInvoiceSchema.safeParse({
      supplierId: validUuid,
      goodsReceiptId: validUuid,
    });
    expect(invFromGrn.success).toBe(true);

    const spay = recordSupplierPaymentSchema.safeParse({
      supplierId: validUuid,
      amount: 15000,
      paymentMethod: 'BANK_TRANSFER',
      allocations: [{ purchaseInvoiceId: validUuid, amount: 15000 }],
    });
    expect(spay.success).toBe(true);

    const pret = createPurchaseReturnSchema.safeParse({
      supplierId: validUuid,
      warehouseId: validUuid,
      lines: [{ productId: validUuid, quantity: 2 }],
    });
    expect(pret.success).toBe(true);
  });
});
