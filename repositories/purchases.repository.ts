import type { SupabaseClient } from '@supabase/supabase-js';

export async function getPurchasingFormOptions(supabase: SupabaseClient, organizationId: string) {
  const [suppliersRes, warehousesRes, productsRes, productUnitsRes, batchesRes] = await Promise.all([
    supabase
      .from('suppliers')
      .select('id, code, name, payment_terms_days, outstanding_balance')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('warehouses')
      .select('id, code, name, is_default')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('is_default', { ascending: false })
      .order('name'),
    supabase
      .from('products')
      .select(
        `
        id, sku, name, purchase_price, base_unit_id, default_purchase_unit_id, track_batches, track_expiry,
        units!products_base_unit_id_fkey ( id, short_code, name ),
        default_purchase_unit:units!products_default_purchase_unit_id_fkey ( id, short_code, name )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('product_units')
      .select('product_id, unit_id, conversion_factor, units ( id, short_code, name )')
      .eq('organization_id', organizationId),
    supabase
      .from('product_batches')
      .select('id, product_id, batch_number, expiry_date')
      .eq('organization_id', organizationId)
      .order('expiry_date', { ascending: true }),
  ]);

  return {
    suppliers: suppliersRes.data ?? [],
    warehouses: warehousesRes.data ?? [],
    products: productsRes.data ?? [],
    productUnits: productUnitsRes.data ?? [],
    batches: batchesRes.data ?? [],
  };
}

export async function listPurchaseOrders(
  supabase: SupabaseClient,
  organizationId: string,
  pageSize = 50,
) {
  const { data, error, count } = await supabase
    .from('purchase_orders')
    .select(
      `
      id, po_number, supplier_id, warehouse_id, status, order_date, expected_date,
      subtotal, discount_total, total_amount, notes, created_at,
      suppliers ( id, code, name ),
      warehouses ( id, code, name ),
      purchase_order_lines (
        id, product_id, unit_id, quantity, quantity_base, received_quantity_base, unit_cost, line_total,
        products ( id, sku, name ),
        units ( id, short_code, name )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', organizationId)
    .order('order_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(pageSize);

  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0 };
}

export async function listGoodsReceipts(
  supabase: SupabaseClient,
  organizationId: string,
  pageSize = 50,
) {
  const { data, error, count } = await supabase
    .from('goods_receipts')
    .select(
      `
      id, grn_number, purchase_order_id, supplier_id, warehouse_id, status,
      receipt_date, notes, confirmed_at, created_at,
      suppliers ( id, code, name ),
      warehouses ( id, code, name ),
      purchase_orders ( id, po_number ),
      goods_receipt_lines (
        id, product_id, unit_id, batch_number, expiry_date,
        received_quantity, received_quantity_base, damaged_quantity_base, unit_cost, line_total,
        products ( id, sku, name ),
        units ( id, short_code, name )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', organizationId)
    .order('receipt_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(pageSize);

  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0 };
}

export async function listPurchaseInvoices(
  supabase: SupabaseClient,
  organizationId: string,
  pageSize = 50,
) {
  const { data, error, count } = await supabase
    .from('purchase_invoices')
    .select(
      `
      id, invoice_number, supplier_invoice_ref, supplier_id, purchase_order_id, goods_receipt_id,
      status, invoice_date, due_date, subtotal, discount_total, total_amount, paid_amount, notes, created_at,
      suppliers ( id, code, name ),
      purchase_orders ( id, po_number ),
      goods_receipts ( id, grn_number ),
      purchase_invoice_lines (
        id, product_id, unit_id, quantity, quantity_base, unit_cost, line_total,
        products ( id, sku, name ),
        units ( id, short_code, name )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', organizationId)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(pageSize);

  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0 };
}

export async function listPurchaseReturns(
  supabase: SupabaseClient,
  organizationId: string,
  pageSize = 50,
) {
  const { data, error, count } = await supabase
    .from('purchase_returns')
    .select(
      `
      id, return_number, supplier_id, warehouse_id, purchase_invoice_id,
      status, return_date, total_amount, reason, created_at,
      suppliers ( id, code, name ),
      warehouses ( id, code, name ),
      purchase_invoices ( id, invoice_number ),
      purchase_return_lines (
        id, product_id, unit_id, batch_id, quantity, quantity_base, unit_cost, line_total,
        products ( id, sku, name ),
        units ( id, short_code, name )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', organizationId)
    .order('return_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(pageSize);

  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0 };
}
