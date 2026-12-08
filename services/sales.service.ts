import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  createSalesInvoiceSchema,
  createSalesOrderSchema,
  createSalesReturnSchema,
  dispatchDeliverySchema,
} from '@/lib/validations/sales';

export async function resolveCustomerUnitPrice(
  supabase: SupabaseClient,
  organizationId: string,
  customerId: string,
  productId: string,
  unitId: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('resolve_customer_unit_price', {
    p_org_id: organizationId,
    p_customer_id: customerId,
    p_product_id: productId,
    p_unit_id: unitId,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export async function createSalesOrder(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createSalesOrderSchema>,
) {
  const { data, error } = await supabase.rpc('create_sales_order', {
    p_org_id: organizationId,
    p_customer_id: input.customer_id,
    p_warehouse_id: input.warehouse_id,
    p_order_date: input.order_date || undefined,
    p_delivery_date: input.delivery_date || null,
    p_sales_rep_id: input.sales_rep_id || null,
    p_notes: input.notes || null,
    p_lines: input.lines,
    p_status: input.status,
    p_credit_override: input.credit_override,
    p_credit_override_reason: input.credit_override_reason || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function createSalesInvoice(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createSalesInvoiceSchema>,
) {
  const { data, error } = await supabase.rpc('create_sales_invoice', {
    p_org_id: organizationId,
    p_customer_id: input.customer_id,
    p_warehouse_id: input.warehouse_id,
    p_sales_order_id: input.sales_order_id || null,
    p_invoice_date: input.invoice_date || undefined,
    p_due_date: input.due_date || null,
    p_notes: input.notes || null,
    p_lines: input.lines && input.lines.length > 0 ? input.lines : null,
    p_credit_override: input.credit_override,
    p_credit_override_reason: input.credit_override_reason || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function dispatchSalesDelivery(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof dispatchDeliverySchema>,
) {
  const { data, error } = await supabase.rpc('dispatch_sales_delivery', {
    p_org_id: organizationId,
    p_warehouse_id: input.warehouse_id || null,
    p_sales_order_id: input.sales_order_id || null,
    p_sales_invoice_id: input.sales_invoice_id || null,
    p_dispatch_date: input.dispatch_date || undefined,
    p_driver_name: input.driver_name || null,
    p_vehicle_number: input.vehicle_number || null,
    p_notes: input.notes || null,
    p_lines: input.lines,
    p_allow_negative_override: input.allow_negative_override,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function createSalesReturnWithCreditNote(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createSalesReturnSchema>,
) {
  const { data, error } = await supabase.rpc('create_sales_return_with_credit_note', {
    p_org_id: organizationId,
    p_customer_id: input.customer_id,
    p_warehouse_id: input.warehouse_id,
    p_sales_invoice_id: input.sales_invoice_id || null,
    p_return_date: input.return_date || undefined,
    p_reason: input.reason || null,
    p_lines: input.lines,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}
