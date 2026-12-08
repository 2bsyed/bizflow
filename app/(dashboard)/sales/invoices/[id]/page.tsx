import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSalesInvoiceDetail } from '@/repositories/sales.repository';
import { SalesInvoiceDetailClient } from '@/features/sales/SalesInvoiceDetailClient';

export const dynamic = 'force-dynamic';

export default async function SalesInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requirePageOrgContext('sales:view');
  const detail = await getSalesInvoiceDetail(ctx.supabase, ctx.organization.id, id);

  return (
    <SalesInvoiceDetailClient
      invoice={detail.invoice as never}
      deliveries={detail.deliveries as never}
      allocations={detail.allocations as never}
      returns={detail.returns as never}
      organizationName={ctx.organization.name}
      canManageSales={hasRolePermission(ctx.roleCode, 'sales:manage')}
      canCollect={hasRolePermission(ctx.roleCode, 'collections:record')}
    />
  );
}
