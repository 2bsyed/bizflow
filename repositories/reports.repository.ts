import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateReceivablesAgeing } from '@/lib/utils/receivables';

export interface ReportsFilter {
  organizationId: string;
  fromDate: string;
  toDate: string;
  warehouseId?: string;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export async function getReportsDataset(supabase: SupabaseClient, filter: ReportsFilter) {
  const { organizationId, fromDate, toDate, warehouseId } = filter;

  let salesQuery = supabase
    .from('sales_invoices')
    .select(
      'id, invoice_number, invoice_date, due_date, total_amount, paid_amount, cogs_total, status, warehouse_id, customers ( id, code, name ), warehouses ( id, code, name )',
    )
    .eq('organization_id', organizationId)
    .neq('status', 'VOID')
    .gte('invoice_date', fromDate)
    .lte('invoice_date', toDate)
    .order('invoice_date', { ascending: false });

  if (warehouseId) {
    salesQuery = salesQuery.eq('warehouse_id', warehouseId);
  }

  let stockQuery = supabase
    .from('stock_balances')
    .select(
      `
      id, warehouse_id, product_id, batch_id, quantity_on_hand, weighted_avg_cost,
      products ( id, sku, name, selling_price, reorder_threshold ),
      warehouses ( id, code, name ),
      product_batches ( id, batch_number, expiry_date )
    `,
    )
    .eq('organization_id', organizationId);

  if (warehouseId) {
    stockQuery = stockQuery.eq('warehouse_id', warehouseId);
  }

  const [
    salesRes,
    salesReturnsRes,
    purchasesRes,
    purchaseReturnsRes,
    stockRes,
    openReceivablesRes,
    customersRes,
    suppliersRes,
    openPayablesRes,
    collectionsRes,
    expensesRes,
    warehousesRes,
  ] = await Promise.all([
    salesQuery,
    supabase
      .from('sales_returns')
      .select('id, return_number, return_date, total_amount, status')
      .eq('organization_id', organizationId)
      .neq('status', 'CANCELLED')
      .gte('return_date', fromDate)
      .lte('return_date', toDate),
    supabase
      .from('purchase_invoices')
      .select(
        'id, invoice_number, supplier_invoice_ref, invoice_date, due_date, total_amount, paid_amount, status, suppliers ( id, code, name )',
      )
      .eq('organization_id', organizationId)
      .neq('status', 'VOID')
      .gte('invoice_date', fromDate)
      .lte('invoice_date', toDate)
      .order('invoice_date', { ascending: false }),
    supabase
      .from('purchase_returns')
      .select('id, return_number, return_date, total_amount, status')
      .eq('organization_id', organizationId)
      .neq('status', 'CANCELLED')
      .gte('return_date', fromDate)
      .lte('return_date', toDate),
    stockQuery,
    supabase
      .from('sales_invoices')
      .select('id, invoice_number, customer_id, invoice_date, due_date, total_amount, paid_amount, status')
      .eq('organization_id', organizationId)
      .in('status', ['POSTED', 'PARTIALLY_PAID']),
    supabase
      .from('customers')
      .select('id, code, name, territory, credit_limit, outstanding_balance')
      .eq('organization_id', organizationId)
      .gt('outstanding_balance', 0)
      .order('outstanding_balance', { ascending: false }),
    supabase
      .from('suppliers')
      .select('id, code, name, phone, payment_terms_days, outstanding_balance')
      .eq('organization_id', organizationId)
      .gt('outstanding_balance', 0)
      .order('outstanding_balance', { ascending: false }),
    supabase
      .from('purchase_invoices')
      .select('id, invoice_number, supplier_id, invoice_date, due_date, total_amount, paid_amount, status')
      .eq('organization_id', organizationId)
      .in('status', ['POSTED', 'PARTIALLY_PAID']),
    supabase
      .from('payments')
      .select(
        'id, payment_number, payment_date, payment_method, amount, allocated_amount, unallocated_amount, reference_number, status, customers ( id, code, name )',
      )
      .eq('organization_id', organizationId)
      .eq('status', 'POSTED')
      .gte('payment_date', fromDate)
      .lte('payment_date', toDate)
      .order('payment_date', { ascending: false }),
    supabase
      .from('expenses')
      .select('id, expense_number, category, amount, payment_method, expense_date, status, description')
      .eq('organization_id', organizationId)
      .eq('status', 'APPROVED')
      .gte('expense_date', fromDate)
      .lte('expense_date', toDate)
      .order('expense_date', { ascending: false }),
    supabase
      .from('warehouses')
      .select('id, code, name')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name'),
  ]);

  const salesRows = salesRes.data ?? [];
  const salesReturnRows = salesReturnsRes.data ?? [];
  const purchaseRows = purchasesRes.data ?? [];
  const purchaseReturnRows = purchaseReturnsRes.data ?? [];
  const stockRows = stockRes.data ?? [];
  const collectionRows = collectionsRes.data ?? [];
  const expenseRows = expensesRes.data ?? [];

  const grossSales = salesRows.reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0);
  const salesReturnsTotal = salesReturnRows.reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0);
  const netSales = Math.max(grossSales - salesReturnsTotal, 0);
  const totalCogs = salesRows.reduce((sum, row) => sum + Number(row.cogs_total ?? 0), 0);
  const grossProfit = netSales - totalCogs;
  const grossMarginPct = netSales > 0 ? Math.round((grossProfit / netSales) * 1000) / 10 : 0;

  const grossPurchases = purchaseRows.reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0);
  const purchaseReturnsTotal = purchaseReturnRows.reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0);
  const netPurchases = Math.max(grossPurchases - purchaseReturnsTotal, 0);

  const inventoryValuation = stockRows.reduce(
    (sum, row) => sum + Number(row.quantity_on_hand ?? 0) * Number(row.weighted_avg_cost ?? 0),
    0,
  );
  const totalUnitsOnHand = stockRows.reduce((sum, row) => sum + Number(row.quantity_on_hand ?? 0), 0);

  const collectionsTotal = collectionRows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const operatingExpensesTotal = expenseRows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);

  const customerAgeing = calculateReceivablesAgeing(
    (openReceivablesRes.data ?? []).map((i) => ({
      id: i.id,
      invoice_number: i.invoice_number,
      customer_id: i.customer_id,
      invoice_date: i.invoice_date,
      due_date: i.due_date,
      total_amount: Number(i.total_amount ?? 0),
      paid_amount: Number(i.paid_amount ?? 0),
      status: i.status,
    })),
  ).summary;

  const supplierAgeing = calculateReceivablesAgeing(
    (openPayablesRes.data ?? []).map((i) => ({
      id: i.id,
      invoice_number: i.invoice_number,
      customer_id: i.supplier_id,
      invoice_date: i.invoice_date,
      due_date: i.due_date,
      total_amount: Number(i.total_amount ?? 0),
      paid_amount: Number(i.paid_amount ?? 0),
      status: i.status,
    })),
  ).summary;

  // Aggregate inventory per SKU & warehouse
  const inventoryItems = stockRows
    .filter((row) => Number(row.quantity_on_hand ?? 0) !== 0)
    .map((row) => {
      const prod = unwrap(row.products);
      const wh = unwrap(row.warehouses);
      const batch = unwrap(row.product_batches);
      const qty = Number(row.quantity_on_hand ?? 0);
      const wac = Number(row.weighted_avg_cost ?? 0);
      return {
        id: row.id as string,
        sku: prod?.sku ?? 'N/A',
        productName: prod?.name ?? 'Unknown Product',
        warehouseCode: wh?.code ?? 'WH',
        warehouseName: wh?.name ?? 'Warehouse',
        batchNumber: batch?.batch_number ?? null,
        expiryDate: batch?.expiry_date ?? null,
        quantityOnHand: qty,
        weightedAvgCost: wac,
        valuation: Math.round(qty * wac * 100) / 100,
      };
    })
    .sort((a, b) => b.valuation - a.valuation);

  return {
    filter: { fromDate, toDate, warehouseId: warehouseId ?? '' },
    warehouses: warehousesRes.data ?? [],
    kpis: {
      grossSales,
      salesReturnsTotal,
      netSales,
      totalCogs,
      grossProfit,
      grossMarginPct,
      grossPurchases,
      purchaseReturnsTotal,
      netPurchases,
      inventoryValuation,
      totalUnitsOnHand,
      collectionsTotal,
      operatingExpensesTotal,
      netOperatingEstimate: grossProfit - operatingExpensesTotal,
      totalReceivables: customerAgeing.totalOutstanding,
      totalPayables: supplierAgeing.totalOutstanding,
    },
    salesRows: salesRows.map((row) => {
      const c = unwrap(row.customers);
      const w = unwrap(row.warehouses);
      return {
        id: row.id as string,
        invoiceNumber: row.invoice_number as string,
        invoiceDate: row.invoice_date as string,
        customerName: c?.name ?? 'Customer',
        warehouseName: w?.name ?? 'Warehouse',
        totalAmount: Number(row.total_amount ?? 0),
        paidAmount: Number(row.paid_amount ?? 0),
        cogsTotal: Number(row.cogs_total ?? 0),
        status: row.status as string,
      };
    }),
    purchaseRows: purchaseRows.map((row) => {
      const s = unwrap(row.suppliers);
      return {
        id: row.id as string,
        invoiceNumber: row.invoice_number as string,
        supplierRef: row.supplier_invoice_ref as string | null,
        invoiceDate: row.invoice_date as string,
        supplierName: s?.name ?? 'Supplier',
        totalAmount: Number(row.total_amount ?? 0),
        paidAmount: Number(row.paid_amount ?? 0),
        status: row.status as string,
      };
    }),
    inventoryItems,
    customerAgeing,
    debtorCustomers: customersRes.data ?? [],
    supplierAgeing,
    creditorSuppliers: suppliersRes.data ?? [],
    collectionRows: collectionRows.map((row) => {
      const c = unwrap(row.customers);
      return {
        id: row.id as string,
        paymentNumber: row.payment_number as string,
        paymentDate: row.payment_date as string,
        customerName: c?.name ?? 'Customer',
        paymentMethod: row.payment_method as string,
        referenceNumber: row.reference_number as string | null,
        amount: Number(row.amount ?? 0),
        allocatedAmount: Number(row.allocated_amount ?? 0),
      };
    }),
    expenseRows,
  };
}
