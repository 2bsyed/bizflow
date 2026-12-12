'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Loader2, Plus, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';
import {
  getProductPurchaseUnits,
  unwrapRef,
  type PurchasingProductOption,
  type PurchasingProductUnitOption,
  type PurchasingSupplierOption,
} from './types';

interface GrnOption {
  id: string;
  grn_number: string;
  supplier_id: string;
  purchase_order_id: string | null;
}

interface PurchaseInvoiceRow {
  id: string;
  invoice_number: string;
  supplier_invoice_ref: string | null;
  supplier_id: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: number;
  paid_amount: number;
  status: string;
  suppliers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  goods_receipts?: { id: string; grn_number: string } | Array<{ id: string; grn_number: string }> | null;
}

export function PurchaseInvoicesClient({
  invoices,
  grns,
  suppliers,
  products,
  productUnits,
  canManage,
  initialGrnId,
}: {
  invoices: PurchaseInvoiceRow[];
  grns: GrnOption[];
  suppliers: PurchasingSupplierOption[];
  products: PurchasingProductOption[];
  productUnits: PurchasingProductUnitOption[];
  canManage: boolean;
  initialGrnId?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const initialGrn = grns.find((g) => g.id === initialGrnId);

  const [showCreate, setShowCreate] = useState(Boolean(initialGrn));
  const [submitting, setSubmitting] = useState(false);

  const [goodsReceiptId, setGoodsReceiptId] = useState(initialGrn?.id ?? '');
  const [supplierId, setSupplierId] = useState(initialGrn?.supplier_id ?? suppliers[0]?.id ?? '');
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [manualProductId, setManualProductId] = useState(products[0]?.id ?? '');
  const [manualQty, setManualQty] = useState('10');
  const [manualCost, setManualCost] = useState(() => {
    const p = products[0];
    return p ? String(p.purchase_price ?? 0) : '0';
  });

  const handleSelectGrn = (id: string) => {
    setGoodsReceiptId(id);
    const found = grns.find((g) => g.id === id);
    if (found) setSupplierId(found.supplier_id);
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const selectedGrn = grns.find((g) => g.id === goodsReceiptId);
      let manualLines: Array<{ productId: string; unitId: string; quantity: number; unitCost: number }> = [];
      if (!goodsReceiptId) {
        const prod = products.find((p) => p.id === manualProductId);
        if (prod) {
          const uo = getProductPurchaseUnits(prod, productUnits);
          const pref = uo.find((u) => u.id === prod.default_purchase_unit_id) ?? uo[0];
          manualLines = [
            {
              productId: prod.id,
              unitId: pref?.id ?? prod.base_unit_id,
              quantity: Number(manualQty),
              unitCost: Number(manualCost),
            },
          ];
        }
      }

      const res = await fetch('/api/purchases/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          goodsReceiptId,
          purchaseOrderId: selectedGrn?.purchase_order_id ?? '',
          supplierInvoiceRef,
          invoiceDate,
          dueDate,
          notes,
          lines: manualLines,
          idempotencyKey: `pinv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to post purchase invoice');
      }
      showToast(`Posted bill ${payload.result.invoice_number}`, 'success');
      setShowCreate(false);
      setSupplierInvoiceRef('');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to create purchase invoice', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Purchase Invoices
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Post vendor bills from Goods Receipts or manual entries to record supplier payables.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            disabled={suppliers.length === 0}
            onClick={() => setShowCreate(true)}
            className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Post purchase invoice</span>
          </button>
        )}
      </div>

      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-on-surface">Supplier Bills</h2>
          <Link href="/suppliers/payables" className="text-[12px] font-medium text-secondary-text hover:text-on-surface">
            Settle payables →
          </Link>
        </div>

        {invoices.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-5 h-5 text-secondary-text mx-auto mb-2" />
            <p className="text-[14px] font-medium text-on-surface">No purchase invoices posted</p>
            <p className="text-[13px] text-secondary-text mt-1">
              Create a bill from a confirmed GRN or supplier delivery note to track payables.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Bill #</th>
                  <th className="py-2.5 px-4 font-medium">Vendor Ref</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">GRN</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {invoices.map((inv) => {
                  const sup = unwrapRef(inv.suppliers);
                  const grn = unwrapRef(inv.goods_receipts);
                  const due = Math.max(Number(inv.total_amount) - Number(inv.paid_amount), 0);
                  return (
                    <tr key={inv.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium text-on-surface">
                        {inv.invoice_number}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {inv.supplier_invoice_ref || '—'}
                      </td>
                      <td className="py-3 px-4 text-on-surface">{sup?.name ?? 'Supplier'}</td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {grn?.grn_number ?? 'Direct'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(inv.invoice_date)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-outline bg-surface-subtle">
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatBDT(Number(inv.total_amount))}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatBDT(due)}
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
          aria-labelledby="pinv-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h2 id="pinv-title" className="text-[15px] font-semibold">
                Post Purchase Invoice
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

            <form onSubmit={handleCreateBill} className="p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="pinv-grn" className="text-[12px] font-medium">
                  Derive From Confirmed GRN (Optional)
                </label>
                <select
                  id="pinv-grn"
                  value={goodsReceiptId}
                  onChange={(e) => handleSelectGrn(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                >
                  <option value="">Manual Bill Entry (No GRN)</option>
                  {grns.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.grn_number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pinv-sup" className="text-[12px] font-medium">
                    Supplier *
                  </label>
                  <select
                    id="pinv-sup"
                    required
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
                  <label htmlFor="pinv-ref" className="text-[12px] font-medium">
                    Vendor Invoice Ref #
                  </label>
                  <input
                    id="pinv-ref"
                    value={supplierInvoiceRef}
                    onChange={(e) => setSupplierInvoiceRef(e.target.value)}
                    placeholder="INV-MFG-2026-88"
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              {!goodsReceiptId && products.length > 0 && (
                <div className="p-3 rounded border border-outline bg-surface-subtle grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={manualProductId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setManualProductId(e.target.value);
                      if (prod) setManualCost(String(prod.purchase_price ?? 0));
                    }}
                    className="h-8 px-2 rounded border border-outline bg-surface text-[12px]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    placeholder="Qty"
                    className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualCost}
                    onChange={(e) => setManualCost(e.target.value)}
                    placeholder="Cost"
                    className="h-8 px-2 rounded border border-outline bg-surface font-mono text-[12px] text-right"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pinv-date" className="text-[12px] font-medium">
                    Bill Date
                  </label>
                  <input
                    id="pinv-date"
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pinv-due" className="text-[12px] font-medium">
                    Due Date (Optional)
                  </label>
                  <input
                    id="pinv-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pinv-notes" className="text-[12px] font-medium">
                  Notes
                </label>
                <input
                  id="pinv-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                />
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
                  <span>Post supplier bill</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
