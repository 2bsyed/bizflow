import type { SupabaseClient } from '@supabase/supabase-js';

export interface SalesListParams {
  organizationId: string;
  search?: string;
  status?: string;
  customerId?: string;
  page?: number;
  pageSize?: number;
}

export async function listSalesOrders(supabase: SupabaseClient, params: SalesListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('sales_orders')
    .select(
      `
      id, order_number, customer_id, warehouse_id, sales_rep_id, status,
      order_date, delivery_date, subtotal, discount_total, total_amount,
      credit_override_approved, credit_override_reason, notes, created_at,
      customers ( id, code, name, phone, territory ),
      warehouses ( id, code, name ),
      sales_order_lines (
        id, product_id, unit_id, quantity, quantity_base, delivered_quantity_base,
        unit_price, discount_amount, line_total,
        products ( id, sku, name ),
        units ( id, name, short_code )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.status && params.status !== 'ALL') {
    query = query.eq('status', params.status);
  }
  if (params.customerId) {
    query = query.eq('customer_id', params.customerId);
  }
  if (params.search?.trim()) {
    const term = params.search.trim();
    query = query.or(`order_number.ilike.%${term}%`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, page, pageSize };
}

export async function listSalesInvoices(supabase: SupabaseClient, params: SalesListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('sales_invoices')
    .select(
      `
      id, invoice_number, sales_order_id, customer_id, warehouse_id, status,
      invoice_date, due_date, subtotal, discount_total, total_amount, cogs_total,
      paid_amount, notes, created_at,
      customers ( id, code, name, phone, territory ),
      warehouses ( id, code, name ),
      sales_orders ( id, order_number, status )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.status && params.status !== 'ALL') {
    query = query.eq('status', params.status);
  }
  if (params.customerId) {
    query = query.eq('customer_id', params.customerId);
  }
  if (params.search?.trim()) {
    const term = params.search.trim();
    query = query.or(`invoice_number.ilike.%${term}%`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, page, pageSize };
}

export async function getSalesInvoiceDetail(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
) {
  const [invoiceRes, deliveriesRes, allocationsRes, creditNotesRes, returnsRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select(
        `
        id, invoice_number, sales_order_id, customer_id, warehouse_id, status,
        invoice_date, due_date, subtotal, discount_total, total_amount, cogs_total,
        paid_amount, notes, created_at,
        customers ( id, code, name, owner_name, phone, address, territory, credit_limit, outstanding_balance ),
        warehouses ( id, code, name ),
        sales_orders (
          id, order_number, status,
          sales_order_lines ( id, product_id, unit_id, quantity, quantity_base, delivered_quantity_base, unit_price, products ( id, sku, name ), units ( id, name, short_code ) )
        ),
        sales_invoice_lines (
          id, sales_order_line_id, product_id, unit_id, quantity, quantity_base, unit_price, discount_amount, unit_cost, line_total,
          products ( id, sku, name ),
          units ( id, name, short_code )
        )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('id', invoiceId)
      .single(),
    supabase
      .from('deliveries')
      .select(
        `
        id, delivery_number, sales_order_id, sales_invoice_id, status, dispatch_date,
        driver_name, vehicle_number, notes, created_at,
        delivery_lines (
          id, product_id, unit_id, quantity, quantity_base, unit_cost,
          products ( id, sku, name ),
          units ( id, name, short_code )
        )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('sales_invoice_id', invoiceId)
      .order('created_at', { ascending: false }),
    supabase
      .from('payment_allocations')
      .select(
        `
        id, amount, created_at,
        payments ( id, payment_number, payment_method, payment_date, amount, status, reference_number )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('sales_invoice_id', invoiceId),
    supabase
      .from('credit_notes')
      .select('id, credit_note_number, amount, remaining_amount, issue_date, status, reason')
      .eq('organization_id', organizationId)
      .eq('sales_invoice_id', invoiceId),
    supabase
      .from('sales_returns')
      .select('id, return_number, return_date, total_amount, status, reason')
      .eq('organization_id', organizationId)
      .eq('sales_invoice_id', invoiceId),
  ]);

  if (invoiceRes.error) throw new Error(invoiceRes.error.message);
  if (deliveriesRes.error) throw new Error(deliveriesRes.error.message);
  if (allocationsRes.error) throw new Error(allocationsRes.error.message);
  if (creditNotesRes.error) throw new Error(creditNotesRes.error.message);
  if (returnsRes.error) throw new Error(returnsRes.error.message);

  let orderDeliveries = deliveriesRes.data ?? [];
  if (invoiceRes.data.sales_order_id) {
    const { data: extraDeliveries, error: extraErr } = await supabase
      .from('deliveries')
      .select(
        `
        id, delivery_number, sales_order_id, sales_invoice_id, status, dispatch_date,
        driver_name, vehicle_number, notes, created_at,
        delivery_lines (
          id, product_id, unit_id, quantity, quantity_base, unit_cost,
          products ( id, sku, name ),
          units ( id, name, short_code )
        )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('sales_order_id', invoiceRes.data.sales_order_id)
      .order('created_at', { ascending: false });
    if (!extraErr && extraDeliveries) {
      const seen = new Set(orderDeliveries.map((d) => d.id));
      for (const d of extraDeliveries) {
        if (!seen.has(d.id)) orderDeliveries.push(d);
      }
      orderDeliveries = orderDeliveries.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
  }

  return {
    invoice: invoiceRes.data,
    deliveries: orderDeliveries,
    allocations: allocationsRes.data ?? [],
    creditNotes: creditNotesRes.data ?? [],
    returns: returnsRes.data ?? [],
  };
}

export async function listDeliveries(supabase: SupabaseClient, params: SalesListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('deliveries')
    .select(
      `
      id, delivery_number, sales_order_id, sales_invoice_id, customer_id, warehouse_id,
      status, dispatch_date, driver_name, vehicle_number, notes, created_at,
      customers ( id, code, name ),
      warehouses ( id, code, name ),
      sales_orders ( id, order_number, status ),
      sales_invoices ( id, invoice_number, status ),
      delivery_lines (
        id, product_id, unit_id, quantity, quantity_base, unit_cost,
        products ( id, sku, name ),
        units ( id, name, short_code )
      )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.status && params.status !== 'ALL') {
    query = query.eq('status', params.status);
  }
  if (params.customerId) {
    query = query.eq('customer_id', params.customerId);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, page, pageSize };
}

export async function listSalesReturns(supabase: SupabaseClient, params: SalesListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('sales_returns')
    .select(
      `
      id, return_number, customer_id, warehouse_id, sales_invoice_id, status,
      return_date, total_amount, reason, created_at,
      customers ( id, code, name ),
      warehouses ( id, code, name ),
      sales_invoices ( id, invoice_number ),
      sales_return_lines (
        id, product_id, unit_id, quantity, quantity_base, unit_price, unit_cost, line_total,
        products ( id, sku, name ),
        units ( id, name, short_code )
      ),
      credit_notes ( id, credit_note_number, amount, remaining_amount, status )
    `,
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.customerId) {
    query = query.eq('customer_id', params.customerId);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, page, pageSize };
}

export async function getSalesSummaryStats(supabase: SupabaseClient, organizationId: string) {
  const [invoicesRes, ordersRes] = await Promise.all([
    supabase
      .from('sales_invoices')
      .select('total_amount, paid_amount, status')
      .eq('organization_id', organizationId)
      .neq('status', 'VOID')
      .neq('status', 'DRAFT'),
    supabase
      .from('sales_orders')
      .select('status')
      .eq('organization_id', organizationId),
  ]);

  if (invoicesRes.error) throw new Error(invoicesRes.error.message);
  if (ordersRes.error) throw new Error(ordersRes.error.message);

  const invoices = invoicesRes.data ?? [];
  const orders = ordersRes.data ?? [];

  const totalSales = invoices.reduce((sum, i) => sum + Number(i.total_amount), 0);
  const unpaidInvoicesCount = invoices.filter((i) => Number(i.total_amount) > Number(i.paid_amount)).length;
  const unpaidAmount = invoices.reduce(
    (sum, i) => sum + Math.max(0, Number(i.total_amount) - Number(i.paid_amount)),
    0,
  );
  const pendingOrders = orders.filter((o) => ['DRAFT', 'CONFIRMED', 'PARTIALLY_DELIVERED'].includes(o.status)).length;
  const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED').length;

  return {
    totalSales,
    unpaidInvoicesCount,
    unpaidAmount,
    pendingOrders,
    deliveredOrders,
  };
}
