import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import {
  getPurchasingFormOptions,
  listPurchaseReturns,
} from '@/repositories/purchases.repository';
import { PurchaseReturnsClient } from '@/features/purchases/PurchaseReturnsClient';

export const dynamic = 'force-dynamic';

export default async function PurchaseReturnsPage() {
  const ctx = await requirePageOrgContext('purchases:view');

  const [returnsRes, options] = await Promise.all([
    listPurchaseReturns(ctx.supabase, ctx.organization.id),
    getPurchasingFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <PurchaseReturnsClient
      returns={returnsRes.items as never}
      suppliers={options.suppliers as never}
      warehouses={options.warehouses as never}
      products={options.products as never}
      productUnits={options.productUnits as never}
      batches={options.batches as never}
      canManage={hasRolePermission(ctx.roleCode, 'purchases:manage')}
    />
  );
}
