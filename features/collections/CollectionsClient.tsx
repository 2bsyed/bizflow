'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';

interface PaymentRow {
  id: string;
  payment_number: string;
  customer_id: string;
  payment_method: string;
  amount: number;
  allocated_amount: number;
  unallocated_amount: number;
  payment_date: string;
  reference_number: string | null;
  collector_name: string | null;
  status: string;
  customers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  payment_allocations?: Array<{
    id: string;
    amount: number;
    sales_invoice_id: string;
    sales_invoices?: { id: string; invoice_number: string } | Array<{ id: string; invoice_number: string }> | null;
  }>;
}

interface CreditNoteRow {
  id: string;
  credit_note_number: string;
  customer_id: string;
  amount: number;
  remaining_amount: number;
  issue_date: string;
  reason: string | null;
  status: string;
  customers?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
}

interface OpenInvoiceOption {
  id: string;
  invoice_number: string;
  customer_id: string;
  total_amount: number;
  paid_amount: number;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function CollectionsClient({
  payments,
  openCreditNotes,
  stats,
  customers,
  openInvoices,
  canRecord,
}: {
  payments: PaymentRow[];
  openCreditNotes: CreditNoteRow[];
  stats: {
    todayCollections: number;
    cashCollected: number;
    bankAndMfsCollected: number;
    totalUnallocated: number;
    totalCollectedAllTime: number;
  };
  customers: Array<{ id: string; code: string; name: string; outstanding_balance: number }>;
  openInvoices: OpenInvoiceOption[];
  canRecord: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'payments' | 'credits'>('payments');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [allocatingPayment, setAllocatingPayment] = useState<PaymentRow | null>(null);
  const [applyingCreditNote, setApplyingCreditNote] = useState<CreditNoteRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'MFS' | 'CHEQUE'>('CASH');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [collectorName, setCollectorName] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  const [lateAllocMap, setLateAllocMap] = useState<Record<string, string>>({});
  const [cnInvoiceId, setCnInvoiceId] = useState('');

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'ALL' && p.payment_method !== methodFilter) return false;
      if (unallocatedOnly && Number(p.unallocated_amount) <= 0) return false;
      if (!term) return true;
      const cust = unwrap(p.customers);
      return (
        p.payment_number.toLowerCase().includes(term) ||
        (cust?.name ?? '').toLowerCase().includes(term) ||
        (p.reference_number ?? '').toLowerCase().includes(term)
      );
    });
  }, [payments, search, methodFilter, unallocatedOnly]);

  const customerOpenInvoices = useMemo(
    () => openInvoices.filter((i) => i.customer_id === customerId),
    [openInvoices, customerId],
  );

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      showToast('Enter a valid positive payment amount', 'error');
      return;
    }

    const allocations = customerOpenInvoices
      .map((inv) => ({
        sales_invoice_id: inv.id,
        amount: Number(allocMap[inv.id] || 0),
      }))
      .filter((a) => a.amount > 0);

    setSubmitting(true);
    try {
      const res = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: customerId,
          amount: numAmt,
          payment_method: paymentMethod,
          reference_number: referenceNumber || null,
          collector_name: collectorName || null,
          allocations,
          idempotency_key: `col-ui-${customerId}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to record payment');
      showToast(`Recorded ${json.payment_number}`, 'success');
      setShowRecordModal(false);
      setAmount('');
      setReferenceNumber('');
      setAllocMap({});
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAllocateExisting(e: React.FormEvent) {
    e.preventDefault();
    if (!allocatingPayment) return;
    const invoicesForCust = openInvoices.filter((i) => i.customer_id === allocatingPayment.customer_id);
    const allocations = invoicesForCust
      .map((i) => ({ sales_invoice_id: i.id, amount: Number(lateAllocMap[i.id] || 0) }))
      .filter((a) => a.amount > 0);

    if (allocations.length === 0) {
      showToast('Enter at least one allocation amount', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/collections/allocate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_id: allocatingPayment.id,
          allocations,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Allocation failed');
      showToast('Payment allocated successfully', 'success');
      setAllocatingPayment(null);
      setLateAllocMap({});
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Allocation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApplyCreditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!applyingCreditNote || !cnInvoiceId) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/collections/credit-notes/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credit_note_id: applyingCreditNote.id,
          sales_invoice_id: cnInvoiceId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to apply credit note');
      showToast(`Applied ${formatBDT(json.applied_amount)} credit`, 'success');
      setApplyingCreditNote(null);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply credit note', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">
            Collections &amp; Payments
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Record customer receipts, allocate across invoices, and settle credit notes without duplicate revenue.
          </p>
        </div>
        {canRecord && (
          <button
            type="button"
            onClick={() => setShowRecordModal(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Today&apos;s Collections</span>
            <CreditCard className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(stats.todayCollections)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Cash Collected (Today)</span>
            <Banknote className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(stats.cashCollected)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Bank / MFS (Today)</span>
            <Landmark className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(stats.bankAndMfsCollected)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Unallocated Payments</span>
            <Wallet className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {formatBDT(stats.totalUnallocated)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-[#E5E5E5]">
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
            tab === 'payments'
              ? 'border-[#111111] text-[#111111]'
              : 'border-transparent text-[#737373] hover:text-[#111111]'
          }`}
        >
          Customer Payments ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('credits')}
          className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
            tab === 'credits'
              ? 'border-[#111111] text-[#111111]'
              : 'border-transparent text-[#737373] hover:text-[#111111]'
          }`}
        >
          Open Credit Notes ({openCreditNotes.length})
        </button>
      </div>

      {tab === 'payments' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A0A0]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search payment #, customer, or TrxID..."
                className="h-9 w-full rounded-lg border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
            >
              <option value="ALL">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="MFS">MFS</option>
              <option value="CHEQUE">Cheque</option>
            </select>
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3 text-xs font-medium text-[#242424]">
              <input
                type="checkbox"
                checked={unallocatedOnly}
                onChange={(e) => setUnallocatedOnly(e.target.checked)}
              />
              Unallocated Only
            </label>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
                  <tr>
                    <th className="px-4 py-3">Payment #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Date &amp; Method</th>
                    <th className="px-4 py-3">Allocated Invoices</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Unallocated</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#737373]">
                        No customer payments found.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => {
                      const cust = unwrap(p.customers);
                      return (
                        <tr key={p.id} className="hover:bg-[#F7F7F5]/60">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#111111]">
                            {p.payment_number}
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
                            <div>{formatDate(p.payment_date)}</div>
                            <div>
                              {p.payment_method}
                              {p.reference_number ? ` • ${p.reference_number}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#242424]">
                            {(p.payment_allocations ?? []).length === 0 ? (
                              <span className="text-[#A0A0A0]">On account (unallocated)</span>
                            ) : (
                              (p.payment_allocations ?? []).map((a) => {
                                const inv = unwrap(a.sales_invoices);
                                return (
                                  <div key={a.id} className="font-mono">
                                    {inv?.invoice_number ?? 'Invoice'}: {formatBDT(a.amount)}
                                  </div>
                                );
                              })
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#111111]">
                            {formatBDT(p.amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                            {formatBDT(p.unallocated_amount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canRecord && Number(p.unallocated_amount) > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAllocatingPayment(p);
                                  setLateAllocMap({});
                                }}
                                className="rounded-md border border-[#E5E5E5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:bg-[#F7F7F5]"
                              >
                                Allocate
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Matched
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Credit Note #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Remaining Credit</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {openCreditNotes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#737373]">
                    No open credit notes remaining.
                  </td>
                </tr>
              ) : (
                openCreditNotes.map((cn) => {
                  const cust = unwrap(cn.customers);
                  const custInvs = openInvoices.filter((i) => i.customer_id === cn.customer_id);
                  return (
                    <tr key={cn.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#111111]">
                        {cn.credit_note_number}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#111111]">{cust?.name ?? 'Customer'}</td>
                      <td className="px-4 py-3 text-xs text-[#737373]">{formatDate(cn.issue_date)}</td>
                      <td className="px-4 py-3 text-xs text-[#737373]">{cn.reason || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                        {formatBDT(cn.remaining_amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canRecord && custInvs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setApplyingCreditNote(cn);
                              if (custInvs[0]) setCnInvoiceId(custInvs[0].id);
                            }}
                            className="rounded-md border border-[#E5E5E5] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:bg-[#F7F7F5]"
                          >
                            Apply to Invoice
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
      )}

      {/* Record Payment Modal */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Record Customer Payment</h2>
              <button
                type="button"
                onClick={() => setShowRecordModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#242424]">Customer *</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setAllocMap({});
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (AR: {formatBDT(c.outstanding_balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Amount (BDT) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="20000"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="MFS">MFS (bKash / Nagad)</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Reference / TrxID</label>
                  <input
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Collected By</label>
                  <input
                    value={collectorName}
                    onChange={(e) => setCollectorName(e.target.value)}
                    placeholder="Sales Rep name"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
              </div>

              {customerOpenInvoices.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#242424]">
                    Allocate to Open Invoices (leave 0 to hold unallocated)
                  </div>
                  {customerOpenInvoices.map((inv) => {
                    const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between rounded-lg border border-[#E5E5E5] px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-[#111111]">{inv.invoice_number}</div>
                          <div className="text-[#737373]">Remaining: {formatBDT(rem)}</div>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max={rem}
                          step="0.01"
                          value={allocMap[inv.id] ?? ''}
                          onChange={(e) => setAllocMap({ ...allocMap, [inv.id]: e.target.value })}
                          placeholder="0.00"
                          className="h-8 w-28 rounded border border-[#E5E5E5] px-2 text-right font-mono"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Allocate Unallocated Payment Modal */}
      {allocatingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">
                Allocate {allocatingPayment.payment_number}
              </h2>
              <button
                type="button"
                onClick={() => setAllocatingPayment(null)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAllocateExisting} className="mt-4 space-y-3">
              <div className="rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] px-3 py-2 text-xs">
                Available Unallocated Credit:{' '}
                <strong className="font-mono">{formatBDT(allocatingPayment.unallocated_amount)}</strong>
              </div>
              {openInvoices
                .filter((i) => i.customer_id === allocatingPayment.customer_id)
                .map((inv) => {
                  const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-lg border border-[#E5E5E5] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold text-[#111111]">{inv.invoice_number}</div>
                        <div className="text-[#737373]">Due: {formatBDT(rem)}</div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={rem}
                        step="0.01"
                        value={lateAllocMap[inv.id] ?? ''}
                        onChange={(e) => setLateAllocMap({ ...lateAllocMap, [inv.id]: e.target.value })}
                        placeholder="0.00"
                        className="h-8 w-28 rounded border border-[#E5E5E5] px-2 text-right font-mono"
                      />
                    </div>
                  );
                })}
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setAllocatingPayment(null)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Allocating...' : 'Apply Allocations'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Credit Note Modal */}
      {applyingCreditNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">
                Apply {applyingCreditNote.credit_note_number}
              </h2>
              <button
                type="button"
                onClick={() => setApplyingCreditNote(null)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleApplyCreditNote} className="mt-4 space-y-4">
              <div className="rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] px-3 py-2 text-xs">
                Credit Remaining: <strong className="font-mono">{formatBDT(applyingCreditNote.remaining_amount)}</strong>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424]">Select Open Invoice</label>
                <select
                  value={cnInvoiceId}
                  onChange={(e) => setCnInvoiceId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
                >
                  {openInvoices
                    .filter((i) => i.customer_id === applyingCreditNote.customer_id)
                    .map((inv) => {
                      const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoice_number} (Due: {formatBDT(rem)})
                        </option>
                      );
                    })}
                </select>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setApplyingCreditNote(null)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Applying...' : 'Apply Credit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
