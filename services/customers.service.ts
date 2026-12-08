import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  createCustomerSchema,
  updateCustomerSchema,
  upsertPriceListSchema,
} from '@/lib/validations/sales';

export async function createCustomer(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: z.infer<typeof createCustomerSchema>,
) {
  const { data, error } = await supabase
    .from('customers')
    .insert({
      organization_id: organizationId,
      code: input.code,
      name: input.name,
      owner_name: input.owner_name || null,
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      territory: input.territory || null,
      price_list_id: input.price_list_id || null,
      assigned_sales_rep_id: input.assigned_sales_rep_id || null,
      credit_limit: input.credit_limit,
      payment_terms_days: input.payment_terms_days,
      opening_balance: input.opening_balance,
      outstanding_balance: input.opening_balance,
      is_active: input.is_active,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'customer.created',
    entity_type: 'customer',
    entity_id: data.id,
    metadata: {
      code: data.code,
      name: data.name,
      credit_limit: data.credit_limit,
      opening_balance: data.opening_balance,
    },
  });

  return data;
}

export async function updateCustomer(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  customerId: string,
  input: z.infer<typeof updateCustomerSchema>,
) {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.code !== undefined) payload.code = input.code;
  if (input.name !== undefined) payload.name = input.name;
  if (input.owner_name !== undefined) payload.owner_name = input.owner_name || null;
  if (input.phone !== undefined) payload.phone = input.phone || null;
  if (input.email !== undefined) payload.email = input.email || null;
  if (input.address !== undefined) payload.address = input.address || null;
  if (input.territory !== undefined) payload.territory = input.territory || null;
  if (input.price_list_id !== undefined) payload.price_list_id = input.price_list_id || null;
  if (input.assigned_sales_rep_id !== undefined)
    payload.assigned_sales_rep_id = input.assigned_sales_rep_id || null;
  if (input.credit_limit !== undefined) payload.credit_limit = input.credit_limit;
  if (input.payment_terms_days !== undefined) payload.payment_terms_days = input.payment_terms_days;
  if (input.is_active !== undefined) payload.is_active = input.is_active;

  const { data, error } = await supabase
    .from('customers')
    .update(payload)
    .eq('organization_id', organizationId)
    .eq('id', customerId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'customer.updated',
    entity_type: 'customer',
    entity_id: customerId,
    metadata: { updated_fields: Object.keys(payload) },
  });

  return data;
}

export async function upsertPriceList(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: z.infer<typeof upsertPriceListSchema>,
) {
  if (input.is_default) {
    await supabase
      .from('price_lists')
      .update({ is_default: false })
      .eq('organization_id', organizationId);
  }

  let priceListId = input.id;
  if (priceListId) {
    const { data, error } = await supabase
      .from('price_lists')
      .update({
        name: input.name,
        description: input.description || null,
        is_default: input.is_default,
        is_active: input.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', organizationId)
      .eq('id', priceListId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    priceListId = data.id;
  } else {
    const { data, error } = await supabase
      .from('price_lists')
      .insert({
        organization_id: organizationId,
        name: input.name,
        description: input.description || null,
        is_default: input.is_default,
        is_active: input.is_active,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    priceListId = data.id;
  }

  if (input.items.length > 0) {
    const rows = input.items.map((item) => ({
      organization_id: organizationId,
      price_list_id: priceListId,
      product_id: item.product_id,
      unit_id: item.unit_id || null,
      unit_price: item.unit_price,
    }));

    const { error: itemsError } = await supabase
      .from('price_list_items')
      .upsert(rows, { onConflict: 'price_list_id,product_id' });
    if (itemsError) throw new Error(itemsError.message);
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: input.id ? 'price_list.updated' : 'price_list.created',
    entity_type: 'price_list',
    entity_id: priceListId,
    metadata: { name: input.name, item_count: input.items.length },
  });

  return { id: priceListId };
}
