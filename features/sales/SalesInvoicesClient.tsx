'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { evaluateCreditLimit } from '@/lib/utils/receivables';
import { useToast } from '@/components/shared/ToastProvider';
import { SalesSubnav } from '@/features/sales/SalesSubnav';

interface InvoiceRow {
  id: string;
  invoice_number: string;
  status: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: number;
  paid_amount: number;
  customers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  sales_orders?: { id: string; order_number: string } | Array<{ id: string; order_number: string }> | null;
}

interface FormCustomer {
  id: string;
  code: string;
  name: string;
  credit_limit: number;
  outstanding_balance: number;
}

interface FormProduct {
  id: string;
  sku: string;
  name: string;
  base_unit_id: string;
  default_selling_unit_id: string | null;
  selling_price: number;
  base_unit?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }> | null;
  product_units?: Array<{
    unit_id: string;
    conversion_factor: number;
    selling_price: number | null;
    units?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }> | null;
  }>;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function getProductUnits(product: FormProduct | undefined) {
  if (!product) return [];
  const list: Array<{ id: string; label: string; fallbackPrice: number }> = [];
  const baseUnit = unwrap(product.base_unit);
  if (baseUnit) {
    list.push({
      id: baseUnit.id,
      label: `${baseUnit.short_code} (Base)`,
      fallbackPrice: Number(product.selling_price || 0),
    });
  }
  for (const pu of product.product_units ?? []) {
    const u = unwrap(pu.units);
    if (u && u.id !== product.base_unit_id) {
      list.push({
        id: u.id,
        label: `${u.short_code} (${pu.conversion_factor}x)`,
        fallbackPrice:
          pu.selling_price != null
            ? Number(pu.selling_price)
            : Number(product.selling_price || 0) * Number(pu.conversion_factor || 1),
      });
    }
  }
  return list;
}

export function SalesInvoicesClient({
  invoices,
  stats,
  customers,
  warehouses,
  products,
  canManage,
  canOverrideCredit,
  enforceCreditLimit,
}: {
  invoices: InvoiceRow[];
  stats: {
    totalSales: number;
    pendingOrders: number;
    deliveredOrders: number;
    unpaidInvoicesCount: number;
    unpaidAmount: number;
  };
  customers: FormCustomer[];
  warehouses: Array<{ id: string; code: string; name: string }>;
  products: FormProduct[];
  canManage: boolean;
  canOverrideCredit: boolean;
  enforceCreditLimit: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const defaultProd = products[0];
  const defaultUnitId = defaultProd?.default_selling_unit_id || defaultProd?.base_unit_id || '';
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [creditOverride, setCreditOverride] = useState(false);
  const [creditOverrideReason, setCreditOverrideReason] = useState('');
  const [lines, setLines] = useState([
    {
      product_id: defaultProd?.id ?? '',
      unit_id: defaultUnitId,
      quantity: '1',
      unit_price: String(
        getProductUnits(defaultProd).find((u) => u.id === defaultUnitId)?.fallbackPrice ??
          defaultProd?.selling_price ??
          0,
      ),
      discount_amount: '0',
    },
  ]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (!term) return true;
      const cust = unwrap(inv.customers);
      return (
        inv.invoice_number.toLowerCase().includes(term) ||
        (cust?.name ?? '').toLowerCase().includes(term)
      );
    });
  }, [invoices, search, statusFilter]);

  const totalAmount = useMemo(
    () =>
      lines.reduce(
        (s, l) =>
          s + Math.max(0, Number(l.quantity || 0) * Number(l.unit_price || 0) - Number(l.discount_amount || 0)),
        0,
      ),
    [lines],
  );

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const creditStatus = evaluateCreditLimit({
    enforceCreditLimit,
    creditLimit: Number(selectedCustomer?.credit_limit ?? 0),
    currentOutstanding: Number(selectedCustomer?.outstanding_balance ?? 0),
    newChargeAmount: totalAmount,
  });

  async function refreshLinePrice(idx: number, custId: string, prodId: string, unitId: string) {
    if (!custId || !prodId || !unitId) return;
    try {
      const res = await fetch(
        `/api/sales/resolve-price?customerId=${custId}&productId=${prodId}&unitId=${unitId}`,
      );
      if (!res.ok) return;
      const json = await res.json();
      setLines((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, unit_price: String(json.unitPrice) } : item)),
      );
    } catch {
      // keep existing price
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/sales/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: customerId,
          warehouse_id: warehouseId,
          invoice_date: invoiceDate,
          credit_override: creditOverride,
          credit_override_reason: creditOverrideReason || null,
          idempotency_key: `inv-ui-${Date.now()}`,
          lines: lines.map((l) => ({
            product_id: l.product_id,
            unit_id: l.unit_id,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
            discount_amount: Number(l.discount_amount || 0),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create invoice');
      showToast(`Posted invoice ${json.invoice_number}`, 'success');
      setShowCreateModal(false);
      router.push(`/sales/invoices/${json.invoice_id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create invoice', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">Sales Invoices</h1>
          <p className="mt-1 text-sm text-[#737373]">
            Track posted invoices, due dates, collections status, and delivery fulfillment.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
          >
            <Plus className="h-4 w-4" />
            Direct Invoice
          </button>
        )}
      </div>

      <SalesSubnav active="invoices" stats={stats} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A0A0]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer..."
            className="h-9 w-full rounded-lg border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="POSTED">Posted (Unpaid)</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date / Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#737373]">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const cust = unwrap(inv.customers);
                  const so = unwrap(inv.sales_orders);
                  const balance = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                  return (
                    <tr key={inv.id} className="hover:bg-[#F7F7F5]/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/sales/invoices/${inv.id}`}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#111111] hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#737373]" />
                          {inv.invoice_number}
                        </Link>
                        {so && <div className="text-[11px] text-[#737373]">Ref: {so.order_number}</div>}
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
                      <td className="px-4 py-3 text-xs text-[#737373]">
                        <div>{formatDate(inv.invoice_date)}</div>
                        <div>Due: {formatDate(inv.due_date)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium ${
                            inv.status === 'PAID'
                              ? 'bg-emerald-50 text-emerald-700'
                              : inv.status === 'PARTIALLY_PAID'
                                ? 'bg-amber-50 text-amber-800'
                                : 'border border-[#E5E5E5] bg-[#F7F7F5] text-[#242424]'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111111]">
                        {formatBDT(inv.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatBDT(inv.paid_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                        {formatBDT(balance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Direct Invoice Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Post Direct Sales Invoice</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Customer *</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => {
                      const nextCust = e.target.value;
                      setCustomerId(nextCust);
                      lines.forEach((l, idx) => refreshLinePrice(idx, nextCust, l.product_id, l.unit_id));
                    }}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Warehouse *</label>
                  <select
                    required
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#242424]">Line Items</span>
                  <button
                    type="button"
                    onClick={() => {
                      const p = products[0];
                      const uId = p?.default_selling_unit_id || p?.base_unit_id || '';
                      setLines([
                        ...lines,
                        {
                          product_id: p?.id ?? '',
                          unit_id: uId,
                          quantity: '1',
                          unit_price: String(p?.selling_price ?? 0),
                          discount_amount: '0',
                        },
                      ]);
                    }}
                    className="text-xs font-medium text-[#111111] hover:underline"
                  >
                    + Add Line
                  </button>
                </div>
                {lines.map((line, idx) => {
                  const prod = products.find((p) => p.id === line.product_id);
                  const unitOptions = getProductUnits(prod);
                  return (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E5E5E5] p-2">
                      <select
                        value={line.product_id}
                        onChange={(e) => {
                          const nextProdId = e.target.value;
                          const nextProd = products.find((p) => p.id === nextProdId);
                          const nextUnitId =
                            nextProd?.default_selling_unit_id || nextProd?.base_unit_id || '';
                          setLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    product_id: nextProdId,
                                    unit_id: nextUnitId,
                                    unit_price: String(nextProd?.selling_price ?? 0),
                                  }
                                : item,
                            ),
                          );
                          refreshLinePrice(idx, customerId, nextProdId, nextUnitId);
                        }}
                        className="col-span-4 h-8 rounded border border-[#E5E5E5] bg-white px-2 text-xs"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={line.unit_id}
                        onChange={(e) => {
                          const nextUnit = e.target.value;
                          setLines((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, unit_id: nextUnit } : item)),
                          );
                          refreshLinePrice(idx, customerId, line.product_id, nextUnit);
                        }}
                        className="col-span-2 h-8 rounded border border-[#E5E5E5] bg-white px-2 text-xs"
                      >
                        {unitOptions.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, quantity: e.target.value } : item)),
                          )
                        }
                        className="col-span-2 h-8 rounded border border-[#E5E5E5] px-2 text-xs font-mono"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unit_price}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, unit_price: e.target.value } : item)),
                          )
                        }
                        className="col-span-3 h-8 rounded border border-[#E5E5E5] px-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={lines.length === 1}
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 flex h-8 items-center justify-center text-[#737373] hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {!creditStatus.allowed && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="h-4 w-4" />
                    Credit limit exceeded by {formatBDT(creditStatus.exceededBy)}
                  </div>
                  {canOverrideCredit && (
                    <div className="mt-2 space-y-2">
                      <label className="flex items-center gap-2 font-medium text-[#111111]">
                        <input
                          type="checkbox"
                          checked={creditOverride}
                          onChange={(e) => setCreditOverride(e.target.checked)}
                        />
                        Approve Credit Limit Override
                      </label>
                      {creditOverride && (
                        <input
                          required
                          value={creditOverrideReason}
                          onChange={(e) => setCreditOverrideReason(e.target.value)}
                          placeholder="Reason for credit limit override..."
                          className="h-8 w-full rounded border border-red-300 bg-white px-2 text-xs text-[#111111]"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E5E5E5] pt-4">
                <div className="text-sm">
                  Invoice Total: <span className="font-mono text-base font-semibold">{formatBDT(totalAmount)}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || (!creditStatus.allowed && !creditOverride)}
                    className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424] disabled:opacity-50"
                  >
                    {submitting ? 'Posting...' : 'Post Invoice'}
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
