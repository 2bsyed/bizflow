import { requirePageOrgContext } from '@/lib/auth/context';
import { getReportsDataset } from '@/repositories/reports.repository';
import { ReportsClient } from '@/features/reports/ReportsClient';

export const dynamic = 'force-dynamic';

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; warehouseId?: string }>;
}) {
  const ctx = await requirePageOrgContext('reports:view');
  const sp = await searchParams;

  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);

  const dataset = await getReportsDataset(ctx.supabase, {
    organizationId: ctx.organization.id,
    fromDate: sp.from || defaultFrom,
    toDate: sp.to || defaultTo,
    warehouseId: sp.warehouseId || undefined,
  });

  return <ReportsClient dataset={dataset as never} />;
}
