import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateReceivablesAgeing } from '@/lib/utils/receivables';

export interface SupplierListParams {
  organizationId: string;
  search?: string;
  activeOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listSuppliers(supabase: SupabaseClient, params: SupplierListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize ?? 50));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('suppliers')
    .select(
      'id, code, name, contact_person, phone, email, address, payment_terms_days, opening_balance, outstanding_balance, is_active, created_at, updated_at',
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('name')
    .range(from, to);

  if (params.search?.trim()) {
    const term = params.search.trim();
    query = query.or(
      `name.ilike.%${term}%,code.ilike.%${term}%,contact_person.ilike.%${term}%,phone.ilike.%${term}%`,
    );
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

export async function getSupplierById(
  supabase: SupabaseClient,
  organizationId: string,
  supplierId: string,
) {
  const { data, error } = await supabase
    .from('suppliers')
    .select(
      'id, code, name, contact_person, phone, email, address, payment_terms_days, opening_balance, outstanding_balance, is_active, created_at, updated_at',
    )
    .eq('organization_id', organizationId)
    .eq('id', supplierId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export interface SupplierLedgerEntry {
  id: string;
  date: string;
  type: 'OPENING' | 'INVOICE' | 'PAYMENT' | 'RETURN';
  reference: string;
  description: string;
  debit: number; // Reduces payable (payments / returns)
  credit: number; // Increases payable (opening / purchase bills)
  runningBalance: number;
}

export async function getSupplierStatementData(
  supabase: SupabaseClient,
  organizationId: string,
  supplierId: string,
) {
  const [supplier, invoicesRes, paymentsRes, returnsRes, ordersRes] = await Promise.all([
    getSupplierById(supabase, organizationId, supplierId),
    supabase
      .from('purchase_invoices')
      .select(
        'id, invoice_number, supplier_invoice_ref, invoice_date, due_date, subtotal, discount_total, total_amount, paid_amount, status, created_at',
      )
      .eq('organization_id', organizationId)
      .eq('supplier_id', supplierId)
      .order('invoice_date', { ascending: false }),
    supabase
      .from('supplier_payments')
      .select(
        'id, payment_number, payment_date, payment_method, amount, allocated_amount, reference_number, status, created_at',
      )
      .eq('organization_id', organizationId)
      .eq('supplier_id', supplierId)
      .order('payment_date', { ascending: false }),
    supabase
      .from('purchase_returns')
      .select('id, return_number, return_date, total_amount, reason, status, created_at')
      .eq('organization_id', organizationId)
      .eq('supplier_id', supplierId)
      .order('return_date', { ascending: false }),
    supabase
      .from('purchase_orders')
      .select('id, po_number, order_date, expected_date, status, total_amount')
      .eq('organization_id', organizationId)
      .eq('supplier_id', supplierId)
      .order('order_date', { ascending: false })
      .limit(25),
  ]);

  const invoices = invoicesRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const returns = returnsRes.data ?? [];

  const opening = Number(supplier.opening_balance ?? 0);
  const rawEvents: Array<Omit<SupplierLedgerEntry, 'runningBalance'>> = [];

  if (opening !== 0) {
    rawEvents.push({
      id: `opening-${supplier.id}`,
      date: supplier.created_at.slice(0, 10),
      type: 'OPENING',
      reference: 'OPENING',
      description: 'Opening payable balance',
      debit: opening < 0 ? Math.abs(opening) : 0,
      credit: opening > 0 ? opening : 0,
    });
  }

  for (const inv of invoices) {
    if (inv.status === 'VOID') continue;
    rawEvents.push({
      id: inv.id,
      date: inv.invoice_date,
      type: 'INVOICE',
      reference: inv.invoice_number,
      description: inv.supplier_invoice_ref
        ? `Supplier bill (${inv.supplier_invoice_ref})`
        : 'Purchase invoice posted',
      debit: 0,
      credit: Number(inv.total_amount ?? 0),
    });
  }

  for (const pay of payments) {
    if (pay.status === 'REVERSED') continue;
    rawEvents.push({
      id: pay.id,
      date: pay.payment_date,
      type: 'PAYMENT',
      reference: pay.payment_number,
      description: `Supplier payment (${pay.payment_method}${pay.reference_number ? ` · ${pay.reference_number}` : ''})`,
      debit: Number(pay.amount ?? 0),
      credit: 0,
    });
  }

  for (const ret of returns) {
    if (ret.status === 'CANCELLED') continue;
    rawEvents.push({
      id: ret.id,
      date: ret.return_date,
      type: 'RETURN',
      reference: ret.return_number,
      description: ret.reason ? `Purchase return: ${ret.reason}` : 'Purchase return',
      debit: Number(ret.total_amount ?? 0),
      credit: 0,
    });
  }

  rawEvents.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const ledger: SupplierLedgerEntry[] = rawEvents.map((ev) => {
    running = Math.round((running + ev.credit - ev.debit) * 100) / 100;
    return { ...ev, runningBalance: running };
  });

  const ageingRes = calculateReceivablesAgeing(
    invoices.map((i) => ({
      id: i.id,
      invoice_number: i.invoice_number,
      customer_id: supplierId,
      invoice_date: i.invoice_date,
      due_date: i.due_date,
      total_amount: Number(i.total_amount ?? 0),
      paid_amount: Number(i.paid_amount ?? 0),
      status: i.status,
    })),
  );

  return {
    supplier,
    invoices,
    payments,
    returns,
    orders: ordersRes.data ?? [],
    ledger,
    ageing: ageingRes.summary,
  };
}

export async function getSupplierPayablesOverview(
  supabase: SupabaseClient,
  organizationId: string,
) {
  const [suppliersRes, billsRes, paymentsRes] = await Promise.all([
    supabase
      .from('suppliers')
      .select('id, code, name, phone, payment_terms_days, outstanding_balance, is_active')
      .eq('organization_id', organizationId)
      .order('outstanding_balance', { ascending: false }),
    supabase
      .from('purchase_invoices')
      .select('id, invoice_number, supplier_invoice_ref, supplier_id, invoice_date, due_date, total_amount, paid_amount, status, suppliers ( id, code, name )')
      .eq('organization_id', organizationId)
      .in('status', ['POSTED', 'PARTIALLY_PAID'])
      .order('due_date', { ascending: true }),
    supabase
      .from('supplier_payments')
      .select(
        `
        id, payment_number, supplier_id, payment_method, amount, allocated_amount,
        payment_date, reference_number, status, notes,
        suppliers ( id, code, name ),
        supplier_payment_allocations (
          id, amount, purchase_invoice_id,
          purchase_invoices ( id, invoice_number )
        )
      `,
      )
      .eq('organization_id', organizationId)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const suppliers = suppliersRes.data ?? [];
  const openBills = billsRes.data ?? [];
  const payments = paymentsRes.data ?? [];

  const totalPayables = suppliers.reduce(
    (sum, s) => sum + Number(s.outstanding_balance ?? 0),
    0,
  );
  const ageingRes = calculateReceivablesAgeing(
    openBills.map((b) => ({
      id: b.id,
      invoice_number: b.invoice_number,
      customer_id: b.supplier_id,
      invoice_date: b.invoice_date,
      due_date: b.due_date,
      total_amount: Number(b.total_amount ?? 0),
      paid_amount: Number(b.paid_amount ?? 0),
      status: b.status,
    })),
  );

  const ageing = ageingRes.summary;
  const overdueAmount =
    ageing.days1to30 + ageing.days31to60 + ageing.days61to90 + ageing.days90Plus;
  const totalPaidRecent = payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0);

  return {
    suppliers,
    openBills,
    payments,
    stats: {
      totalPayables,
      overdueAmount,
      openBillCount: openBills.length,
      totalPaidRecent,
    },
    ageing,
  };
}
