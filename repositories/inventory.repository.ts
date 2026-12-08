import type { SupabaseClient } from '@supabase/supabase-js';

export interface ProductListParams {
  organizationId: string;
  search?: string;
  categoryId?: string;
  brandId?: string;
  page?: number;
  pageSize?: number;
}

export async function listCategories(supabase: SupabaseClient, organizationId: string) {
  const { data, error } = await supabase
    .from('product_categories')
    .select('id, name, is_active')
    .eq('organization_id', organizationId)
    .order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listBrands(supabase: SupabaseClient, organizationId: string) {
  const { data, error } = await supabase
    .from('brands')
    .select('id, name, code, is_active')
    .eq('organization_id', organizationId)
    .order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listUnits(supabase: SupabaseClient, organizationId: string) {
  const { data, error } = await supabase
    .from('units')
    .select('id, name, short_code, is_base')
    .eq('organization_id', organizationId)
    .order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listWarehouses(supabase: SupabaseClient, organizationId: string) {
  const { data, error } = await supabase
    .from('warehouses')
    .select('id, code, name, address, city, manager_name, phone, is_default, is_active, created_at')
    .eq('organization_id', organizationId)
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listProducts(supabase: SupabaseClient, params: ProductListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('products')
    .select(
      `
      id, sku, barcode, name, description, purchase_price, selling_price, reorder_threshold,
      track_batches, track_expiry, is_active, created_at, updated_at,
      brand_id, category_id, base_unit_id, default_purchase_unit_id, default_selling_unit_id,
      brands ( id, name ),
      product_categories ( id, name ),
      base_unit:units!products_base_unit_id_fkey ( id, name, short_code ),
      product_units ( id, unit_id, conversion_factor, is_purchase_unit, is_selling_unit, purchase_price, selling_price, units ( id, name, short_code ) )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.search) {
    const term = params.search.trim();
    query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%`);
  }
  if (params.categoryId) {
    query = query.eq('category_id', params.categoryId);
  }
  if (params.brandId) {
    query = query.eq('brand_id', params.brandId);
  }

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return {
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function getProductDetails(
  supabase: SupabaseClient,
  organizationId: string,
  productId: string,
) {
  const [{ data: product, error }, { data: balances }, { data: batches }, { data: movements }] =
    await Promise.all([
      supabase
        .from('products')
        .select(
          `
          *,
          brands ( id, name ),
          product_categories ( id, name ),
          base_unit:units!products_base_unit_id_fkey ( id, name, short_code ),
          product_units ( id, unit_id, conversion_factor, is_purchase_unit, is_selling_unit, purchase_price, selling_price, units ( id, name, short_code ) )
        `,
        )
        .eq('organization_id', organizationId)
        .eq('id', productId)
        .single(),
      supabase
        .from('stock_balances')
        .select(
          `
          id, warehouse_id, batch_id, quantity_on_hand, quantity_reserved, weighted_avg_cost, updated_at,
          warehouses ( id, code, name ),
          product_batches ( id, batch_number, expiry_date, manufactured_date, unit_cost )
        `,
        )
        .eq('organization_id', organizationId)
        .eq('product_id', productId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('product_batches')
        .select('id, batch_number, manufactured_date, expiry_date, unit_cost, created_at')
        .eq('organization_id', organizationId)
        .eq('product_id', productId)
        .order('expiry_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('stock_movements')
        .select(
          `
          id, warehouse_id, batch_id, movement_type, quantity_base, unit_cost, total_cost,
          reference_type, reference_number, notes, occurred_at,
          warehouses ( id, code, name ),
          product_batches ( id, batch_number, expiry_date )
        `,
        )
        .eq('organization_id', organizationId)
        .eq('product_id', productId)
        .order('occurred_at', { ascending: false })
        .limit(50),
    ]);

  if (error || !product) {
    throw new Error('Product not found');
  }

  return {
    product,
    balances: balances ?? [],
    batches: batches ?? [],
    movements: movements ?? [],
  };
}

export async function listStockOverview(
  supabase: SupabaseClient,
  organizationId: string,
  warehouseId?: string,
) {
  let balancesQuery = supabase
    .from('stock_balances')
    .select(
      `
      id, warehouse_id, product_id, batch_id, quantity_on_hand, quantity_reserved, weighted_avg_cost, updated_at,
      warehouses ( id, code, name ),
      product_batches ( id, batch_number, expiry_date )
    `,
    )
    .eq('organization_id', organizationId);

  if (warehouseId) {
    balancesQuery = balancesQuery.eq('warehouse_id', warehouseId);
  }

  const [{ data: products, error: prodErr }, { data: balances, error: balErr }] = await Promise.all([
    supabase
      .from('products')
      .select(
        `
        id, sku, barcode, name, purchase_price, selling_price, reorder_threshold,
        track_batches, track_expiry, is_active, brand_id, category_id, base_unit_id,
        brands ( id, name ),
        product_categories ( id, name ),
        base_unit:units!products_base_unit_id_fkey ( id, name, short_code ),
        product_units ( unit_id, conversion_factor, units ( id, name, short_code ) )
      `,
      )
      .eq('organization_id', organizationId)
      .order('name'),
    balancesQuery,
  ]);

  if (prodErr) throw new Error(prodErr.message);
  if (balErr) throw new Error(balErr.message);

  return {
    products: products ?? [],
    balances: balances ?? [],
  };
}

export async function listStockMovements(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    warehouseId?: string;
    productId?: string;
    movementType?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 30));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('stock_movements')
    .select(
      `
      id, warehouse_id, product_id, batch_id, movement_type, quantity_base, unit_cost, total_cost,
      reference_type, reference_number, notes, occurred_at,
      products ( id, sku, name, base_unit:units!products_base_unit_id_fkey ( short_code ) ),
      warehouses ( id, code, name ),
      product_batches ( id, batch_number, expiry_date )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('occurred_at', { ascending: false })
    .range(from, to);

  if (params.warehouseId) query = query.eq('warehouse_id', params.warehouseId);
  if (params.productId) query = query.eq('product_id', params.productId);
  if (params.movementType) query = query.eq('movement_type', params.movementType);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return {
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function listBatchesWithStock(
  supabase: SupabaseClient,
  organizationId: string,
  warehouseId?: string,
) {
  let query = supabase
    .from('stock_balances')
    .select(
      `
      id, warehouse_id, product_id, batch_id, quantity_on_hand, weighted_avg_cost, updated_at,
      warehouses ( id, code, name ),
      products ( id, sku, name, base_unit:units!products_base_unit_id_fkey ( short_code ) ),
      product_batches ( id, batch_number, manufactured_date, expiry_date, unit_cost )
    `,
    )
    .eq('organization_id', organizationId)
    .not('batch_id', 'is', null)
    .order('updated_at', { ascending: false });

  if (warehouseId) {
    query = query.eq('warehouse_id', warehouseId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}
