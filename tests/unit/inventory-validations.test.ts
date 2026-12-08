import { describe, expect, it } from 'vitest';
import {
  adjustStockSchema,
  createProductSchema,
  dispatchStockSchema,
  receiveStockSchema,
  returnStockSchema,
  transferStockSchema,
} from '@/lib/validations/inventory';

describe('Inventory Validation Schemas', () => {
  const uid1 = '11111111-1111-4111-8111-111111111111';
  const uid2 = '22222222-2222-4222-8222-222222222222';
  const uid3 = '33333333-3333-4333-8333-333333333333';

  it('validates product creation with packaging conversion', () => {
    const parsed = createProductSchema.safeParse({
      sku: 'SKU-TEST-01',
      name: 'Fresh Milk 500ml',
      base_unit_id: uid1,
      purchase_price: 50,
      selling_price: 62,
      reorder_threshold: 120,
      conversions: [
        {
          unit_id: uid2,
          conversion_factor: 24,
          is_purchase_unit: true,
          is_selling_unit: true,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects non-positive quantities on receive, dispatch, return, and transfer', () => {
    expect(
      receiveStockSchema.safeParse({
        warehouse_id: uid1,
        product_id: uid2,
        unit_id: uid3,
        quantity: 0,
        unit_cost: 100,
      }).success,
    ).toBe(false);

    expect(
      dispatchStockSchema.safeParse({
        warehouse_id: uid1,
        product_id: uid2,
        unit_id: uid3,
        quantity: -5,
      }).success,
    ).toBe(false);

    expect(
      returnStockSchema.safeParse({
        warehouse_id: uid1,
        product_id: uid2,
        unit_id: uid3,
        quantity: 0,
      }).success,
    ).toBe(false);

    expect(
      transferStockSchema.safeParse({
        from_warehouse_id: uid1,
        to_warehouse_id: uid2,
        product_id: uid3,
        unit_id: uid1,
        quantity: -1,
      }).success,
    ).toBe(false);
  });

  it('rejects zero delta on stock adjustments', () => {
    expect(
      adjustStockSchema.safeParse({
        warehouse_id: uid1,
        product_id: uid2,
        reason_type: 'DAMAGE',
        delta_quantity_base: 0,
      }).success,
    ).toBe(false);
  });
});
