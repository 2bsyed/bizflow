import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getPurchasingFormOptions, listPurchaseOrders } from '@/repositories/purchases.repository';
import { PurchaseOrdersClient } from '@/features/purchases/PurchaseOrdersClient';

export const dynamic = 'force-dynamic';

export default async function PurchaseOrdersPage() {
  const ctx = await requirePageOrgContext('purchases:view');
  const [ordersRes, options] = await Promise.all([
    listPurchaseOrders(ctx.supabase, ctx.organization.id),
    getPurchasingFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <PurchaseOrdersClient
      orders={ordersRes.items as never}
      suppliers={options.suppliers as never}
      warehouses={options.warehouses as never}
      products={options.products as never}
      productUnits={options.productUnits as never}
      canManage={hasRolePermission(ctx.roleCode, 'purchases:manage')}
    />
  );
}
