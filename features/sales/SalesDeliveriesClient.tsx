'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Truck, X } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">Deliveries &amp; Dispatch</h1>
          <p className="mt-1 text-sm text-[#737373]">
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
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
          >
            <Plus className="h-4 w-4" />
            Dispatch Delivery
          </button>
        )}
      </div>

      <SalesSubnav active="deliveries" stats={stats} />

      <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Delivery #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Order / Invoice</th>
                <th className="px-4 py-3">Items Dispatched</th>
                <th className="px-4 py-3">Driver / Vehicle</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {deliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#737373]">
                    <Truck className="mx-auto mb-2 h-5 w-5 text-[#A0A0A0]" />
                    No deliveries dispatched yet.
                  </td>
                </tr>
              ) : (
                deliveries.map((d) => {
                  const cust = unwrap(d.customers);
                  const so = unwrap(d.sales_orders);
                  const inv = unwrap(d.sales_invoices);
                  return (
                    <tr key={d.id} className="hover:bg-[#F7F7F5]/60">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#111111]">
                        {d.delivery_number}
                      </td>
                      <td className="px-4 py-3">
                        {cust ? (
                          <Link href={`/customers/${cust.id}`} className="font-medium text-[#111111] hover:underline">
                            {cust.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#737373]">
                        {so?.order_number || '—'}
                        {inv && (
                          <div>
                            <Link href={`/sales/invoices/${inv.id}`} className="text-[#111111] hover:underline">
                              {inv.invoice_number}
                            </Link>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#242424]">
                        {(d.delivery_lines ?? [])
                          .map((dl) => {
                            const p = unwrap(dl.products);
                            const u = unwrap(dl.units);
                            return `${p?.name ?? 'Item'}: ${dl.quantity} ${u?.short_code ?? ''}`;
                          })
                          .join(', ')}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#737373]">
                        {[d.driver_name, d.vehicle_number].filter(Boolean).join(' • ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#737373]">{formatDate(d.dispatch_date)}</td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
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
      </div>

      {showModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Dispatch Partial / Full Order</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDispatch} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#242424]">Sales Order *</label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => initOrderQtys(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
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
                  <label className="block text-xs font-medium text-[#242424]">Driver Name</label>
                  <input
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Vehicle #</label>
                  <input
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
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
                    <div key={l.id} className="flex items-center justify-between rounded-lg border border-[#E5E5E5] p-2.5 text-xs">
                      <div>
                        <div className="font-medium text-[#111111]">{prod?.name ?? 'Item'}</div>
                        <div className="text-[#737373]">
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
                        className="h-8 w-24 rounded border border-[#E5E5E5] px-2 text-right font-mono"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Dispatching...' : 'Dispatch Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
