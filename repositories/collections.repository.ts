import type { SupabaseClient } from '@supabase/supabase-js';

export interface CollectionsListParams {
  organizationId: string;
  customerId?: string;
  paymentMethod?: string;
  unallocatedOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listCustomerPayments(supabase: SupabaseClient, params: CollectionsListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('payments')
    .select(
      `
      id, payment_number, customer_id, payment_method, amount,
      allocated_amount, unallocated_amount, payment_date, reference_number,
      collector_name, status, notes, created_at,
      customers ( id, code, name, phone ),
      payment_allocations (
        id, amount, sales_invoice_id,
        sales_invoices ( id, invoice_number, total_amount, paid_amount )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.customerId) {
    query = query.eq('customer_id', params.customerId);
  }
  if (params.paymentMethod && params.paymentMethod !== 'ALL') {
    query = query.eq('payment_method', params.paymentMethod);
  }
  if (params.unallocatedOnly) {
    query = query.gt('unallocated_amount', 0);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, page, pageSize };
}

export async function listOpenCreditNotes(supabase: SupabaseClient, organizationId: string, customerId?: string) {
  let query = supabase
    .from('credit_notes')
    .select(
      `
      id, credit_note_number, customer_id, sales_return_id, sales_invoice_id,
      amount, remaining_amount, issue_date, reason, status, created_at,
      customers ( id, code, name )
    `,
    )
    .eq('organization_id', organizationId)
    .eq('status', 'OPEN')
    .gt('remaining_amount', 0)
    .order('issue_date', { ascending: false });

  if (customerId) {
    query = query.eq('customer_id', customerId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getCollectionsDashboardStats(supabase: SupabaseClient, organizationId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('payments')
    .select('amount, allocated_amount, unallocated_amount, payment_method, payment_date, status')
    .eq('organization_id', organizationId)
    .eq('status', 'POSTED');

  if (error) throw new Error(error.message);
  const rows = data ?? [];

  const todayPayments = rows.filter((r) => r.payment_date === today);
  return {
    todayCollections: todayPayments.reduce((s, r) => s + Number(r.amount), 0),
    cashCollected: todayPayments
      .filter((r) => r.payment_method === 'CASH')
      .reduce((s, r) => s + Number(r.amount), 0),
    bankAndMfsCollected: todayPayments
      .filter((r) => r.payment_method === 'BANK_TRANSFER' || r.payment_method === 'MFS' || r.payment_method === 'CHEQUE')
      .reduce((s, r) => s + Number(r.amount), 0),
    totalUnallocated: rows.reduce((s, r) => s + Number(r.unallocated_amount), 0),
    totalCollectedAllTime: rows.reduce((s, r) => s + Number(r.amount), 0),
  };
}
