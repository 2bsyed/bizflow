import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { getCustomerStatementData } from '@/repositories/customers.repository';
import { CustomerDetailClient } from '@/features/customers/CustomerDetailClient';

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requirePageOrgContext('customers:view');
  const statement = await getCustomerStatementData(ctx.supabase, ctx.organization.id, id);

  return (
    <CustomerDetailClient
      customer={statement.customer as never}
      invoices={statement.invoices as never}
      payments={statement.payments as never}
      creditNotes={statement.creditNotes as never}
      ledger={statement.ledger}
      ageing={statement.ageing}
      totalPurchases={statement.totalPurchases}
      lastPayment={statement.lastPayment as never}
      canCollect={hasRolePermission(ctx.roleCode, 'collections:record')}
    />
  );
}
