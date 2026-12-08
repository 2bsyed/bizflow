'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';
import { formatBDT, formatDate } from '@/lib/utils/format';

interface BatchStockRow {
  id: string;
  warehouse_id: string;
  product_id: string;
  batch_id: string;
  quantity_on_hand: number;
  weighted_avg_cost: number;
  warehouses?: { code: string; name: string } | Array<{ code: string; name: string }> | null;
  products?: {
    id: string;
    sku: string;
    name: string;
    base_unit?: { short_code: string } | Array<{ short_code: string }> | null;
  } | Array<{
    id: string;
    sku: string;
    name: string;
    base_unit?: { short_code: string } | Array<{ short_code: string }> | null;
  }> | null;
  product_batches?: {
    id: string;
    batch_number: string;
    expiry_date: string | null;
    unit_cost: number;
  } | Array<{
    id: string;
    batch_number: string;
    expiry_date: string | null;
    unit_cost: number;
  }> | null;
}

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function BatchesClient({ rows }: { rows: BatchStockRow[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [writingOffId, setWritingOffId] = useState<string | null>(null);

  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const handleWriteOff = async (row: BatchStockRow, reasonType: 'EXPIRY_WRITEOFF' | 'DAMAGE') => {
    const qty = Number(row.quantity_on_hand);
    if (qty <= 0) return;

    setWritingOffId(row.id);
    try {
      const res = await fetch('/api/inventory/operations/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse_id: row.warehouse_id,
          product_id: row.product_id,
          batch_id: row.batch_id,
          reason_type: reasonType,
          delta_quantity_base: -qty,
          notes:
            reasonType === 'EXPIRY_WRITEOFF'
              ? 'Batch expired write-off'
              : 'Batch damaged write-off',
          idempotency_key: `writeoff-${row.id}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Write-off failed');

      showToast('Batch written off and movement logged', 'success');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Write-off failed', 'error');
    } finally {
      setWritingOffId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">
          Batches &amp; Expiry
        </h1>
        <p className="text-[13px] text-secondary-text mt-1">
          FEFO batch visibility, near-expiry alerts, and controlled expiry or damage write-offs.
        </p>
      </div>

      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">Product</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Batch #</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                  Warehouse
                </th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                  Expiry Date
                </th>
                <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  On Hand
                </th>
                <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Value
                </th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Status</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-[13px] text-secondary-text">
                    No batch stock records yet. Receive stock with a batch number to track expiry.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const prod = unwrap(row.products);
                  const baseUnit = unwrap(prod?.base_unit);
                  const wh = unwrap(row.warehouses);
                  const batch = unwrap(row.product_batches);
                  const qty = Number(row.quantity_on_hand ?? 0);
                  const wac = Number(row.weighted_avg_cost ?? 0);
                  const expDate = batch?.expiry_date ? new Date(batch.expiry_date) : null;
                  const isExpired = Boolean(expDate && expDate < now);
                  const isExpiringSoon = Boolean(expDate && !isExpired && expDate <= in30Days);

                  return (
                    <tr key={row.id}>
                      <td className="px-4 py-3">
                        <div className="text-[13px] font-medium text-on-surface">
                          {prod?.name ?? 'Unknown'}
                        </div>
                        <div className="font-mono text-[11px] text-secondary-text">
                          {prod?.sku}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-on-surface">
                        {batch?.batch_number ?? 'DEFAULT'}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-on-surface">
                        {wh?.name} ({wh?.code})
                      </td>
                      <td className="px-3 py-3 text-[13px] text-secondary-text tabular-nums">
                        {formatDate(batch?.expiry_date)}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] font-medium tabular-nums">
                        {qty.toLocaleString('en-IN')} {baseUnit?.short_code ?? 'PCS'}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] tabular-nums">
                        {formatBDT(qty * wac)}
                      </td>
                      <td className="px-3 py-3">
                        {qty <= 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-surface-subtle text-secondary-text text-[11px] font-medium">
                            Depleted
                          </span>
                        ) : isExpired ? (
                          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-[11px] font-medium">
                            Expired
                          </span>
                        ) : isExpiringSoon ? (
                          <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container text-[11px] font-medium">
                            Expiring &lt;30d
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium">
                            Valid
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {qty > 0 && (
                          <button
                            type="button"
                            disabled={writingOffId === row.id}
                            onClick={() =>
                              handleWriteOff(row, isExpired ? 'EXPIRY_WRITEOFF' : 'DAMAGE')
                            }
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-error hover:underline disabled:opacity-50"
                          >
                            {writingOffId === row.id && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            <span>{isExpired ? 'Write off expired' : 'Mark damaged'}</span>
                          </button>
                        )}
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
