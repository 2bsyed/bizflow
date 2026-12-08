import Link from 'next/link';
import { requirePageOrgContext } from '@/lib/auth/context';
import { listStockMovements } from '@/repositories/inventory.repository';
import { formatBDT, formatDate } from '@/lib/utils/format';

export const dynamic = 'force-dynamic';

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function StockMovementsPage({
  searchParams,
}: {
  searchParams: Promise<{ movementType?: string; page?: string }>;
}) {
  const ctx = await requirePageOrgContext('inventory:view');
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));

  const res = await listStockMovements(ctx.supabase, {
    organizationId: ctx.organization.id,
    movementType: sp.movementType || undefined,
    page,
    pageSize: 40,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">
            Stock Movements
          </h1>
          <p className="text-[13px] text-secondary-text mt-1">
            Immutable, append-only inventory ledger across all warehouses and batches ({res.total}{' '}
            entries).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'All', val: '' },
            { label: 'Receipts', val: 'PURCHASE_RECEIPT' },
            { label: 'Dispatches', val: 'SALE_DISPATCH' },
            { label: 'Sales Returns', val: 'SALES_RETURN' },
            { label: 'Transfers', val: 'TRANSFER_OUT' },
            { label: 'Damage', val: 'DAMAGE' },
          ].map((f) => (
            <Link
              key={f.label}
              href={f.val ? `/inventory/movements?movementType=${f.val}` : '/inventory/movements'}
              className={`h-8 px-3 rounded border text-[12px] font-medium inline-flex items-center ${
                (sp.movementType ?? '') === f.val
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface text-on-surface border-outline hover:bg-surface-subtle'
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">Date</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Product</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Type</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                  Warehouse
                </th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Batch</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                  Reference
                </th>
                <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Qty (Base)
                </th>
                <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Unit Cost
                </th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Total Cost
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {res.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[13px] text-secondary-text">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                res.items.map((m) => {
                  const prod = unwrap(m.products) as {
                    id: string;
                    sku: string;
                    name: string;
                    base_unit?: { short_code: string } | Array<{ short_code: string }>;
                  } | null;
                  const baseUnit = unwrap(prod?.base_unit);
                  const wh = unwrap(m.warehouses) as { code: string; name: string } | null;
                  const batch = unwrap(m.product_batches) as { batch_number: string } | null;
                  const qty = Number(m.quantity_base);

                  return (
                    <tr key={m.id} className="hover:bg-surface-subtle/50">
                      <td className="px-4 py-3 text-[13px] text-secondary-text tabular-nums">
                        {formatDate(m.occurred_at)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-[13px] font-medium text-on-surface">
                          {prod?.name ?? '—'}
                        </div>
                        <div className="font-mono text-[11px] text-secondary-text">
                          {prod?.sku}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-on-surface">
                        {m.movement_type}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-on-surface">
                        {wh?.name ?? '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                        {batch?.batch_number ?? '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                        {m.reference_number ?? '—'}
                      </td>
                      <td
                        className={`px-3 py-3 text-right text-[13px] font-medium tabular-nums ${
                          qty > 0 ? 'text-success' : 'text-error'
                        }`}
                      >
                        {qty > 0 ? `+${qty.toLocaleString('en-IN')}` : qty.toLocaleString('en-IN')}{' '}
                        {baseUnit?.short_code ?? ''}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] tabular-nums">
                        {formatBDT(m.unit_cost)}
                      </td>
                      <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums">
                        {formatBDT(m.total_cost)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
