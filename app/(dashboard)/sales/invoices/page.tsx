import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSalesFormOptions } from '@/repositories/sales-options';
import { getSalesSummaryStats, listSalesInvoices } from '@/repositories/sales.repository';
import { SalesInvoicesClient } from '@/features/sales/SalesInvoicesClient';

export const dynamic = 'force-dynamic';

export default async function SalesInvoicesPage() {
  const ctx = await requirePageOrgContext('sales:view');
  const [invoicesRes, stats, options] = await Promise.all([
    listSalesInvoices(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    getSalesSummaryStats(ctx.supabase, ctx.organization.id),
    getSalesFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <SalesInvoicesClient
      invoices={invoicesRes.items as never}
      stats={stats}
      customers={options.customers as never}
      warehouses={options.warehouses as never}
      products={options.products as never}
      canManage={hasRolePermission(ctx.roleCode, 'sales:manage')}
      canOverrideCredit={hasRolePermission(ctx.roleCode, 'customers:override_credit')}
      enforceCreditLimit={Boolean(ctx.organization.enforce_credit_limit)}
    />
  );
}
