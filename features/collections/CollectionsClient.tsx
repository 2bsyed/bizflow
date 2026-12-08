'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Collections &amp; Payments
          </h1>
          <p className="mt-1 text-[13px] text-secondary-text">
            Record customer receipts, allocate across invoices, and settle credit notes without duplicate revenue.
          </p>
        </div>
        {canRecord && (
          <button
            type="button"
            onClick={() => setShowRecordModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Record Payment</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <section aria-label="Collections summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="flex items-center justify-between rounded-md border border-outline bg-surface px-5 py-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Today&apos;s Collections</h2>
            <p className="text-[22px] font-semibold tabular-nums text-on-surface">
              {formatBDT(stats.todayCollections)}
            </p>
          </div>
          <CreditCard className="h-5 w-5 text-muted-text" />
        </article>
        <article className="flex items-center justify-between rounded-md border border-outline bg-surface px-5 py-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Cash Collected (Today)</h2>
            <p className="text-[22px] font-semibold tabular-nums text-on-surface">
              {formatBDT(stats.cashCollected)}
            </p>
          </div>
          <Banknote className="h-5 w-5 text-muted-text" />
        </article>
        <article className="flex items-center justify-between rounded-md border border-outline bg-surface px-5 py-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Bank / MFS (Today)</h2>
            <p className="text-[22px] font-semibold tabular-nums text-on-surface">
              {formatBDT(stats.bankAndMfsCollected)}
            </p>
          </div>
          <Landmark className="h-5 w-5 text-muted-text" />
        </article>
        <article className="flex items-center justify-between rounded-md border border-outline bg-surface px-5 py-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Unallocated Payments</h2>
            <p className={`text-[22px] font-semibold tabular-nums ${stats.totalUnallocated > 0 ? 'text-warning' : 'text-on-surface'}`}>
              {formatBDT(stats.totalUnallocated)}
            </p>
          </div>
          <Wallet className={`h-5 w-5 ${stats.totalUnallocated > 0 ? 'text-warning' : 'text-muted-text'}`} />
        </article>
      </section>

      {/* Unified Tabs + Filter Bar + Table Card */}
      <section className="overflow-hidden rounded-md border border-outline bg-surface flex flex-col">
        <div className="px-5 pt-3 border-b border-outline flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`border-b-2 pb-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
              tab === 'payments'
                ? 'border-primary text-on-surface'
                : 'border-transparent text-secondary-text hover:text-on-surface'
            }`}
          >
            Customer Payments ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('credits')}
            className={`border-b-2 pb-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
              tab === 'credits'
                ? 'border-primary text-on-surface'
                : 'border-transparent text-secondary-text hover:text-on-surface'
            }`}
          >
            Open Credit Notes ({openCreditNotes.length})
          </button>
        </div>

        {tab === 'payments' ? (
          <>
            <div className="p-4 border-b border-outline bg-surface flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search payment #, customer, or TrxID..."
                  className="h-9 w-full rounded border border-outline bg-surface pl-9 pr-3 text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
                />
              </div>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="h-9 rounded border border-outline bg-surface px-3 text-[13px] text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="ALL">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="MFS">MFS</option>
                <option value="CHEQUE">Cheque</option>
              </select>
              <label className="inline-flex h-9 items-center gap-2 rounded border border-outline bg-surface px-3 text-[12px] font-medium text-dark-charcoal whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={unallocatedOnly}
                  onChange={(e) => setUnallocatedOnly(e.target.checked)}
                />
                <span>Unallocated Only</span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left border-collapse">
                <thead className="border-b border-outline bg-surface-subtle">
                  <tr>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Payment #</th>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date &amp; Method</th>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Allocated Invoices</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Amount</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Unallocated</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <CreditCard className="h-5 w-5 text-muted-text" />
                          <p className="text-[13px] font-medium text-on-surface">No customer payments found</p>
                          <p className="text-[12px] text-secondary-text">
                            Record incoming cash, MFS, or bank collections to reconcile customer dues.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => {
                      const cust = unwrap(p.customers);
                      return (
                        <tr key={p.id} className="hover:bg-surface-subtle/60">
                          <td className="px-4 py-3 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                            {p.payment_number}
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
                          <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">
                            <div>{formatDate(p.payment_date)}</div>
                            <div>
                              {p.payment_method}
                              {p.reference_number ? ` · ${p.reference_number}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[12px] text-dark-charcoal whitespace-nowrap">
                            {(p.payment_allocations ?? []).length === 0 ? (
                              <span className="text-muted-text">On account (unallocated)</span>
                            ) : (
                              (p.payment_allocations ?? []).map((a) => {
                                const inv = unwrap(a.sales_invoices);
                                return (
                                  <div key={a.id} className="tabular-nums">
                                    <span className="font-mono text-[11px]">{inv?.invoice_number ?? 'Invoice'}</span>:{' '}
                                    {formatBDT(a.amount)}
                                  </div>
                                );
                              })
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums text-on-surface whitespace-nowrap">
                            {formatBDT(p.amount)}
                          </td>
                          <td className="px-4 py-3 text-right text-[13px] tabular-nums text-warning whitespace-nowrap">
                            {formatBDT(p.unallocated_amount)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {canRecord && Number(p.unallocated_amount) > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAllocatingPayment(p);
                                  setLateAllocMap({});
                                }}
                                className="h-7 rounded border border-outline bg-surface px-2.5 text-[12px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap"
                              >
                                Allocate
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[12px] text-success">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Matched</span>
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
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left border-collapse">
              <thead className="border-b border-outline bg-surface-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Credit Note #</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Reason</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Remaining Credit</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {openCreditNotes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-[13px] text-secondary-text">
                      No open credit notes remaining.
                    </td>
                  </tr>
                ) : (
                  openCreditNotes.map((cn) => {
                    const cust = unwrap(cn.customers);
                    const custInvs = openInvoices.filter((i) => i.customer_id === cn.customer_id);
                    return (
                      <tr key={cn.id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-3 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
                          {cn.credit_note_number}
                        </td>
                        <td className="px-4 py-3 text-[13px] font-medium text-on-surface">{cust?.name ?? 'Customer'}</td>
                        <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">{formatDate(cn.issue_date)}</td>
                        <td className="px-4 py-3 text-[12px] text-secondary-text">{cn.reason || '—'}</td>
                        <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums text-on-surface whitespace-nowrap">
                          {formatBDT(cn.remaining_amount)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canRecord && custInvs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setApplyingCreditNote(cn);
                                if (custInvs[0]) setCnInvoiceId(custInvs[0].id);
                              }}
                              className="h-7 rounded border border-outline bg-surface px-2.5 text-[12px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap"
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
      </section>

      {/* Record Payment Modal */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Record Customer Payment</h2>
              <button
                type="button"
                onClick={() => setShowRecordModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Customer *</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setAllocMap({});
                  }}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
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
                  <label className="block text-[12px] font-medium text-dark-charcoal">Amount (BDT) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="20000"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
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
                  <label className="block text-[12px] font-medium text-dark-charcoal">Reference / TrxID</label>
                  <input
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Collected By</label>
                  <input
                    value={collectorName}
                    onChange={(e) => setCollectorName(e.target.value)}
                    placeholder="Sales Rep name"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {customerOpenInvoices.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-dark-charcoal">
                    Allocate to Open Invoices (leave 0 to hold unallocated)
                  </div>
                  {customerOpenInvoices.map((inv) => {
                    const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between rounded border border-outline px-3 py-2 text-[12px]"
                      >
                        <div>
                          <div className="font-mono font-semibold text-on-surface">{inv.invoice_number}</div>
                          <div className="text-secondary-text tabular-nums">Remaining: {formatBDT(rem)}</div>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max={rem}
                          step="0.01"
                          value={allocMap[inv.id] ?? ''}
                          onChange={(e) => setAllocMap({ ...allocMap, [inv.id]: e.target.value })}
                          placeholder="0.00"
                          className="h-8 w-28 rounded border border-outline bg-surface px-2 text-right tabular-nums focus:border-primary focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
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
                  <span>{submitting ? 'Recording...' : 'Record Payment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Allocate Unallocated Payment Modal */}
      {allocatingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-md rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">
                Allocate {allocatingPayment.payment_number}
              </h2>
              <button
                type="button"
                onClick={() => setAllocatingPayment(null)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAllocateExisting} className="mt-4 space-y-3">
              <div className="rounded border border-outline bg-surface-subtle px-3 py-2 text-[12px] tabular-nums">
                Available Unallocated Credit:{' '}
                <strong>{formatBDT(allocatingPayment.unallocated_amount)}</strong>
              </div>
              {openInvoices
                .filter((i) => i.customer_id === allocatingPayment.customer_id)
                .map((inv) => {
                  const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded border border-outline px-3 py-2 text-[12px]"
                    >
                      <div>
                        <div className="font-mono font-semibold text-on-surface">{inv.invoice_number}</div>
                        <div className="text-secondary-text tabular-nums">Due: {formatBDT(rem)}</div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={rem}
                        step="0.01"
                        value={lateAllocMap[inv.id] ?? ''}
                        onChange={(e) => setLateAllocMap({ ...lateAllocMap, [inv.id]: e.target.value })}
                        placeholder="0.00"
                        className="h-8 w-28 rounded border border-outline bg-surface px-2 text-right tabular-nums focus:border-primary focus:outline-none"
                      />
                    </div>
                  );
                })}
              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setAllocatingPayment(null)}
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
                  <span>{submitting ? 'Allocating...' : 'Apply Allocations'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Credit Note Modal */}
      {applyingCreditNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-md rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">
                Apply {applyingCreditNote.credit_note_number}
              </h2>
              <button
                type="button"
                onClick={() => setApplyingCreditNote(null)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleApplyCreditNote} className="mt-4 space-y-4">
              <div className="rounded border border-outline bg-surface-subtle px-3 py-2 text-[12px] tabular-nums">
                Credit Remaining: <strong>{formatBDT(applyingCreditNote.remaining_amount)}</strong>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Select Open Invoice</label>
                <select
                  value={cnInvoiceId}
                  onChange={(e) => setCnInvoiceId(e.target.value)}
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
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
              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setApplyingCreditNote(null)}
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
                  <span>{submitting ? 'Applying...' : 'Apply Credit'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
