import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getSupplierPayablesOverview } from '@/repositories/suppliers.repository';
import { SupplierPayablesClient } from '@/features/suppliers/SupplierPayablesClient';

export const dynamic = 'force-dynamic';

export default async function SupplierPayablesPage() {
  const ctx = await requirePageOrgContext('suppliers:view');
  const data = await getSupplierPayablesOverview(ctx.supabase, ctx.organization.id);

  return (
    <SupplierPayablesClient
      suppliers={data.suppliers as never}
      openBills={data.openBills as never}
      payments={data.payments as never}
      stats={data.stats}
      ageing={data.ageing}
      canPay={hasRolePermission(ctx.roleCode, 'payments:manage')}
    />
  );
}
