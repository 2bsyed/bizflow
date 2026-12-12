export interface PurchasingSupplierOption {
  id: string;
  code: string;
  name: string;
  payment_terms_days?: number;
  outstanding_balance?: number;
}

export interface PurchasingWarehouseOption {
  id: string;
  code: string;
  name: string;
  is_default?: boolean;
}

export interface PurchasingUnitRef {
  id: string;
  short_code: string;
  name: string;
}

export interface PurchasingProductOption {
  id: string;
  sku: string;
  name: string;
  purchase_price: number;
  base_unit_id: string;
  default_purchase_unit_id: string | null;
  units?: PurchasingUnitRef | PurchasingUnitRef[] | null;
  default_purchase_unit?: PurchasingUnitRef | PurchasingUnitRef[] | null;
}

export interface PurchasingProductUnitOption {
  product_id: string;
  unit_id: string;
  conversion_factor: number;
  units?: PurchasingUnitRef | PurchasingUnitRef[] | null;
}

export interface PurchasingBatchOption {
  id: string;
  product_id: string;
  batch_number: string;
  expiry_date: string | null;
}

export function unwrapRef<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function getProductPurchaseUnits(
  product: PurchasingProductOption,
  conversions: PurchasingProductUnitOption[],
): Array<{ id: string; short_code: string; factor: number }> {
  const result: Array<{ id: string; short_code: string; factor: number }> = [];
  const base = unwrapRef(product.units);
  if (base) {
    result.push({ id: base.id, short_code: base.short_code, factor: 1 });
  }
  for (const conv of conversions) {
    if (conv.product_id === product.id && conv.unit_id !== product.base_unit_id) {
      const u = unwrapRef(conv.units);
      if (u) {
        result.push({
          id: u.id,
          short_code: u.short_code,
          factor: Number(conv.conversion_factor || 1),
        });
      }
    }
  }
  return result;
}
