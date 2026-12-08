import Link from 'next/link';
import { requirePageOrgContext } from '@/lib/auth/context';
import { formatBDT } from '@/lib/utils/format';
import { getRoleDisplayName, hasRolePermission } from '@/lib/permissions/rbac';
import { Building2, ShieldCheck, Users, Warehouse } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const ctx = await requirePageOrgContext('dashboard:view');

  const [
    { count: productCount },
    { count: customerCount },
    { count: warehouseCount },
    { count: memberCount },
    { data: balances },
    { data: invoices },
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
      .select('quantity_on_hand, weighted_avg_cost')
      .eq('organization_id', ctx.organization.id),
    ctx.supabase
      .from('sales_invoices')
      .select('total_amount, paid_amount, status')
      .eq('organization_id', ctx.organization.id)
      .neq('status', 'VOID'),
  ]);

  const inventoryValue = (balances ?? []).reduce(
    (sum, b) => sum + Number(b.quantity_on_hand ?? 0) * Number(b.weighted_avg_cost ?? 0),
    0,
  );

  const receivables = (invoices ?? []).reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0)),
    0,
  );

  const netSales = (invoices ?? []).reduce(
    (sum, inv) => sum + Number(inv.total_amount ?? 0),
    0,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">
            {ctx.organization.name}
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Live database-backed overview · Active role:{' '}
            <span className="font-medium text-on-surface">{getRoleDisplayName(ctx.roleCode)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasRolePermission(ctx.roleCode, 'team:manage') && (
            <Link
              href="/team"
              className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-2"
            >
              <Users className="w-4 h-4" />
              <span>Team &amp; Access</span>
            </Link>
          )}
          {hasRolePermission(ctx.roleCode, 'settings:manage') && (
            <Link
              href="/settings"
              className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2"
            >
              <Building2 className="w-4 h-4" />
              <span>Organization Settings</span>
            </Link>
          )}
        </div>
      </div>

      {/* Live Database Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-outline rounded-md p-5">
          <p className="text-[12px] font-medium text-secondary-text">Net Sales (Posted)</p>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums mt-2">
            {formatBDT(netSales)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1 tabular-nums">
            {(invoices ?? []).length} invoices in tenant ledger
          </p>
        </div>

        <div className="bg-surface border border-outline rounded-md p-5">
          <p className="text-[12px] font-medium text-secondary-text">Open Receivables</p>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums mt-2">
            {formatBDT(receivables)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1 tabular-nums">
            {customerCount ?? 0} active retail accounts
          </p>
        </div>

        <div className="bg-surface border border-outline rounded-md p-5">
          <p className="text-[12px] font-medium text-secondary-text">Inventory Valuation (WAC)</p>
          <p className="text-[24px] font-semibold text-on-surface tabular-nums mt-2">
            {formatBDT(inventoryValue)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1 tabular-nums">
            {productCount ?? 0} SKUs across {warehouseCount ?? 0} warehouse(s)
          </p>
        </div>

        <div className="bg-surface border border-outline rounded-md p-5">
          <p className="text-[12px] font-medium text-secondary-text">Tenant Security Status</p>
          <div className="flex items-center gap-2 mt-2">
            <ShieldCheck className="w-5 h-5 text-success" />
            <span className="text-[18px] font-semibold text-on-surface">RLS Enforced</span>
          </div>
          <p className="text-[12px] text-secondary-text mt-1 tabular-nums">
            {memberCount ?? 0} active member(s) · {ctx.memberships.length} org access
          </p>
        </div>
      </div>

      {/* Tenant Context Card */}
      <div className="bg-surface border border-outline rounded-md p-6">
        <div className="flex items-center gap-2.5 mb-3">
          <Warehouse className="w-4 h-4 text-on-surface" />
          <h2 className="text-[15px] font-semibold text-on-surface">
            Active Organization Context
          </h2>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
          <div>
            <dt className="text-secondary-text">Organization ID</dt>
            <dd className="font-mono text-[12px] text-on-surface mt-0.5 break-all">
              {ctx.organization.id}
            </dd>
          </div>
          <div>
            <dt className="text-secondary-text">Currency &amp; Timezone</dt>
            <dd className="text-on-surface mt-0.5">
              {ctx.organization.currency} (৳) · {ctx.organization.timezone}
            </dd>
          </div>
          <div>
            <dt className="text-secondary-text">Operational Policies</dt>
            <dd className="text-on-surface mt-0.5">
              Credit limit: {ctx.organization.enforce_credit_limit ? 'Enforced' : 'Warning only'} ·
              Negative stock: {ctx.organization.allow_negative_stock ? 'Allowed' : 'Blocked'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
