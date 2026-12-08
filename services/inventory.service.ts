import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  adjustStockSchema,
  createBrandSchema,
  createCategorySchema,
  createProductSchema,
  createUnitSchema,
  createWarehouseSchema,
  dispatchStockSchema,
  receiveStockSchema,
  returnStockSchema,
  transferStockSchema,
  updateProductSchema,
} from '@/lib/validations/inventory';
import { listStockOverview } from '@/repositories/inventory.repository';

export async function createCategory(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createCategorySchema>,
) {
  const { data, error } = await supabase
    .from('product_categories')
    .insert({ organization_id: organizationId, name: input.name })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function createBrand(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createBrandSchema>,
) {
  const { data, error } = await supabase
    .from('brands')
    .insert({
      organization_id: organizationId,
      name: input.name,
      code: input.code || null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function createUnit(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createUnitSchema>,
) {
  const { data, error } = await supabase
    .from('units')
    .insert({
      organization_id: organizationId,
      name: input.name,
      short_code: input.short_code,
      is_base: input.is_base,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function createWarehouse(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: z.infer<typeof createWarehouseSchema>,
) {
  if (input.is_default) {
    await supabase
      .from('warehouses')
      .update({ is_default: false })
      .eq('organization_id', organizationId);
  }

  const { data, error } = await supabase
    .from('warehouses')
    .insert({
      organization_id: organizationId,
      code: input.code,
      name: input.name,
      address: input.address || null,
      city: input.city || null,
      manager_name: input.manager_name || null,
      phone: input.phone || null,
      is_default: Boolean(input.is_default),
    })
    .select()
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to create warehouse');

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'warehouse.created',
    entity_type: 'warehouse',
    entity_id: data.id,
    metadata: { code: data.code, name: data.name },
  });

  return data;
}

export async function createProductWithConversions(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: z.infer<typeof createProductSchema>,
) {
  const { data: product, error } = await supabase
    .from('products')
    .insert({
      organization_id: organizationId,
      sku: input.sku,
      barcode: input.barcode || null,
      name: input.name,
      description: input.description || null,
      brand_id: input.brand_id || null,
      category_id: input.category_id || null,
      base_unit_id: input.base_unit_id,
      default_purchase_unit_id: input.default_purchase_unit_id || input.base_unit_id,
      default_selling_unit_id: input.default_selling_unit_id || input.base_unit_id,
      purchase_price: input.purchase_price,
      selling_price: input.selling_price,
      reorder_threshold: input.reorder_threshold,
      track_batches: input.track_batches,
      track_expiry: input.track_expiry,
      is_active: input.is_active,
    })
    .select()
    .single();

  if (error || !product) {
    throw new Error(error?.message ?? 'Failed to create product');
  }

  if (input.conversions && input.conversions.length > 0) {
    const rows = input.conversions
      .filter((c) => c.unit_id !== input.base_unit_id)
      .map((c) => ({
        organization_id: organizationId,
        product_id: product.id,
        unit_id: c.unit_id,
        conversion_factor: c.conversion_factor,
        is_purchase_unit: c.is_purchase_unit,
        is_selling_unit: c.is_selling_unit,
        purchase_price: c.purchase_price ?? null,
        selling_price: c.selling_price ?? null,
      }));

    if (rows.length > 0) {
      const { error: convErr } = await supabase.from('product_units').insert(rows);
      if (convErr) throw new Error(convErr.message);
    }
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'product.created',
    entity_type: 'product',
    entity_id: product.id,
    metadata: { sku: product.sku, name: product.name },
  });

  return product;
}

export async function updateProductWithConversions(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  productId: string,
  input: z.infer<typeof updateProductSchema>,
) {
  const updates: Record<string, unknown> = {};
  if (input.sku !== undefined) updates.sku = input.sku;
  if (input.barcode !== undefined) updates.barcode = input.barcode || null;
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description || null;
  if (input.brand_id !== undefined) updates.brand_id = input.brand_id || null;
  if (input.category_id !== undefined) updates.category_id = input.category_id || null;
  if (input.base_unit_id !== undefined) updates.base_unit_id = input.base_unit_id;
  if (input.default_purchase_unit_id !== undefined)
    updates.default_purchase_unit_id = input.default_purchase_unit_id || null;
  if (input.default_selling_unit_id !== undefined)
    updates.default_selling_unit_id = input.default_selling_unit_id || null;
  if (input.purchase_price !== undefined) updates.purchase_price = input.purchase_price;
  if (input.selling_price !== undefined) updates.selling_price = input.selling_price;
  if (input.reorder_threshold !== undefined) updates.reorder_threshold = input.reorder_threshold;
  if (input.track_batches !== undefined) updates.track_batches = input.track_batches;
  if (input.track_expiry !== undefined) updates.track_expiry = input.track_expiry;
  if (input.is_active !== undefined) updates.is_active = input.is_active;

  const { data: product, error } = await supabase
    .from('products')
    .update(updates)
    .eq('id', productId)
    .eq('organization_id', organizationId)
    .select()
    .single();

  if (error || !product) {
    throw new Error(error?.message ?? 'Failed to update product');
  }

  if (input.conversions) {
    await supabase
      .from('product_units')
      .delete()
      .eq('organization_id', organizationId)
      .eq('product_id', productId);

    const rows = input.conversions
      .filter((c) => c.unit_id !== product.base_unit_id)
      .map((c) => ({
        organization_id: organizationId,
        product_id: productId,
        unit_id: c.unit_id,
        conversion_factor: c.conversion_factor,
        is_purchase_unit: c.is_purchase_unit,
        is_selling_unit: c.is_selling_unit,
        purchase_price: c.purchase_price ?? null,
        selling_price: c.selling_price ?? null,
      }));

    if (rows.length > 0) {
      const { error: convErr } = await supabase.from('product_units').insert(rows);
      if (convErr) throw new Error(convErr.message);
    }
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'product.updated',
    entity_type: 'product',
    entity_id: productId,
    metadata: { sku: product.sku, name: product.name },
  });

  return product;
}

export async function receiveInventoryStock(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof receiveStockSchema>,
) {
  const { data, error } = await supabase.rpc('receive_inventory_stock', {
    p_org_id: organizationId,
    p_warehouse_id: input.warehouse_id,
    p_product_id: input.product_id,
    p_unit_id: input.unit_id,
    p_quantity: input.quantity,
    p_unit_cost_per_selected_unit: input.unit_cost,
    p_batch_number: input.batch_number || 'DEFAULT',
    p_expiry_date: input.expiry_date || null,
    p_manufactured_date: input.manufactured_date || null,
    p_reference_type: 'DIRECT_RECEIPT',
    p_reference_id: null,
    p_reference_number: input.reference_number || null,
    p_notes: input.notes || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function dispatchInventoryStock(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof dispatchStockSchema>,
) {
  const { data, error } = await supabase.rpc('dispatch_inventory_stock', {
    p_org_id: organizationId,
    p_warehouse_id: input.warehouse_id,
    p_product_id: input.product_id,
    p_unit_id: input.unit_id,
    p_quantity: input.quantity,
    p_batch_id: input.batch_id || null,
    p_reference_type: 'DIRECT_DISPATCH',
    p_reference_id: null,
    p_reference_number: input.reference_number || null,
    p_notes: input.notes || null,
    p_allow_negative_override: Boolean(input.allow_negative_override),
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function returnInventoryStock(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof returnStockSchema>,
) {
  const { data, error } = await supabase.rpc('return_inventory_stock', {
    p_org_id: organizationId,
    p_warehouse_id: input.warehouse_id,
    p_product_id: input.product_id,
    p_unit_id: input.unit_id,
    p_quantity: input.quantity,
    p_batch_id: input.batch_id || null,
    p_return_kind: input.return_kind,
    p_condition: input.condition,
    p_reference_number: input.reference_number || null,
    p_notes: input.notes || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function transferInventoryStock(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof transferStockSchema>,
) {
  const { data, error } = await supabase.rpc('execute_stock_transfer', {
    p_org_id: organizationId,
    p_from_warehouse_id: input.from_warehouse_id,
    p_to_warehouse_id: input.to_warehouse_id,
    p_product_id: input.product_id,
    p_unit_id: input.unit_id,
    p_quantity: input.quantity,
    p_batch_id: input.batch_id || null,
    p_notes: input.notes || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function adjustInventoryStock(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof adjustStockSchema>,
) {
  const { data, error } = await supabase.rpc('execute_stock_adjustment', {
    p_org_id: organizationId,
    p_warehouse_id: input.warehouse_id,
    p_product_id: input.product_id,
    p_reason_type: input.reason_type,
    p_delta_quantity_base: input.delta_quantity_base,
    p_batch_id: input.batch_id || null,
    p_unit_cost: input.unit_cost ?? null,
    p_notes: input.notes || null,
    p_allow_negative_override: Boolean(input.allow_negative_override),
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function getComputedInventorySummary(
  supabase: SupabaseClient,
  organizationId: string,
  warehouseId?: string,
) {
  const { products, balances } = await listStockOverview(supabase, organizationId, warehouseId);
  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const balancesByProduct = new Map<string, typeof balances>();
  for (const b of balances) {
    const pid = b.product_id as string;
    const list = balancesByProduct.get(pid) ?? [];
    list.push(b);
    balancesByProduct.set(pid, list);
  }

  let totalValuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;

  const rows = products.map((p) => {
    const prodBalances = balancesByProduct.get(p.id as string) ?? [];
    const totalOnHand = prodBalances.reduce(
      (sum, b) => sum + Number(b.quantity_on_hand ?? 0),
      0,
    );
    const totalValue = prodBalances.reduce(
      (sum, b) => sum + Number(b.quantity_on_hand ?? 0) * Number(b.weighted_avg_cost ?? 0),
      0,
    );

    let hasExpiringSoon = false;
    let hasExpired = false;

    for (const b of prodBalances) {
      if (Number(b.quantity_on_hand ?? 0) <= 0) continue;
      const batch = Array.isArray(b.product_batches) ? b.product_batches[0] : b.product_batches;
      const expiryStr = batch?.expiry_date as string | null | undefined;
      if (expiryStr) {
        const expDate = new Date(expiryStr);
        if (expDate < now) {
          hasExpired = true;
        } else if (expDate <= in30Days) {
          hasExpiringSoon = true;
        }
      }
    }

    totalValuation += totalValue;
    const reorder = Number(p.reorder_threshold ?? 0);
    const isOut = totalOnHand <= 0;
    const isLow = !isOut && reorder > 0 && totalOnHand <= reorder;

    if (isOut) outOfStockCount += 1;
    if (isLow) lowStockCount += 1;
    if (hasExpiringSoon) expiringSoonCount += 1;
    if (hasExpired) expiredCount += 1;

    return {
      product: p,
      totalOnHand,
      totalValue,
      isOut,
      isLow,
      hasExpiringSoon,
      hasExpired,
      balances: prodBalances,
    };
  });

  return {
    kpis: {
      totalProducts: products.length,
      totalValuation,
      lowStockCount,
      outOfStockCount,
      expiringSoonCount,
      expiredCount,
    },
    rows,
  };
}
