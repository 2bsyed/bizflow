import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSalesFormOptions } from '@/repositories/sales-options';
import { getSalesSummaryStats, listSalesReturns } from '@/repositories/sales.repository';
import { SalesReturnsClient } from '@/features/sales/SalesReturnsClient';

export const dynamic = 'force-dynamic';

export default async function SalesReturnsPage() {
  const ctx = await requirePageOrgContext('sales:view');
  const [returnsRes, stats, options] = await Promise.all([
    listSalesReturns(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    getSalesSummaryStats(ctx.supabase, ctx.organization.id),
    getSalesFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <SalesReturnsClient
      returns={returnsRes.items as never}
      stats={stats}
      customers={options.customers as never}
      warehouses={options.warehouses as never}
      products={options.products as never}
      canManage={hasRolePermission(ctx.roleCode, 'sales:manage')}
    />
  );
}
