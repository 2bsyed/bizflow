import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSalesFormOptions } from '@/repositories/sales-options';
import { getSalesSummaryStats, listSalesOrders } from '@/repositories/sales.repository';
import { SalesOrdersClient } from '@/features/sales/SalesOrdersClient';

export const dynamic = 'force-dynamic';

export default async function SalesOrdersPage() {
  const ctx = await requirePageOrgContext('sales:view');
  const [ordersRes, stats, options] = await Promise.all([
    listSalesOrders(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    getSalesSummaryStats(ctx.supabase, ctx.organization.id),
    getSalesFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <SalesOrdersClient
      orders={ordersRes.items as never}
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
