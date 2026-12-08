import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSalesSummaryStats, listDeliveries, listSalesOrders } from '@/repositories/sales.repository';
import { SalesDeliveriesClient } from '@/features/sales/SalesDeliveriesClient';

export const dynamic = 'force-dynamic';

export default async function SalesDeliveriesPage() {
  const ctx = await requirePageOrgContext('sales:view');
  const [deliveriesRes, ordersRes, stats] = await Promise.all([
    listDeliveries(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    listSalesOrders(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    getSalesSummaryStats(ctx.supabase, ctx.organization.id),
  ]);

  const openOrders = ordersRes.items.filter((o) =>
    ['CONFIRMED', 'PARTIALLY_DELIVERED'].includes(o.status),
  );

  return (
    <SalesDeliveriesClient
      deliveries={deliveriesRes.items as never}
      openOrders={openOrders as never}
      stats={stats}
      canDispatch={
        hasRolePermission(ctx.roleCode, 'sales:manage') ||
        hasRolePermission(ctx.roleCode, 'inventory:dispatch')
      }
    />
  );
}
