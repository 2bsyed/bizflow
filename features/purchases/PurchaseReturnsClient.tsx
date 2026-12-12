'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, RotateCcw, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';
import {
  getProductPurchaseUnits,
  unwrapRef,
  type PurchasingBatchOption,
  type PurchasingProductOption,
  type PurchasingProductUnitOption,
  type PurchasingSupplierOption,
  type PurchasingWarehouseOption,
} from './types';

interface ReturnRow {
  id: string;
  return_number: string;
  supplier_id: string;
  warehouse_id: string;
  return_date: string;
  total_amount: number;
  reason: string | null;
  status: string;
  suppliers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  warehouses?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
}

export function PurchaseReturnsClient({
  returns,
  suppliers,
  warehouses,
  products,
  productUnits,
  batches,
  canManage,
}: {
  returns: ReturnRow[];
  suppliers: PurchasingSupplierOption[];
  warehouses: PurchasingWarehouseOption[];
  products: PurchasingProductOption[];
  productUnits: PurchasingProductUnitOption[];
  batches: PurchasingBatchOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [unitId, setUnitId] = useState(() => {
    const p = products[0];
    return p ? (p.default_purchase_unit_id ?? p.base_unit_id) : '';
  });
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState(() => String(products[0]?.purchase_price ?? 0));
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('Damaged or short-expiry vendor return');

  const selectedProduct = products.find((p) => p.id === productId);
  const unitOptions = selectedProduct ? getProductPurchaseUnits(selectedProduct, productUnits) : [];
  const productBatches = batches.filter((b) => b.product_id === productId);

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchases/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          returnDate,
          reason,
          lines: [
            {
              productId,
              unitId,
              batchId,
              quantity: Number(quantity),
              unitCost: Number(unitCost),
            },
          ],
          idempotencyKey: `pret-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to record purchase return');
      }
      showToast(
        `Posted ${payload.result.return_number}: stock deducted & supplier balance adjusted`,
        'success',
      );
      setShowCreate(false);
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to post return', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Purchase Returns
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Return defective or recalled stock back to suppliers and reduce payable balances atomically.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            disabled={suppliers.length === 0 || products.length === 0}
            onClick={() => setShowCreate(true)}
            className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>New purchase return</span>
          </button>
        )}
      </div>

      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-on-surface">Supplier Return Ledger</h2>
          <span className="font-mono text-[11px] text-secondary-text">{returns.length} returns</span>
        </div>

        {returns.length === 0 ? (
          <div className="p-12 text-center">
            <RotateCcw className="w-5 h-5 text-secondary-text mx-auto mb-2" />
            <p className="text-[14px] font-medium text-on-surface">No purchase returns posted</p>
            <p className="text-[13px] text-secondary-text mt-1">
              Goods returned to manufacturers will deduct warehouse stock and credit payables here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Return #</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Warehouse</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Reason</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {returns.map((ret) => {
                  const sup = unwrapRef(ret.suppliers);
                  const wh = unwrapRef(ret.warehouses);
                  return (
                    <tr key={ret.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium">{ret.return_number}</td>
                      <td className="py-3 px-4">{sup?.name ?? 'Supplier'}</td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {wh?.code} · {wh?.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(ret.return_date)}
                      </td>
                      <td className="py-3 px-4 text-secondary-text">{ret.reason || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-success">
                        {formatBDT(Number(ret.total_amount))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pret-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h2 id="pret-title" className="text-[15px] font-semibold">
                Post Purchase Return
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCreate(false)}
                className="p-1 text-secondary-text hover:text-on-surface rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-sup" className="text-[12px] font-medium">
                    Supplier *
                  </label>
                  <select
                    id="pret-sup"
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-wh" className="text-[12px] font-medium">
                    Warehouse *
                  </label>
                  <select
                    id="pret-wh"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-prod" className="text-[12px] font-medium">
                    Product *
                  </label>
                  <select
                    id="pret-prod"
                    value={productId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setProductId(e.target.value);
                      setBatchId('');
                      if (prod) {
                        const uo = getProductPurchaseUnits(prod, productUnits);
                        const pref = uo.find((u) => u.id === prod.default_purchase_unit_id) ?? uo[0];
                        setUnitId(pref?.id ?? prod.base_unit_id);
                        setUnitCost(
                          String(
                            Math.round(Number(prod.purchase_price ?? 0) * (pref?.factor ?? 1) * 100) /
                              100,
                          ),
                        );
                      }
                    }}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-batch" className="text-[12px] font-medium">
                    Batch (Optional)
                  </label>
                  <select
                    id="pret-batch"
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  >
                    <option value="">Auto-select available batch</option>
                    {productBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_number} {b.expiry_date ? `(Exp ${b.expiry_date})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-unit" className="text-[12px] font-medium">
                    Unit
                  </label>
                  <select
                    id="pret-unit"
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  >
                    {unitOptions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.short_code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-qty" className="text-[12px] font-medium">
                    Qty *
                  </label>
                  <input
                    id="pret-qty"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-right"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-cost" className="text-[12px] font-medium">
                    Unit Cost (৳)
                  </label>
                  <input
                    id="pret-cost"
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-date" className="text-[12px] font-medium">
                    Return Date
                  </label>
                  <input
                    id="pret-date"
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pret-reason" className="text-[12px] font-medium">
                    Reason
                  </label>
                  <input
                    id="pret-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-outline flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-9 px-4 rounded border border-outline bg-surface text-[13px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm return</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
