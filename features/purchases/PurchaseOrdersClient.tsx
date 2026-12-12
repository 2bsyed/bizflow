'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Search, ShoppingBag, Trash2, X } from 'lucide-react';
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

interface POLine {
  id: string;
  product_id: string;
  unit_id: string;
  quantity: number;
  quantity_base: number;
  received_quantity_base: number;
  unit_cost: number;
  line_total: number;
  products?: { id: string; sku: string; name: string } | Array<{ id: string; sku: string; name: string }> | null;
  units?: { id: string; short_code: string } | Array<{ id: string; short_code: string }> | null;
}

interface PORow {
  id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  total_amount: number;
  suppliers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  warehouses?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  purchase_order_lines?: POLine[];
}

interface DraftLine {
  productId: string;
  unitId: string;
  quantity: string;
  unitCost: string;
}

export function PurchaseOrdersClient({
  orders,
  suppliers,
  warehouses,
  products,
  productUnits,
  canManage,
}: {
  orders: PORow[];
  suppliers: PurchasingSupplierOption[];
  warehouses: PurchasingWarehouseOption[];
  products: PurchasingProductOption[];
  productUnits: PurchasingProductUnitOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>(() => {
    const firstProd = products[0];
    if (!firstProd) return [];
    const unitOpts = getProductPurchaseUnits(firstProd, productUnits);
    const defaultUnit =
      unitOpts.find((u) => u.id === firstProd.default_purchase_unit_id) ?? unitOpts[0];
    return [
      {
        productId: firstProd.id,
        unitId: defaultUnit?.id ?? firstProd.base_unit_id,
        quantity: '10',
        unitCost: String(
          Math.round(Number(firstProd.purchase_price ?? 0) * (defaultUnit?.factor ?? 1) * 100) /
            100,
        ),
      },
    ];
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((po) => {
      const sup = unwrapRef(po.suppliers);
      return (
        po.po_number.toLowerCase().includes(q) ||
        (sup?.name ?? '').toLowerCase().includes(q) ||
        po.status.toLowerCase().includes(q)
      );
    });
  }, [orders, search]);

  const draftTotal = lines.reduce(
    (sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0),
    0,
  );

  const handleProductSelect = (idx: number, nextProductId: string) => {
    const prod = products.find((p) => p.id === nextProductId);
    if (!prod) return;
    const unitOpts = getProductPurchaseUnits(prod, productUnits);
    const pref = unitOpts.find((u) => u.id === prod.default_purchase_unit_id) ?? unitOpts[0];
    const cost = Math.round(Number(prod.purchase_price ?? 0) * (pref?.factor ?? 1) * 100) / 100;
    setLines((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              productId: nextProductId,
              unitId: pref?.id ?? prod.base_unit_id,
              unitCost: String(cost),
            }
          : row,
      ),
    );
  };

  const handleUnitSelect = (idx: number, nextUnitId: string) => {
    const row = lines[idx];
    if (!row) return;
    const prod = products.find((p) => p.id === row.productId);
    if (!prod) return;
    const unitOpts = getProductPurchaseUnits(prod, productUnits);
    const chosen = unitOpts.find((u) => u.id === nextUnitId);
    const cost = Math.round(Number(prod.purchase_price ?? 0) * (chosen?.factor ?? 1) * 100) / 100;
    setLines((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, unitId: nextUnitId, unitCost: String(cost) } : item,
      ),
    );
  };

  const handleAddLine = () => {
    const prod = products[0];
    if (!prod) return;
    const unitOpts = getProductPurchaseUnits(prod, productUnits);
    const pref = unitOpts.find((u) => u.id === prod.default_purchase_unit_id) ?? unitOpts[0];
    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        unitId: pref?.id ?? prod.base_unit_id,
        quantity: '1',
        unitCost: String(
          Math.round(Number(prod.purchase_price ?? 0) * (pref?.factor ?? 1) * 100) / 100,
        ),
      },
    ]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchases/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          orderDate,
          expectedDate,
          notes,
          status: 'ISSUED',
          lines: lines.map((l) => ({
            productId: l.productId,
            unitId: l.unitId,
            quantity: Number(l.quantity),
            unitCost: Number(l.unitCost),
          })),
          idempotencyKey: `po-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to issue purchase order');
      }
      showToast(`Issued ${payload.result.po_number} (stock unchanged until Goods Receipt)`, 'success');
      setShowCreate(false);
      setNotes('');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to create purchase order', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const totalOpenPOValue = orders
    .filter((o) => o.status === 'ISSUED' || o.status === 'PARTIALLY_RECEIVED')
    .reduce((sum, o) => sum + Number(o.total_amount ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Purchase Orders
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Issue manufacturer purchase orders. Inventory increases strictly upon Goods Receipt confirmation.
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
            <span>New purchase order</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Total Purchase Orders</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {orders.length}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Open Commitments</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(totalOpenPOValue)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Pending Receipt</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-warning mt-1">
            {orders.filter((o) => o.status === 'ISSUED' || o.status === 'PARTIALLY_RECEIVED').length}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="p-4 border-b border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PO number, supplier, status..."
              className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
            />
          </div>
          <span className="font-mono text-[11px] text-secondary-text">
            {filtered.length} orders
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <ShoppingBag className="w-5 h-5 text-secondary-text mx-auto mb-2" />
            <p className="text-[14px] font-medium text-on-surface">No purchase orders yet</p>
            <p className="text-[13px] text-secondary-text mt-1">
              {suppliers.length === 0
                ? 'Add a supplier in Suppliers -> Supplier Directory first.'
                : 'Issue a purchase order to procure stock from your manufacturer.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">PO Number</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Warehouse</th>
                  <th className="py-2.5 px-4 font-medium">Order Date</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((po) => {
                  const sup = unwrapRef(po.suppliers);
                  const wh = unwrapRef(po.warehouses);
                  return (
                    <tr key={po.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium text-on-surface">
                        {po.po_number}
                      </td>
                      <td className="py-3 px-4 text-on-surface">{sup?.name ?? 'Supplier'}</td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {wh?.code} · {wh?.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(po.order_date)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-outline bg-surface-subtle text-on-surface">
                          {po.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatBDT(Number(po.total_amount))}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' ? (
                          <Link
                            href={`/purchases/receipts?poId=${po.id}`}
                            className="inline-flex items-center px-2.5 py-1 rounded border border-outline bg-surface hover:bg-surface-subtle text-[12px] font-medium text-on-surface"
                          >
                            Receive GRN
                          </Link>
                        ) : (
                          <Link
                            href="/purchases/invoices"
                            className="inline-flex items-center px-2.5 py-1 rounded border border-outline bg-surface-subtle text-[12px] font-medium text-secondary-text hover:text-on-surface"
                          >
                            Bills
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create PO Modal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-po-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h2 id="create-po-title" className="text-[15px] font-semibold text-on-surface">
                Issue Purchase Order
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

            <form onSubmit={handleCreate} className="p-5 overflow-y-auto flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="po-sup" className="text-[12px] font-medium text-on-surface">
                    Supplier *
                  </label>
                  <select
                    id="po-sup"
                    required
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="po-wh" className="text-[12px] font-medium text-on-surface">
                    Receiving Warehouse *
                  </label>
                  <select
                    id="po-wh"
                    required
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
                  <label htmlFor="po-date" className="text-[12px] font-medium text-on-surface">
                    Order Date
                  </label>
                  <input
                    id="po-date"
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="po-exp" className="text-[12px] font-medium text-on-surface">
                    Expected Delivery Date
                  </label>
                  <input
                    id="po-exp"
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              <div className="rounded border border-outline overflow-hidden">
                <div className="px-3.5 py-2 bg-surface-subtle border-b border-outline flex items-center justify-between">
                  <span className="text-[12px] font-medium text-on-surface">Order Lines</span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="text-[12px] font-medium text-on-surface hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add item
                  </button>
                </div>
                <div className="divide-y divide-outline">
                  {lines.map((line, idx) => {
                    const prod = products.find((p) => p.id === line.productId);
                    const unitOpts = prod ? getProductPurchaseUnits(prod, productUnits) : [];
                    return (
                      <div key={idx} className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <select
                          aria-label="Product"
                          value={line.productId}
                          onChange={(e) => handleProductSelect(idx, e.target.value)}
                          className="sm:col-span-5 h-9 px-2.5 rounded border border-outline bg-surface text-[12px]"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} · {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Unit"
                          value={line.unitId}
                          onChange={(e) => handleUnitSelect(idx, e.target.value)}
                          className="sm:col-span-2 h-9 px-2 rounded border border-outline bg-surface font-mono text-[12px]"
                        >
                          {unitOpts.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.short_code}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Quantity"
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                            )
                          }
                          placeholder="Qty"
                          className="sm:col-span-2 h-9 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                        />
                        <input
                          aria-label="Unit Cost"
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={line.unitCost}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r)),
                            )
                          }
                          placeholder="Cost"
                          className="sm:col-span-2 h-9 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          {lines.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove line"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-secondary-text hover:text-error rounded"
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
                <label htmlFor="po-notes" className="text-[12px] font-medium text-on-surface">
                  Notes
                </label>
                <input
                  id="po-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery schedule or terms notes"
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                />
              </div>

              <div className="pt-3 border-t border-outline flex items-center justify-between">
                <div className="text-[13px]">
                  Estimated PO Total:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatBDT(draftTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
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
                    <span>Issue PO</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
