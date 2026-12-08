import { requirePageOrgContext } from '@/lib/auth/context';
import {
  listProducts,
  listStockOverview,
  listWarehouses,
} from '@/repositories/inventory.repository';
import { WarehousesClient } from '@/features/inventory/WarehousesClient';

export const dynamic = 'force-dynamic';

export default async function WarehousesPage() {
  const ctx = await requirePageOrgContext('inventory:view');
  const [warehouses, overview, productsRes] = await Promise.all([
    listWarehouses(ctx.supabase, ctx.organization.id),
    listStockOverview(ctx.supabase, ctx.organization.id),
    listProducts(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 100 }),
  ]);

  const summaryByWh = new Map<string, { totalUnits: number; totalValuation: number }>();
  for (const b of overview.balances) {
    const whId = b.warehouse_id as string;
    const prev = summaryByWh.get(whId) ?? { totalUnits: 0, totalValuation: 0 };
    const qty = Number(b.quantity_on_hand ?? 0);
    const wac = Number(b.weighted_avg_cost ?? 0);
    summaryByWh.set(whId, {
      totalUnits: prev.totalUnits + qty,
      totalValuation: prev.totalValuation + qty * wac,
    });
  }

  const enriched = warehouses.map((w) => {
    const stats = summaryByWh.get(w.id) ?? { totalUnits: 0, totalValuation: 0 };
    return {
      ...w,
      totalUnits: stats.totalUnits,
      totalValuation: stats.totalValuation,
    };
  });

  return <WarehousesClient warehouses={enriched} products={productsRes.items as never} />;
}
