import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { listCustomers, listPriceLists } from '@/repositories/customers.repository';
import { CustomersDirectoryClient } from '@/features/customers/CustomersDirectoryClient';

export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const ctx = await requirePageOrgContext('customers:view');
  const [customersRes, priceLists, productsRes] = await Promise.all([
    listCustomers(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 200 }),
    listPriceLists(ctx.supabase, ctx.organization.id),
    ctx.supabase
      .from('products')
      .select('id, sku, name, selling_price, base_unit_id')
      .eq('organization_id', ctx.organization.id)
      .eq('is_active', true)
      .order('name'),
  ]);

  return (
    <CustomersDirectoryClient
      customers={customersRes.items as never}
      priceLists={priceLists as never}
      products={(productsRes.data ?? []) as never}
      canManage={hasRolePermission(ctx.roleCode, 'customers:manage')}
    />
  );
}
