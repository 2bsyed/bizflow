import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { listSuppliers } from '@/repositories/suppliers.repository';
import { SuppliersDirectoryClient } from '@/features/suppliers/SuppliersDirectoryClient';

export const dynamic = 'force-dynamic';

export default async function SuppliersPage() {
  const ctx = await requirePageOrgContext('suppliers:view');
  const suppliersRes = await listSuppliers(ctx.supabase, {
    organizationId: ctx.organization.id,
    pageSize: 100,
  });

  return (
    <SuppliersDirectoryClient
      suppliers={suppliersRes.items as never}
      canManage={hasRolePermission(ctx.roleCode, 'suppliers:manage')}
    />
  );
}
