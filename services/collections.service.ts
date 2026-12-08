import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  allocatePaymentSchema,
  applyCreditNoteSchema,
  recordPaymentSchema,
} from '@/lib/validations/sales';

export async function recordCustomerPayment(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof recordPaymentSchema>,
) {
  const { data, error } = await supabase.rpc('record_customer_payment', {
    p_org_id: organizationId,
    p_customer_id: input.customer_id,
    p_amount: input.amount,
    p_payment_method: input.payment_method,
    p_payment_date: input.payment_date || undefined,
    p_reference_number: input.reference_number || null,
    p_collector_name: input.collector_name || null,
    p_notes: input.notes || null,
    p_allocations: input.allocations,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function allocateUnallocatedPayment(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof allocatePaymentSchema>,
) {
  const { data, error } = await supabase.rpc('allocate_unallocated_payment', {
    p_org_id: organizationId,
    p_payment_id: input.payment_id,
    p_allocations: input.allocations,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function applyCreditNoteToInvoice(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof applyCreditNoteSchema>,
) {
  const { data, error } = await supabase.rpc('apply_credit_note_to_invoice', {
    p_org_id: organizationId,
    p_credit_note_id: input.credit_note_id,
    p_sales_invoice_id: input.sales_invoice_id,
    p_amount: input.amount ?? null,
  });

  if (error) throw new Error(error.message);
  return data;
}
