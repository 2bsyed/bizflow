import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateReceivablesAgeing, buildCustomerLedger } from '@/lib/utils/receivables';

export interface CustomerListParams {
  organizationId: string;
  search?: string;
  territory?: string;
  activeOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listCustomers(supabase: SupabaseClient, params: CustomerListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize ?? 50));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('customers')
    .select(
      `
      id, code, name, owner_name, phone, email, address, territory,
      price_list_id, assigned_sales_rep_id, credit_limit, payment_terms_days,
      opening_balance, outstanding_balance, is_active, created_at, updated_at,
      price_lists ( id, name )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('name')
    .range(from, to);

  if (params.search?.trim()) {
    const term = params.search.trim();
    query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%,phone.ilike.%${term}%,territory.ilike.%${term}%`);
  }
  if (params.territory?.trim()) {
    query = query.eq('territory', params.territory.trim());
  }
  if (params.activeOnly) {
    query = query.eq('is_active', true);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return {
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function getCustomerById(supabase: SupabaseClient, organizationId: string, customerId: string) {
  const { data, error } = await supabase
    .from('customers')
    .select(
      `
      id, code, name, owner_name, phone, email, address, territory,
      price_list_id, assigned_sales_rep_id, credit_limit, payment_terms_days,
      opening_balance, outstanding_balance, is_active, created_at, updated_at,
      price_lists ( id, name )
    `,
    )
    .eq('organization_id', organizationId)
    .eq('id', customerId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getCustomerStatementData(
  supabase: SupabaseClient,
  organizationId: string,
  customerId: string,
) {
  const [customer, invoicesRes, paymentsRes, creditNotesRes, ordersRes] = await Promise.all([
    getCustomerById(supabase, organizationId, customerId),
    supabase
      .from('sales_invoices')
      .select('id, invoice_number, invoice_date, due_date, subtotal, discount_total, total_amount, paid_amount, status, created_at')
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('invoice_date', { ascending: false }),
    supabase
      .from('payments')
      .select('id, payment_number, payment_date, payment_method, amount, allocated_amount, unallocated_amount, reference_number, status, created_at')
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('payment_date', { ascending: false }),
    supabase
      .from('credit_notes')
      .select('id, credit_note_number, issue_date, amount, remaining_amount, reason, status, sales_invoice_id, created_at')
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('issue_date', { ascending: false }),
    supabase
      .from('sales_orders')
      .select('id, order_number, order_date, status, total_amount')
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('order_date', { ascending: false })
      .limit(20),
  ]);

  if (invoicesRes.error) throw new Error(invoicesRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);
  if (creditNotesRes.error) throw new Error(creditNotesRes.error.message);
  if (ordersRes.error) throw new Error(ordersRes.error.message);

  const invoices = invoicesRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const creditNotes = creditNotesRes.data ?? [];
  const orders = ordersRes.data ?? [];

  const ledger = buildCustomerLedger({
    openingBalance: Number(customer.opening_balance ?? 0),
    customerCreatedAt: customer.created_at,
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoice_number: inv.invoice_number,
      invoice_date: inv.invoice_date,
      created_at: inv.created_at,
      total_amount: Number(inv.total_amount),
      status: inv.status,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      payment_number: p.payment_number,
      payment_date: p.payment_date,
      created_at: p.created_at,
      amount: Number(p.amount),
      payment_method: p.payment_method,
      status: p.status,
    })),
    creditNotes: creditNotes.map((cn) => ({
      id: cn.id,
      credit_note_number: cn.credit_note_number,
      issue_date: cn.issue_date,
      created_at: cn.created_at,
      amount: Number(cn.amount),
      reason: cn.reason,
      status: cn.status,
    })),
  });

  const ageing = calculateReceivablesAgeing(
    invoices.map((inv) => ({
      id: inv.id,
      invoice_number: inv.invoice_number,
      customer_id: customer.id,
      customer_name: customer.name,
      invoice_date: inv.invoice_date,
      due_date: inv.due_date,
      total_amount: Number(inv.total_amount),
      paid_amount: Number(inv.paid_amount),
      status: inv.status,
    })),
  );

  const totalPurchases = invoices
    .filter((i) => i.status !== 'VOID' && i.status !== 'DRAFT')
    .reduce((sum, i) => sum + Number(i.total_amount), 0);

  return {
    customer,
    invoices,
    payments,
    creditNotes,
    orders,
    ledger,
    ageing: ageing.summary,
    totalPurchases,
    lastPayment: payments.find((p) => p.status === 'POSTED') ?? null,
  };
}

export async function getReceivablesAgeingSummary(supabase: SupabaseClient, organizationId: string) {
  const [invoicesRes, customersRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select('id, invoice_number, customer_id, invoice_date, due_date, total_amount, paid_amount, status, customers ( id, name, code, credit_limit, outstanding_balance, territory )')
      .eq('organization_id', organizationId)
      .in('status', ['POSTED', 'PARTIALLY_PAID']),
    supabase
      .from('customers')
      .select('id, code, name, territory, credit_limit, outstanding_balance, payment_terms_days, is_active')
      .eq('organization_id', organizationId)
      .order('outstanding_balance', { ascending: false }),
  ]);

  if (invoicesRes.error) throw new Error(invoicesRes.error.message);
  if (customersRes.error) throw new Error(customersRes.error.message);

  const invoices = (invoicesRes.data ?? []).map((row) => {
    const cust = Array.isArray(row.customers) ? row.customers[0] : row.customers;
    return {
      id: row.id,
      invoice_number: row.invoice_number,
      customer_id: row.customer_id,
      customer_name: cust?.name ?? 'Customer',
      invoice_date: row.invoice_date,
      due_date: row.due_date,
      total_amount: Number(row.total_amount),
      paid_amount: Number(row.paid_amount),
      status: row.status,
    };
  });

  const ageing = calculateReceivablesAgeing(invoices);
  return {
    ...ageing,
    customers: customersRes.data ?? [],
  };
}

export async function listPriceLists(supabase: SupabaseClient, organizationId: string) {
  const { data, error } = await supabase
    .from('price_lists')
    .select(
      `
      id, name, description, is_default, is_active, created_at,
      price_list_items (
        id, product_id, unit_id, unit_price,
        products ( id, name, sku ),
        units ( id, name, short_code )
      )
    `,
    )
    .eq('organization_id', organizationId)
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}
