import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import {
  getPurchasingFormOptions,
  listGoodsReceipts,
  listPurchaseInvoices,
} from '@/repositories/purchases.repository';
import { PurchaseInvoicesClient } from '@/features/purchases/PurchaseInvoicesClient';

export const dynamic = 'force-dynamic';

export default async function PurchaseInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ grnId?: string }>;
}) {
  const ctx = await requirePageOrgContext('purchases:view');
  const sp = await searchParams;

  const [invoicesRes, receiptsRes, options] = await Promise.all([
    listPurchaseInvoices(ctx.supabase, ctx.organization.id),
    listGoodsReceipts(ctx.supabase, ctx.organization.id),
    getPurchasingFormOptions(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <PurchaseInvoicesClient
      invoices={invoicesRes.items as never}
      grns={receiptsRes.items as never}
      suppliers={options.suppliers as never}
      products={options.products as never}
      productUnits={options.productUnits as never}
      canManage={hasRolePermission(ctx.roleCode, 'purchases:manage')}
      initialGrnId={sp.grnId}
    />
  );
}
