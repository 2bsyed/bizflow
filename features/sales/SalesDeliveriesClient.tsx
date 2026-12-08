'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Truck, X } from 'lucide-react';
import { formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';
import { SalesSubnav } from '@/features/sales/SalesSubnav';

interface DeliveryRow {
  id: string;
  delivery_number: string;
  status: string;
  dispatch_date: string;
  driver_name: string | null;
  vehicle_number: string | null;
  customers?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  warehouses?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  sales_orders?: { id: string; order_number: string; status: string } | Array<{ id: string; order_number: string; status: string }> | null;
  sales_invoices?: { id: string; invoice_number: string } | Array<{ id: string; invoice_number: string }> | null;
  delivery_lines?: Array<{
    id: string;
    quantity: number;
    products?: { name: string } | Array<{ name: string }> | null;
    units?: { short_code: string } | Array<{ short_code: string }> | null;
  }>;
}

interface OpenOrderOption {
  id: string;
  order_number: string;
  warehouse_id: string;
  status: string;
  customers?: { name: string } | Array<{ name: string }> | null;
  sales_order_lines?: Array<{
    id: string;
    product_id: string;
    unit_id: string;
    quantity: number;
    quantity_base: number;
    delivered_quantity_base: number;
    products?: { name: string } | Array<{ name: string }> | null;
    units?: { short_code: string } | Array<{ short_code: string }> | null;
  }>;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function SalesDeliveriesClient({
  deliveries,
  openOrders,
  stats,
  canDispatch,
}: {
  deliveries: DeliveryRow[];
  openOrders: OpenOrderOption[];
  stats: {
    totalSales: number;
    pendingOrders: number;
    deliveredOrders: number;
    unpaidInvoicesCount: number;
    unpaidAmount: number;
  };
  canDispatch: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(openOrders[0]?.id ?? '');
  const [driverName, setDriverName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [lineQtys, setLineQtys] = useState<Record<string, string>>({});

  const selectedOrder = openOrders.find((o) => o.id === selectedOrderId);

  function initOrderQtys(orderId: string) {
    setSelectedOrderId(orderId);
    const ord = openOrders.find((o) => o.id === orderId);
    const next: Record<string, string> = {};
    for (const l of ord?.sales_order_lines ?? []) {
      const ratio = l.quantity_base > 0 ? l.quantity / l.quantity_base : 1;
      const remQty = Math.max(0, (Number(l.quantity_base) - Number(l.delivered_quantity_base)) * ratio);
      next[l.id] = remQty > 0 ? String(Number(remQty.toFixed(4))) : '0';
    }
    setLineQtys(next);
  }

  async function handleDispatch(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    const payloadLines = (selectedOrder.sales_order_lines ?? [])
      .map((l) => ({
        sales_order_line_id: l.id,
        product_id: l.product_id,
        unit_id: l.unit_id,
        quantity: Number(lineQtys[l.id] ?? 0),
      }))
      .filter((l) => l.quantity > 0);

    if (payloadLines.length === 0) {
      showToast('Specify positive dispatch quantity for at least one line', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/sales/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse_id: selectedOrder.warehouse_id,
          sales_order_id: selectedOrder.id,
          driver_name: driverName || null,
          vehicle_number: vehicleNumber || null,
          idempotency_key: `del-so-${selectedOrder.id}-${Date.now()}`,
          lines: payloadLines,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Dispatch failed');
      showToast(`Dispatched ${json.delivery_number}`, 'success');
      setShowModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Deliveries
          </h1>
          <p className="mt-1 text-[13px] text-secondary-text">
            Dispatch full or partial shipments from orders using FEFO batch allocation.
          </p>
        </div>
        {canDispatch && openOrders.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const firstOrder = openOrders[0];
              if (firstOrder) initOrderQtys(firstOrder.id);
              setShowModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Dispatch Delivery</span>
          </button>
        )}
      </div>

      <SalesSubnav active="deliveries" stats={stats} />

      <section className="overflow-hidden rounded-md border border-outline bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead className="border-b border-outline bg-surface-subtle">
              <tr>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Delivery #</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Order / Invoice</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Items Dispatched</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Driver / Vehicle</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {deliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Truck className="h-5 w-5 text-muted-text" />
                      <p className="text-[13px] font-medium text-on-surface">No deliveries dispatched yet</p>
                      <p className="text-[12px] text-secondary-text">
                        Dispatch full or partial shipments from a confirmed order or posted invoice.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                deliveries.map((d) => {
                  const cust = unwrap(d.customers);
                  const so = unwrap(d.sales_orders);
                  const inv = unwrap(d.sales_invoices);
                  return (
                    <tr key={d.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                        {d.delivery_number}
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
                      <td className="px-4 py-3 font-mono text-[12px] text-secondary-text whitespace-nowrap">
                        {so?.order_number || '—'}
                        {inv && (
                          <div>
                            <Link href={`/sales/invoices/${inv.id}`} className="text-on-surface hover:underline">
                              {inv.invoice_number}
                            </Link>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-dark-charcoal">
                        {(d.delivery_lines ?? [])
                          .map((dl) => {
                            const p = unwrap(dl.products);
                            const u = unwrap(dl.units);
                            return `${p?.name ?? 'Item'}: ${dl.quantity} ${u?.short_code ?? ''}`;
                          })
                          .join(', ')}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">
                        {[d.driver_name, d.vehicle_number].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">
                        {formatDate(d.dispatch_date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded bg-success-container px-2 py-0.5 text-[11px] font-medium text-on-success-container">
                          {d.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-lg rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Dispatch Partial / Full Order</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDispatch} className="mt-4 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Sales Order *</label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => initOrderQtys(e.target.value)}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                >
                  {openOrders.map((o) => {
                    const cust = unwrap(o.customers);
                    return (
                      <option key={o.id} value={o.id}>
                        {o.order_number} — {cust?.name ?? 'Customer'} ({o.status})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Driver Name</label>
                  <input
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Vehicle #</label>
                  <input
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-2">
                {(selectedOrder.sales_order_lines ?? []).map((l) => {
                  const prod = unwrap(l.products);
                  const unit = unwrap(l.units);
                  const ratio = l.quantity_base > 0 ? l.quantity / l.quantity_base : 1;
                  const remaining = Math.max(
                    0,
                    (Number(l.quantity_base) - Number(l.delivered_quantity_base)) * ratio,
                  );
                  return (
                    <div key={l.id} className="flex items-center justify-between rounded border border-outline p-2.5 text-[12px]">
                      <div>
                        <div className="font-medium text-on-surface">{prod?.name ?? 'Item'}</div>
                        <div className="text-secondary-text">
                          Remaining to deliver: {remaining.toFixed(2)} {unit?.short_code ?? ''}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={remaining}
                        step="0.01"
                        value={lineQtys[l.id] ?? '0'}
                        onChange={(e) => setLineQtys({ ...lineQtys, [l.id]: e.target.value })}
                        className="h-8 w-24 rounded border border-outline bg-surface px-2 text-right tabular-nums focus:border-primary focus:outline-none"
                      />
                    </div>
                  );
                })}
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
                  <span>{submitting ? 'Dispatching...' : 'Dispatch Delivery'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
