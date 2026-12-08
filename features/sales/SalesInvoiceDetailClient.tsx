'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Printer,
  RotateCcw,
  Truck,
  X,
} from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';

interface InvoiceDetailProps {
  invoice: {
    id: string;
    invoice_number: string;
    sales_order_id: string | null;
    customer_id: string;
    warehouse_id: string;
    status: string;
    invoice_date: string;
    due_date: string | null;
    subtotal: number;
    discount_total: number;
    total_amount: number;
    cogs_total: number;
    paid_amount: number;
    notes: string | null;
    customers?: {
      id: string;
      code: string;
      name: string;
      owner_name: string | null;
      phone: string | null;
      address: string | null;
      territory: string | null;
      outstanding_balance: number;
    } | Array<{
      id: string;
      code: string;
      name: string;
      owner_name: string | null;
      phone: string | null;
      address: string | null;
      territory: string | null;
      outstanding_balance: number;
    }> | null;
    warehouses?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
    sales_orders?: {
      id: string;
      order_number: string;
      status: string;
      sales_order_lines?: Array<{
        id: string;
        product_id: string;
        unit_id: string;
        quantity: number;
        quantity_base: number;
        delivered_quantity_base: number;
      }>;
    } | Array<{
      id: string;
      order_number: string;
      status: string;
      sales_order_lines?: Array<{
        id: string;
        product_id: string;
        unit_id: string;
        quantity: number;
        quantity_base: number;
        delivered_quantity_base: number;
      }>;
    }> | null;
    sales_invoice_lines?: Array<{
      id: string;
      sales_order_line_id: string | null;
      product_id: string;
      unit_id: string;
      quantity: number;
      quantity_base: number;
      unit_price: number;
      discount_amount: number;
      line_total: number;
      products?: { id: string; sku: string; name: string } | Array<{ id: string; sku: string; name: string }> | null;
      units?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }> | null;
    }>;
  };
  deliveries: Array<{
    id: string;
    delivery_number: string;
    status: string;
    dispatch_date: string;
    driver_name: string | null;
    vehicle_number: string | null;
    delivery_lines?: Array<{
      id: string;
      quantity: number;
      quantity_base: number;
      unit_cost: number;
      products?: { name: string; sku: string } | Array<{ name: string; sku: string }> | null;
      units?: { short_code: string } | Array<{ short_code: string }> | null;
    }>;
  }>;
  allocations: Array<{
    id: string;
    amount: number;
    payments?: {
      id: string;
      payment_number: string;
      payment_method: string;
      payment_date: string;
      reference_number: string | null;
    } | Array<{
      id: string;
      payment_number: string;
      payment_method: string;
      payment_date: string;
      reference_number: string | null;
    }> | null;
  }>;
  returns: Array<{
    id: string;
    return_number: string;
    return_date: string;
    total_amount: number;
    reason: string | null;
  }>;
  organizationName: string;
  canManageSales: boolean;
  canCollect: boolean;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function SalesInvoiceDetailClient({
  invoice,
  deliveries,
  allocations,
  returns,
  organizationName,
  canManageSales,
  canCollect,
}: InvoiceDetailProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const customer = unwrap(invoice.customers);
  const warehouse = unwrap(invoice.warehouses);
  const salesOrder = unwrap(invoice.sales_orders);
  const lines = invoice.sales_invoice_lines ?? [];

  const remainingDue = Math.max(0, Number(invoice.total_amount) - Number(invoice.paid_amount));

  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [deliveryQtys, setDeliveryQtys] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const l of lines) {
      map[l.id] = String(l.quantity);
    }
    return map;
  });
  const [driverName, setDriverName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');

  const [payAmount, setPayAmount] = useState(String(remainingDue > 0 ? remainingDue : ''));
  const [payMethod, setPayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'MFS' | 'CHEQUE'>('CASH');
  const [payRef, setPayRef] = useState('');

  const [returnLineId, setReturnLineId] = useState(lines[0]?.id ?? '');
  const [returnQty, setReturnQty] = useState('1');
  const [returnCondition, setReturnCondition] = useState<'SALEABLE' | 'DAMAGED' | 'EXPIRED'>('SALEABLE');
  const [returnReason, setReturnReason] = useState('');

  async function handleDispatchDelivery(e: React.FormEvent) {
    e.preventDefault();
    const payloadLines = lines
      .map((l) => ({
        sales_order_line_id: l.sales_order_line_id || null,
        product_id: l.product_id,
        unit_id: l.unit_id,
        quantity: Number(deliveryQtys[l.id] || 0),
      }))
      .filter((l) => l.quantity > 0);

    if (payloadLines.length === 0) {
      showToast('Enter positive delivery quantities for at least one line', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/sales/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse_id: invoice.warehouse_id,
          sales_order_id: invoice.sales_order_id || null,
          sales_invoice_id: invoice.id,
          driver_name: driverName || null,
          vehicle_number: vehicleNumber || null,
          idempotency_key: `del-inv-${invoice.id}-${Date.now()}`,
          lines: payloadLines,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to dispatch delivery');
      showToast(`Dispatched delivery ${json.delivery_number}`, 'success');
      setShowDeliverModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delivery dispatch failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('Enter a valid positive payment amount', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const allocAmt = Math.min(amt, remainingDue);
      const res = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: invoice.customer_id,
          amount: amt,
          payment_method: payMethod,
          reference_number: payRef || null,
          allocations: allocAmt > 0 ? [{ sales_invoice_id: invoice.id, amount: allocAmt }] : [],
          idempotency_key: `inv-pay-${invoice.id}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Payment failed');
      showToast(`Recorded payment ${json.payment_number}`, 'success');
      setShowPayModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateReturn(e: React.FormEvent) {
    e.preventDefault();
    const targetLine = lines.find((l) => l.id === returnLineId);
    if (!targetLine || Number(returnQty) <= 0) {
      showToast('Select a product and valid return quantity', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/sales/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: invoice.customer_id,
          warehouse_id: invoice.warehouse_id,
          sales_invoice_id: invoice.id,
          reason: returnReason || null,
          idempotency_key: `ret-inv-${invoice.id}-${Date.now()}`,
          lines: [
            {
              product_id: targetLine.product_id,
              unit_id: targetLine.unit_id,
              quantity: Number(returnQty),
              condition: returnCondition,
              unit_price: Number(targetLine.unit_price),
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Return failed');
      showToast(`Return ${json.return_number} & Credit Note ${json.credit_note_number} issued`, 'success');
      setShowReturnModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/sales/invoices"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111] print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Invoices
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-[#111111]">
              {invoice.invoice_number}
            </h1>
            <span className="rounded border border-[#E5E5E5] bg-white px-2.5 py-0.5 text-xs font-medium text-[#242424]">
              {invoice.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#737373]">
            {customer ? (
              <Link href={`/customers/${customer.id}`} className="font-medium text-[#111111] hover:underline">
                {customer.name}
              </Link>
            ) : (
              'Customer'
            )}
            {salesOrder ? ` • Order ${salesOrder.order_number} (${salesOrder.status})` : ''}
            {warehouse ? ` • ${warehouse.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
          >
            <Printer className="h-4 w-4 text-[#737373]" />
            Print
          </button>
          {canManageSales && invoice.status !== 'VOID' && (
            <>
              <button
                type="button"
                onClick={() => setShowDeliverModal(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
              >
                <Truck className="h-4 w-4 text-[#737373]" />
                Create Delivery
              </button>
              <button
                type="button"
                onClick={() => setShowReturnModal(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
              >
                <RotateCcw className="h-4 w-4 text-[#737373]" />
                Sales Return
              </button>
            </>
          )}
          {canCollect && remainingDue > 0 && invoice.status !== 'VOID' && (
            <button
              type="button"
              onClick={() => {
                setPayAmount(String(remainingDue));
                setShowPayModal(true);
              }}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
            >
              <CreditCard className="h-4 w-4" />
              Record Payment
            </button>
          )}
        </div>
      </div>

      {/* 3 Financial KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Invoice Total</div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(invoice.total_amount)}
          </p>
          <p className="mt-1 text-xs text-[#737373]">
            Issued {formatDate(invoice.invoice_date)} • Due {formatDate(invoice.due_date)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Paid / Credited</div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {formatBDT(invoice.paid_amount)}
          </p>
          <p className="mt-1 text-xs text-[#737373]">{allocations.length} payment allocation(s)</p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Remaining Balance</div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(remainingDue)}
          </p>
          <p className="mt-1 text-xs text-[#737373]">COGS recognized: {formatBDT(invoice.cogs_total)}</p>
        </div>
      </div>

      {/* Print-ready Invoice Sheet */}
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 sm:flex-row">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#737373]">From Distributor</div>
            <div className="mt-1 text-base font-semibold text-[#111111]">{organizationName}</div>
            <div className="text-xs text-[#737373]">Warehouse: {warehouse?.name || 'Main'}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Bill To</div>
            <div className="mt-1 text-base font-semibold text-[#111111]">{customer?.name}</div>
            <div className="text-xs text-[#737373]">
              {[customer?.phone, customer?.territory, customer?.address].filter(Boolean).join(' • ')}
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="py-2.5">Product</th>
                <th className="py-2.5 text-right">Qty</th>
                <th className="py-2.5 text-right">Unit Price</th>
                <th className="py-2.5 text-right">Discount</th>
                <th className="py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {lines.map((l) => {
                const prod = unwrap(l.products);
                const unit = unwrap(l.units);
                return (
                  <tr key={l.id}>
                    <td className="py-3">
                      <div className="font-medium text-[#111111]">{prod?.name ?? 'Product'}</div>
                      <div className="font-mono text-xs text-[#737373]">{prod?.sku}</div>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">
                      {l.quantity} {unit?.short_code ?? ''}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">{formatBDT(l.unit_price)}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-[#737373]">
                      {formatBDT(l.discount_amount)}
                    </td>
                    <td className="py-3 text-right font-mono font-medium tabular-nums">
                      {formatBDT(l.line_total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deliveries & Payment Allocations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:hidden">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
            <h2 className="text-sm font-semibold text-[#111111]">Dispatched Deliveries ({deliveries.length})</h2>
          </div>
          {deliveries.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#737373]">
              No goods dispatched for this invoice yet. Use Create Delivery to dispatch full or partial shipments.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E5E5]">
              {deliveries.map((d) => (
                <div key={d.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#111111]">{d.delivery_number}</span>
                    <span className="text-[#737373]">{formatDate(d.dispatch_date)}</span>
                  </div>
                  <div className="mt-1 text-[#737373]">
                    {(d.delivery_lines ?? []).map((dl) => {
                      const p = unwrap(dl.products);
                      const u = unwrap(dl.units);
                      return `${p?.name ?? 'Item'}: ${dl.quantity} ${u?.short_code ?? ''}`;
                    }).join(' | ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
            <h2 className="text-sm font-semibold text-[#111111]">
              Payments &amp; Returns ({allocations.length + returns.length})
            </h2>
          </div>
          {allocations.length === 0 && returns.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#737373]">No payments or returns linked yet.</p>
          ) : (
            <div className="divide-y divide-[#E5E5E5]">
              {allocations.map((a) => {
                const pay = unwrap(a.payments);
                return (
                  <div key={a.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-[#111111]">
                        {pay?.payment_number ?? 'Payment'}
                      </div>
                      <div className="text-[#737373]">
                        {pay?.payment_method} • {formatDate(pay?.payment_date)}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-emerald-700">{formatBDT(a.amount)}</span>
                  </div>
                );
              })}
              {returns.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-[#111111]">{r.return_number} (Return)</div>
                    <div className="text-[#737373]">{r.reason || formatDate(r.return_date)}</div>
                  </div>
                  <span className="font-mono font-semibold text-amber-700">{formatBDT(r.total_amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Partial/Full Delivery Modal */}
      {showDeliverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Dispatch Partial or Full Delivery</h2>
              <button
                type="button"
                onClick={() => setShowDeliverModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDispatchDelivery} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Driver Name</label>
                  <input
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Md. Hasan"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Vehicle / Van #</label>
                  <input
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="DM-MA-11-4421"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#242424]">Quantities to Dispatch Now</div>
                {lines.map((l) => {
                  const prod = unwrap(l.products);
                  const unit = unwrap(l.units);
                  return (
                    <div key={l.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E5E5] p-2.5 text-xs">
                      <div>
                        <div className="font-medium text-[#111111]">{prod?.name ?? 'Product'}</div>
                        <div className="text-[#737373]">
                          Billed: {l.quantity} {unit?.short_code ?? ''}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={deliveryQtys[l.id] ?? '0'}
                        onChange={(e) => setDeliveryQtys({ ...deliveryQtys, [l.id]: e.target.value })}
                        className="h-8 w-24 rounded border border-[#E5E5E5] px-2 text-right font-mono"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowDeliverModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Dispatching...' : 'Confirm Dispatch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Record Payment on {invoice.invoice_number}</h2>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div className="rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] px-3 py-2 text-xs text-[#242424]">
                Remaining Invoice Due: <strong className="font-mono">{formatBDT(remainingDue)}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Amount (BDT) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="MFS">MFS</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424]">Reference / TrxID</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sales Return Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Sales Return &amp; Credit Note</h2>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateReturn} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#242424]">Returned Item</label>
                <select
                  value={returnLineId}
                  onChange={(e) => setReturnLineId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                >
                  {lines.map((l) => {
                    const p = unwrap(l.products);
                    const u = unwrap(l.units);
                    return (
                      <option key={l.id} value={l.id}>
                        {p?.name ?? 'Product'} ({l.quantity} {u?.short_code ?? ''})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Return Quantity</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={returnQty}
                    onChange={(e) => setReturnQty(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Stock Condition</label>
                  <select
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as typeof returnCondition)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                  >
                    <option value="SALEABLE">Saleable (Restock)</option>
                    <option value="DAMAGED">Damaged (Write-off)</option>
                    <option value="EXPIRED">Expired (Write-off)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424]">Reason</label>
                <input
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Unsold excess stock / Damaged in transit"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowReturnModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Processing...' : 'Issue Return & Credit Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
