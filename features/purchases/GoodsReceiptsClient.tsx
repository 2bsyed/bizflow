'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, PackageCheck, Plus, Trash2, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';
import {
  getProductPurchaseUnits,
  unwrapRef,
  type PurchasingProductOption,
  type PurchasingProductUnitOption,
  type PurchasingSupplierOption,
  type PurchasingWarehouseOption,
} from './types';

interface OpenPO {
  id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  status: string;
  purchase_order_lines?: Array<{
    id: string;
    product_id: string;
    unit_id: string;
    quantity: number;
    quantity_base: number;
    received_quantity_base: number;
    unit_cost: number;
  }>;
}

interface ReceiptRow {
  id: string;
  grn_number: string;
  purchase_order_id: string | null;
  supplier_id: string;
  warehouse_id: string;
  receipt_date: string;
  status: string;
  suppliers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  warehouses?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  purchase_orders?: { id: string; po_number: string } | Array<{ id: string; po_number: string }> | null;
  goods_receipt_lines?: Array<{
    id: string;
    batch_number: string;
    expiry_date: string | null;
    received_quantity: number;
    damaged_quantity_base: number;
    line_total: number;
  }>;
}

interface DraftReceiptLine {
  purchaseOrderLineId: string;
  productId: string;
  unitId: string;
  receivedQuantity: string;
  damagedQuantity: string;
  unitCost: string;
  batchNumber: string;
  expiryDate: string;
}

export function GoodsReceiptsClient({
  receipts,
  openOrders,
  suppliers,
  warehouses,
  products,
  productUnits,
  canReceive,
  initialPoId,
}: {
  receipts: ReceiptRow[];
  openOrders: OpenPO[];
  suppliers: PurchasingSupplierOption[];
  warehouses: PurchasingWarehouseOption[];
  products: PurchasingProductOption[];
  productUnits: PurchasingProductUnitOption[];
  canReceive: boolean;
  initialPoId?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const initialPO = openOrders.find((p) => p.id === initialPoId);

  const [showCreate, setShowCreate] = useState(Boolean(initialPO));
  const [submitting, setSubmitting] = useState(false);

  const buildLinesFromPO = (po: OpenPO | undefined): DraftReceiptLine[] => {
    if (po && po.purchase_order_lines && po.purchase_order_lines.length > 0) {
      return po.purchase_order_lines.map((pol) => {
        const prod = products.find((p) => p.id === pol.product_id);
        const unitOpts = prod ? getProductPurchaseUnits(prod, productUnits) : [];
        const unitFactor = unitOpts.find((u) => u.id === pol.unit_id)?.factor ?? 1;
        const remainingBase = Math.max(
          Number(pol.quantity_base) - Number(pol.received_quantity_base),
          0,
        );
        const remainingInUnit = Math.max(Math.round((remainingBase / unitFactor) * 100) / 100, 0);
        return {
          purchaseOrderLineId: pol.id,
          productId: pol.product_id,
          unitId: pol.unit_id,
          receivedQuantity: String(remainingInUnit),
          damagedQuantity: '0',
          unitCost: String(pol.unit_cost),
          batchNumber: `B-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
          expiryDate: '',
        };
      });
    }
    const firstProd = products[0];
    if (!firstProd) return [];
    const unitOpts = getProductPurchaseUnits(firstProd, productUnits);
    const pref = unitOpts.find((u) => u.id === firstProd.default_purchase_unit_id) ?? unitOpts[0];
    return [
      {
        purchaseOrderLineId: '',
        productId: firstProd.id,
        unitId: pref?.id ?? firstProd.base_unit_id,
        receivedQuantity: '10',
        damagedQuantity: '0',
        unitCost: String(
          Math.round(Number(firstProd.purchase_price ?? 0) * (pref?.factor ?? 1) * 100) / 100,
        ),
        batchNumber: `B-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
        expiryDate: '',
      },
    ];
  };

  const [purchaseOrderId, setPurchaseOrderId] = useState(initialPO?.id ?? '');
  const [supplierId, setSupplierId] = useState(
    initialPO?.supplier_id ?? suppliers[0]?.id ?? '',
  );
  const [warehouseId, setWarehouseId] = useState(
    initialPO?.warehouse_id ?? warehouses[0]?.id ?? '',
  );
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftReceiptLine[]>(() => buildLinesFromPO(initialPO));

  const handleSelectPO = (nextPoId: string) => {
    setPurchaseOrderId(nextPoId);
    const found = openOrders.find((p) => p.id === nextPoId);
    if (found) {
      setSupplierId(found.supplier_id);
      setWarehouseId(found.warehouse_id);
      setLines(buildLinesFromPO(found));
    } else {
      setLines(buildLinesFromPO(undefined));
    }
  };

  const handleConfirmGRN = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchases/receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          purchaseOrderId,
          receiptDate,
          notes,
          lines: lines
            .filter((l) => Number(l.receivedQuantity || 0) + Number(l.damagedQuantity || 0) > 0)
            .map((l) => ({
              purchaseOrderLineId: l.purchaseOrderLineId,
              productId: l.productId,
              unitId: l.unitId,
              batchNumber: l.batchNumber,
              expiryDate: l.expiryDate,
              receivedQuantity: Number(l.receivedQuantity || 0),
              damagedQuantity: Number(l.damagedQuantity || 0),
              unitCost: Number(l.unitCost || 0),
            })),
          idempotencyKey: `grn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to confirm goods receipt');
      }
      showToast(
        `Confirmed ${payload.result.grn_number}: stock & batches updated`,
        'success',
      );
      setShowCreate(false);
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to confirm GRN', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Goods Received Notes (GRN)
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Record partial or full vendor deliveries with batch numbers, expiry dates, and damaged exclusions.
          </p>
        </div>
        {canReceive && (
          <button
            type="button"
            disabled={suppliers.length === 0 || products.length === 0}
            onClick={() => setShowCreate(true)}
            className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Confirm goods receipt</span>
          </button>
        )}
      </div>

      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-on-surface">Confirmed Goods Receipts</h2>
          <span className="font-mono text-[11px] text-secondary-text">{receipts.length} GRNs</span>
        </div>

        {receipts.length === 0 ? (
          <div className="p-12 text-center">
            <PackageCheck className="w-5 h-5 text-secondary-text mx-auto mb-2" />
            <p className="text-[14px] font-medium text-on-surface">No goods receipts confirmed yet</p>
            <p className="text-[13px] text-secondary-text mt-1">
              Confirm a GRN against an open Purchase Order or directly from a supplier to update warehouse inventory.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">GRN #</th>
                  <th className="py-2.5 px-4 font-medium">PO Ref</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Warehouse</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium text-right">Stock Value</th>
                  <th className="py-2.5 px-4 font-medium text-right">Billing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {receipts.map((grn) => {
                  const sup = unwrapRef(grn.suppliers);
                  const wh = unwrapRef(grn.warehouses);
                  const po = unwrapRef(grn.purchase_orders);
                  const val = (grn.goods_receipt_lines ?? []).reduce(
                    (s, l) => s + Number(l.line_total ?? 0),
                    0,
                  );
                  return (
                    <tr key={grn.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium text-on-surface">
                        {grn.grn_number}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {po?.po_number ?? 'Direct GRN'}
                      </td>
                      <td className="py-3 px-4 text-on-surface">{sup?.name ?? 'Supplier'}</td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {wh?.code} · {wh?.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(grn.receipt_date)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatBDT(val)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/purchases/invoices?grnId=${grn.id}`}
                          className="inline-flex items-center px-2.5 py-1 rounded border border-outline bg-surface hover:bg-surface-subtle text-[12px] font-medium text-on-surface"
                        >
                          Post Bill
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm GRN Modal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="grn-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h2 id="grn-title" className="text-[15px] font-semibold text-on-surface">
                Confirm Goods Receipt (Intake Stock &amp; Batches)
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

            <form onSubmit={handleConfirmGRN} className="p-5 overflow-y-auto flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="grn-po" className="text-[12px] font-medium">
                    Link Purchase Order
                  </label>
                  <select
                    id="grn-po"
                    value={purchaseOrderId}
                    onChange={(e) => handleSelectPO(e.target.value)}
                    className="h-9 px-2.5 rounded border border-outline bg-surface text-[12px]"
                  >
                    <option value="">Direct Supplier Intake (No PO)</option>
                    {openOrders.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.po_number} ({po.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="grn-sup" className="text-[12px] font-medium">
                    Supplier *
                  </label>
                  <select
                    id="grn-sup"
                    required
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="h-9 px-2.5 rounded border border-outline bg-surface text-[12px]"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="grn-wh" className="text-[12px] font-medium">
                    Warehouse *
                  </label>
                  <select
                    id="grn-wh"
                    required
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="h-9 px-2.5 rounded border border-outline bg-surface text-[12px]"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="grn-date" className="text-[12px] font-medium">
                    Receipt Date
                  </label>
                  <input
                    id="grn-date"
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="h-9 px-2.5 rounded border border-outline bg-surface font-mono text-[12px]"
                  />
                </div>
              </div>

              <div className="rounded border border-outline overflow-hidden">
                <div className="px-3.5 py-2 bg-surface-subtle border-b border-outline flex items-center justify-between">
                  <span className="text-[12px] font-medium">Received Items, Batches &amp; Damages</span>
                  {!purchaseOrderId && (
                    <button
                      type="button"
                      onClick={() => {
                        const p = products[0];
                        if (!p) return;
                        const uo = getProductPurchaseUnits(p, productUnits);
                        const pref = uo.find((u) => u.id === p.default_purchase_unit_id) ?? uo[0];
                        setLines((prev) => [
                          ...prev,
                          {
                            purchaseOrderLineId: '',
                            productId: p.id,
                            unitId: pref?.id ?? p.base_unit_id,
                            receivedQuantity: '1',
                            damagedQuantity: '0',
                            unitCost: String(
                              Math.round(Number(p.purchase_price ?? 0) * (pref?.factor ?? 1) * 100) / 100,
                            ),
                            batchNumber: `B-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
                            expiryDate: '',
                          },
                        ]);
                      }}
                      className="text-[12px] font-medium text-on-surface hover:underline"
                    >
                      + Add line
                    </button>
                  )}
                </div>

                <div className="divide-y divide-outline">
                  {lines.map((line, idx) => {
                    const prod = products.find((p) => p.id === line.productId);
                    const unitOpts = prod ? getProductPurchaseUnits(prod, productUnits) : [];
                    return (
                      <div key={idx} className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-4 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Product</span>
                          <select
                            disabled={Boolean(line.purchaseOrderLineId)}
                            value={line.productId}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, productId: e.target.value } : r,
                                ),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface text-[12px]"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.sku} · {p.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Unit</span>
                          <select
                            value={line.unitId}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, unitId: e.target.value } : r)),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px]"
                          >
                            {unitOpts.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.short_code}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Good Qty</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.receivedQuantity}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, receivedQuantity: e.target.value } : r,
                                ),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                          />
                        </div>

                        <div className="sm:col-span-2 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Damaged</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.damagedQuantity}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, damagedQuantity: e.target.value } : r,
                                ),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                          />
                        </div>

                        <div className="sm:col-span-2 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Unit Cost (৳)</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.unitCost}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r)),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                          />
                        </div>

                        <div className="sm:col-span-5 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Batch / Lot #</span>
                          <input
                            value={line.batchNumber}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, batchNumber: e.target.value } : r)),
                              )
                            }
                            placeholder="BATCH-001"
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px]"
                          />
                        </div>

                        <div className="sm:col-span-5 flex flex-col gap-1">
                          <span className="text-[10px] text-secondary-text">Expiry Date</span>
                          <input
                            type="date"
                            value={line.expiryDate}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, expiryDate: e.target.value } : r)),
                              )
                            }
                            className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px]"
                          />
                        </div>

                        <div className="sm:col-span-2 flex justify-end">
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-secondary-text hover:text-error"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="grn-notes" className="text-[12px] font-medium">
                  Inspection Notes
                </label>
                <input
                  id="grn-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Challan verification, damaged carton count notes..."
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                />
              </div>

              <div className="pt-3 border-t border-outline flex items-center justify-end gap-2">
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
                  <span>Confirm receipt &amp; add stock</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
