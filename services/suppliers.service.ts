import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  createSupplierSchema,
  recordSupplierPaymentSchema,
  updateSupplierSchema,
} from '@/lib/validations/purchases';

export async function createSupplierRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: z.infer<typeof createSupplierSchema>,
) {
  const { data, error } = await supabase
    .from('suppliers')
    .insert({
      organization_id: organizationId,
      code: input.code.trim(),
      name: input.name.trim(),
      contact_person: input.contactPerson || null,
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      payment_terms_days: input.paymentTermsDays,
      opening_balance: input.openingBalance,
      outstanding_balance: input.openingBalance,
      is_active: true,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create supplier');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'supplier.created',
    entity_type: 'supplier',
    entity_id: data.id,
    metadata: { code: data.code, name: data.name, opening_balance: input.openingBalance },
  });

  return data;
}

export async function updateSupplierRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  supplierId: string,
  input: z.infer<typeof updateSupplierSchema>,
) {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.contactPerson !== undefined) patch.contact_person = input.contactPerson || null;
  if (input.phone !== undefined) patch.phone = input.phone || null;
  if (input.email !== undefined) patch.email = input.email || null;
  if (input.address !== undefined) patch.address = input.address || null;
  if (input.paymentTermsDays !== undefined) patch.payment_terms_days = input.paymentTermsDays;
  if (input.isActive !== undefined) patch.is_active = input.isActive;

  const { data, error } = await supabase
    .from('suppliers')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', supplierId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update supplier');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'supplier.updated',
    entity_type: 'supplier',
    entity_id: supplierId,
    metadata: { name: data.name },
  });

  return data;
}

export async function recordSupplierPaymentRecord(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof recordSupplierPaymentSchema>,
) {
  const { data, error } = await supabase.rpc('record_supplier_payment', {
    p_org_id: organizationId,
    p_supplier_id: input.supplierId,
    p_amount: input.amount,
    p_payment_method: input.paymentMethod,
    p_payment_date: input.paymentDate || null,
    p_reference_number: input.referenceNumber || null,
    p_notes: input.notes || null,
    p_allocations: input.allocations.map((a) => ({
      purchase_invoice_id: a.purchaseInvoiceId,
      amount: a.amount,
    })),
    p_idempotency_key: input.idempotencyKey || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to record supplier payment');
  }
  return data;
}
