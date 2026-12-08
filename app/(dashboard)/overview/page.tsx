import Link from 'next/link';
import { requirePageOrgContext } from '@/lib/auth/context';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { getRoleDisplayName, hasRolePermission } from '@/lib/permissions/rbac';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  FileText,
  Plus,
  Receipt,
  Users,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function OverviewPage() {
  const ctx = await requirePageOrgContext('dashboard:view');

  const [
    { count: productCount },
    { count: customerCount },
    { count: warehouseCount },
    { count: memberCount },
    { data: balances },
    { data: invoices },
    { data: payments },
    { data: products },
    { data: customers },
  ] = await Promise.all([
    ctx.supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', ctx.organization.id),
    ctx.supabase
      .from('customers')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', ctx.organization.id),
    ctx.supabase
      .from('warehouses')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', ctx.organization.id),
    ctx.supabase
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', ctx.organization.id)
      .eq('status', 'ACTIVE'),
    ctx.supabase
      .from('stock_balances')
      .select('product_id, quantity_on_hand, weighted_avg_cost')
      .eq('organization_id', ctx.organization.id),
    ctx.supabase
      .from('sales_invoices')
      .select('id, invoice_number, invoice_date, due_date, total_amount, paid_amount, cogs_total, status, customers ( id, name )')
      .eq('organization_id', ctx.organization.id)
      .neq('status', 'VOID')
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('payments')
      .select('amount, payment_date, status')
      .eq('organization_id', ctx.organization.id)
      .eq('status', 'POSTED'),
    ctx.supabase
      .from('products')
      .select('id, sku, name, reorder_threshold')
      .eq('organization_id', ctx.organization.id)
      .eq('is_active', true),
    ctx.supabase
      .from('customers')
      .select('id, name, credit_limit, outstanding_balance')
      .eq('organization_id', ctx.organization.id)
      .eq('is_active', true),
  ]);

  const stockByProduct = new Map<string, number>();
  let inventoryValue = 0;
  for (const b of balances ?? []) {
    const qty = Number(b.quantity_on_hand ?? 0);
    const wac = Number(b.weighted_avg_cost ?? 0);
    inventoryValue += qty * wac;
    const pid = b.product_id as string;
    stockByProduct.set(pid, (stockByProduct.get(pid) ?? 0) + qty);
  }

  const allInvoices = invoices ?? [];
  const receivables = allInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)),
    0,
  );
  const netSales = allInvoices.reduce((sum, inv) => sum + Number(inv.total_amount ?? 0), 0);
  const totalCollections = (payments ?? []).reduce((sum, p) => sum + Number(p.amount ?? 0), 0);

  const lowStockAlerts = (products ?? [])
    .filter((p) => Number(p.reorder_threshold ?? 0) > 0 && (stockByProduct.get(p.id) ?? 0) <= Number(p.reorder_threshold))
    .slice(0, 4);

  const creditAlerts = (customers ?? [])
    .filter((c) => Number(c.credit_limit ?? 0) > 0 && Number(c.outstanding_balance ?? 0) >= Number(c.credit_limit) * 0.8)
    .slice(0, 4);

  const recentInvoices = allInvoices.slice(0, 6);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Overview
          </h1>
          <p className="text-[13px] text-secondary-text mt-1">
            {ctx.organization.name} · Active role:{' '}
            <span className="font-medium text-on-surface">{getRoleDisplayName(ctx.roleCode)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasRolePermission(ctx.roleCode, 'collections:record') && (
            <Link
              href="/collections"
              className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4 text-secondary-text" />
              <span>Record Collection</span>
            </Link>
          )}
          {hasRolePermission(ctx.roleCode, 'sales:manage') && (
            <Link
              href="/sales/orders"
              className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Sales Order</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Live KPI Cards matching Stitch */}
      <section aria-label="Executive KPIs" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-medium text-secondary-text">Net Sales (Posted)</h2>
            <Receipt className="w-4 h-4 text-muted-text" />
          </div>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums leading-tight">
            {formatBDT(netSales)}
          </p>
          <p className="text-[12px] text-secondary-text tabular-nums">
            {allInvoices.length} posted invoice(s)
          </p>
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-medium text-secondary-text">Open Receivables</h2>
            <Users className="w-4 h-4 text-muted-text" />
          </div>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums leading-tight">
            {formatBDT(receivables)}
          </p>
          <p className="text-[12px] text-secondary-text tabular-nums">
            {customerCount ?? 0} retail account(s)
          </p>
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-medium text-secondary-text">Collections Received</h2>
            <CreditCard className="w-4 h-4 text-muted-text" />
          </div>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums leading-tight">
            {formatBDT(totalCollections)}
          </p>
          <p className="text-[12px] text-secondary-text tabular-nums">
            {(payments ?? []).length} posted receipt(s)
          </p>
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-medium text-secondary-text">Inventory Value (WAC)</h2>
            <Building2 className="w-4 h-4 text-muted-text" />
          </div>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums leading-tight">
            {formatBDT(inventoryValue)}
          </p>
          <p className="text-[12px] text-secondary-text tabular-nums">
            {productCount ?? 0} SKU(s) · {warehouseCount ?? 0} warehouse(s)
          </p>
        </article>
      </section>

      {/* Main 2-Column Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Invoices */}
        <div className="lg:col-span-8 bg-surface border border-outline rounded-md overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-on-surface">Recent Sales Invoices</h2>
            <Link
              href="/sales/invoices"
              className="text-[12px] font-medium text-secondary-text hover:text-on-surface inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Invoice</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <FileText className="w-5 h-5 text-muted-text" />
                        <p className="text-[13px] font-medium text-on-surface">No invoices posted yet</p>
                        <p className="text-[12px] text-secondary-text">
                          Create your first sales order or direct invoice to start tracking revenue.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((inv) => {
                    const cust = unwrap(inv.customers) as { id: string; name: string } | null;
                    return (
                      <tr key={inv.id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <Link
                            href={`/sales/invoices/${inv.id}`}
                            className="font-mono text-[12px] font-semibold text-on-surface hover:underline"
                          >
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-[13px] text-on-surface">
                          {cust ? (
                            <Link href={`/customers/${cust.id}`} className="hover:underline">
                              {cust.name}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-[12px] text-secondary-text whitespace-nowrap">
                          {formatDate(inv.invoice_date)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                              inv.status === 'PAID'
                                ? 'bg-success-container text-on-success-container'
                                : inv.status === 'PARTIALLY_PAID'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-surface-subtle border border-outline text-dark-charcoal'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-[13px] font-medium tabular-nums text-on-surface whitespace-nowrap">
                          {formatBDT(inv.total_amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Operational Alerts */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-surface border border-outline rounded-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-on-surface">Operational Alerts</h2>
              <AlertTriangle className="w-4 h-4 text-muted-text" />
            </div>
            <div className="divide-y divide-outline">
              {lowStockAlerts.length === 0 && creditAlerts.length === 0 ? (
                <div className="px-5 py-8 text-center text-[12px] text-secondary-text">
                  No low-stock SKUs or credit limit warnings right now.
                </div>
              ) : (
                <>
                  {creditAlerts.map((c) => (
                    <Link
                      key={c.id}
                      href={`/customers/${c.id}`}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/60"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-on-surface truncate">{c.name}</p>
                        <p className="text-[11px] text-secondary-text tabular-nums">
                          {formatBDT(c.outstanding_balance)} / {formatBDT(c.credit_limit)} limit
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-warning-container text-on-warning-container text-[11px] font-medium shrink-0">
                        Credit
                      </span>
                    </Link>
                  ))}
                  {lowStockAlerts.map((p) => (
                    <Link
                      key={p.id}
                      href={`/inventory/products/${p.id}`}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/60"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-on-surface truncate">{p.name}</p>
                        <p className="text-[11px] text-secondary-text tabular-nums">
                          {stockByProduct.get(p.id) ?? 0} on hand (min {p.reorder_threshold})
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-error-container text-on-error-container text-[11px] font-medium shrink-0">
                        Low Stock
                      </span>
                    </Link>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="bg-surface border border-outline rounded-md px-5 py-4 flex flex-col gap-2 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-secondary-text">Active Team Members</span>
              <span className="font-medium tabular-nums text-on-surface">{memberCount ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-secondary-text">Credit Policy</span>
              <span className="font-medium text-on-surface">
                {ctx.organization.enforce_credit_limit ? 'Enforced' : 'Advisory'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-secondary-text">Negative Stock</span>
              <span className="font-medium text-on-surface">
                {ctx.organization.allow_negative_stock ? 'Allowed' : 'Blocked'}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
