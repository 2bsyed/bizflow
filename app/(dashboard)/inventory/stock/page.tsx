import { requirePageOrgContext } from '@/lib/auth/context';
import { listCategories, listWarehouses } from '@/repositories/inventory.repository';
import { getComputedInventorySummary } from '@/services/inventory.service';
import { StockOverviewClient } from '@/features/inventory/StockOverviewClient';

export const dynamic = 'force-dynamic';

export default async function StockOverviewPage() {
  const ctx = await requirePageOrgContext('inventory:view');
  const [summary, warehouses, categories] = await Promise.all([
    getComputedInventorySummary(ctx.supabase, ctx.organization.id),
    listWarehouses(ctx.supabase, ctx.organization.id),
    listCategories(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <StockOverviewClient
      kpis={summary.kpis}
      rows={summary.rows as never}
      warehouses={warehouses}
      categories={categories}
    />
  );
}
