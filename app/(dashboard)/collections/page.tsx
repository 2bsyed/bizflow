import { requirePageOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import {
  getCollectionsDashboardStats,
  listCustomerPayments,
  listOpenCreditNotes,
} from '@/repositories/collections.repository';
import { listCustomers } from '@/repositories/customers.repository';
import { CollectionsClient } from '@/features/collections/CollectionsClient';

export const dynamic = 'force-dynamic';

export default async function CollectionsPage() {
  const ctx = await requirePageOrgContext('collections:view');
  const [paymentsRes, openCreditNotes, stats, customersRes, openInvoicesRes] = await Promise.all([
    listCustomerPayments(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    listOpenCreditNotes(ctx.supabase, ctx.organization.id),
    getCollectionsDashboardStats(ctx.supabase, ctx.organization.id),
    listCustomers(ctx.supabase, { organizationId: ctx.organization.id, activeOnly: true, pageSize: 200 }),
    ctx.supabase
      .from('sales_invoices')
      .select('id, invoice_number, customer_id, total_amount, paid_amount')
      .eq('organization_id', ctx.organization.id)
      .in('status', ['POSTED', 'PARTIALLY_PAID'])
      .order('invoice_date', { ascending: true }),
  ]);

  return (
    <CollectionsClient
      payments={paymentsRes.items as never}
      openCreditNotes={openCreditNotes as never}
      stats={stats}
      customers={customersRes.items as never}
      openInvoices={(openInvoicesRes.data ?? []) as never}
      canRecord={hasRolePermission(ctx.roleCode, 'collections:record')}
    />
  );
}
