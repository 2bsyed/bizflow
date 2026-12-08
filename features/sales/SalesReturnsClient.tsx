'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, RotateCcw, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';
import { SalesSubnav } from '@/features/sales/SalesSubnav';

interface ReturnRow {
  id: string;
  return_number: string;
  return_date: string;
  total_amount: number;
  reason: string | null;
  status: string;
  customers?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  sales_invoices?: { id: string; invoice_number: string } | Array<{ id: string; invoice_number: string }> | null;
  credit_notes?: Array<{
    id: string;
    credit_note_number: string;
    amount: number;
    remaining_amount: number;
    status: string;
  }>;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function SalesReturnsClient({
  returns,
  stats,
  customers,
  warehouses,
  products,
  canManage,
}: {
  returns: ReturnRow[];
  stats: {
    totalSales: number;
    pendingOrders: number;
    deliveredOrders: number;
    unpaidInvoicesCount: number;
    unpaidAmount: number;
  };
  customers: Array<{ id: string; code: string; name: string }>;
  warehouses: Array<{ id: string; code: string; name: string }>;
  products: Array<{
    id: string;
    sku: string;
    name: string;
    base_unit_id: string;
    selling_price: number;
    base_unit?: { id: string; short_code: string } | Array<{ id: string; short_code: string }> | null;
    product_units?: Array<{
      unit_id: string;
      conversion_factor: number;
      units?: { id: string; short_code: string } | Array<{ id: string; short_code: string }> | null;
    }>;
  }>;
  canManage: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [unitId, setUnitId] = useState(products[0]?.base_unit_id ?? '');
  const [quantity, setQuantity] = useState('1');
  const [condition, setCondition] = useState<'SALEABLE' | 'DAMAGED' | 'EXPIRED'>('SALEABLE');
  const [reason, setReason] = useState('');

  const selectedProduct = products.find((p) => p.id === productId);
  const unitOptions = (() => {
    if (!selectedProduct) return [];
    const list: Array<{ id: string; label: string }> = [];
    const bu = unwrap(selectedProduct.base_unit);
    if (bu) list.push({ id: bu.id, label: bu.short_code });
    for (const pu of selectedProduct.product_units ?? []) {
      const u = unwrap(pu.units);
      if (u && u.id !== selectedProduct.base_unit_id) {
        list.push({ id: u.id, label: `${u.short_code} (${pu.conversion_factor}x)` });
      }
    }
    return list;
  })();

  async function handleCreateReturn(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/sales/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: customerId,
          warehouse_id: warehouseId,
          reason: reason || null,
          idempotency_key: `ret-ui-${Date.now()}`,
          lines: [
            {
              product_id: productId,
              unit_id: unitId,
              quantity: Number(quantity),
              condition,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Return failed');
      showToast(`Created ${json.return_number} & Credit Note ${json.credit_note_number}`, 'success');
      setShowModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Sales Returns
          </h1>
          <p className="mt-1 text-[13px] text-secondary-text">
            Restock saleable returns or write off damaged goods while issuing audited customer credit notes.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Record Return</span>
          </button>
        )}
      </div>

      <SalesSubnav active="returns" stats={stats} />

      <section className="overflow-hidden rounded-md border border-outline bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead className="border-b border-outline bg-surface-subtle">
              <tr>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Return #</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Credit Note</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Reason</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {returns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <RotateCcw className="h-5 w-5 text-muted-text" />
                      <p className="text-[13px] font-medium text-on-surface">No sales returns recorded</p>
                      <p className="text-[12px] text-secondary-text">
                        Returned goods generate an audited inventory movement and customer credit note.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                returns.map((ret) => {
                  const cust = unwrap(ret.customers);
                  const cn = ret.credit_notes?.[0];
                  return (
                    <tr key={ret.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                        {ret.return_number}
                      </td>
                      <td className="px-4 py-3 text-[13px]">
                        {cust ? (
                          <Link href={`/customers/${cust.id}`} className="font-medium text-on-surface hover:underline">
                            {cust.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-dark-charcoal whitespace-nowrap">
                        {cn ? `${cn.credit_note_number} (${cn.status})` : '—'}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">
                        {formatDate(ret.return_date)}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text">{ret.reason || '—'}</td>
                      <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums text-on-surface whitespace-nowrap">
                        {formatBDT(ret.total_amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-md rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Record Sales Return</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateReturn} className="mt-4 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Return to Warehouse</label>
                <select
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Product</label>
                <select
                  value={productId}
                  onChange={(e) => {
                    const nextP = products.find((p) => p.id === e.target.value);
                    setProductId(e.target.value);
                    if (nextP) setUnitId(nextP.base_unit_id);
                  }}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Unit</label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-2 text-[12px] focus:border-primary focus:outline-none"
                  >
                    {unitOptions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Qty</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-2 text-[12px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Condition</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as typeof condition)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-2 text-[12px] focus:border-primary focus:outline-none"
                  >
                    <option value="SALEABLE">Saleable</option>
                    <option value="DAMAGED">Damaged</option>
                    <option value="EXPIRED">Expired</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Reason</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 rounded border border-outline bg-surface px-4 text-[13px] font-medium text-dark-charcoal hover:bg-surface-subtle whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{submitting ? 'Saving...' : 'Record Return'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
