import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import {
  getPurchasingFormOptions,
  listGoodsReceipts,
  listPurchaseOrders,
} from '@/repositories/purchases.repository';
import { GoodsReceiptsClient } from '@/features/purchases/GoodsReceiptsClient';

export const dynamic = 'force-dynamic';

export default async function GoodsReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ poId?: string }>;
}) {
  const ctx = await requirePageOrgContext('purchases:view');
  const sp = await searchParams;

  const [receiptsRes, ordersRes, options] = await Promise.all([
    listGoodsReceipts(ctx.supabase, ctx.organization.id),
    listPurchaseOrders(ctx.supabase, ctx.organization.id),
    getPurchasingFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  const openOrders = ordersRes.items.filter(
    (o) => o.status === 'ISSUED' || o.status === 'PARTIALLY_RECEIVED' || o.status === 'DRAFT',
  );

  return (
    <GoodsReceiptsClient
      receipts={receiptsRes.items as never}
      openOrders={openOrders as never}
      suppliers={options.suppliers as never}
      warehouses={options.warehouses as never}
      products={options.products as never}
      productUnits={options.productUnits as never}
      canReceive={
        hasRolePermission(ctx.roleCode, 'inventory:receive') ||
        hasRolePermission(ctx.roleCode, 'purchases:manage')
      }
      initialPoId={sp.poId}
    />
  );
}
