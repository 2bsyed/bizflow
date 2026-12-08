import type { SupabaseClient } from '@supabase/supabase-js';

export async function getSalesFormOptions(supabase: SupabaseClient, organizationId: string) {
  const [customersRes, warehousesRes, productsRes, unitsRes] = await Promise.all([
    supabase
      .from('customers')
      .select('id, code, name, credit_limit, outstanding_balance, payment_terms_days, price_list_id')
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
        id, sku, name, base_unit_id, default_selling_unit_id, selling_price,
        base_unit:units!products_base_unit_id_fkey ( id, name, short_code ),
        product_units ( id, unit_id, conversion_factor, selling_price, units ( id, name, short_code ) )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('units')
      .select('id, name, short_code, is_base')
      .eq('organization_id', organizationId)
      .order('name'),
  ]);

  if (customersRes.error) throw new Error(customersRes.error.message);
  if (warehousesRes.error) throw new Error(warehousesRes.error.message);
  if (productsRes.error) throw new Error(productsRes.error.message);
  if (unitsRes.error) throw new Error(unitsRes.error.message);

  return {
    customers: customersRes.data ?? [],
    warehouses: warehousesRes.data ?? [],
    products: productsRes.data ?? [],
    units: unitsRes.data ?? [],
  };
}
