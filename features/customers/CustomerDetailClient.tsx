'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import type { AgeingBuckets, CustomerLedgerEntry } from '@/lib/utils/receivables';
import { useToast } from '@/components/shared/ToastProvider';

interface CustomerDetailProps {
  customer: {
    id: string;
    code: string;
    name: string;
    owner_name: string | null;
    phone: string | null;
    address: string | null;
    territory: string | null;
    credit_limit: number;
    payment_terms_days: number;
    opening_balance: number;
    outstanding_balance: number;
    price_lists?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  };
  invoices: Array<{
    id: string;
    invoice_number: string;
    invoice_date: string;
    due_date: string | null;
    total_amount: number;
    paid_amount: number;
    status: string;
  }>;
  payments: Array<{
    id: string;
    payment_number: string;
    payment_date: string;
    payment_method: string;
    amount: number;
    allocated_amount: number;
    unallocated_amount: number;
    reference_number: string | null;
    status: string;
  }>;
  creditNotes: Array<{
    id: string;
    credit_note_number: string;
    issue_date: string;
    amount: number;
    remaining_amount: number;
    reason: string | null;
    status: string;
  }>;
  ledger: CustomerLedgerEntry[];
  ageing: AgeingBuckets;
  totalPurchases: number;
  lastPayment: { payment_number: string; payment_date: string; amount: number } | null;
  canCollect: boolean;
}

export function CustomerDetailClient({
  customer,
  invoices,
  payments,
  creditNotes,
  ledger,
  ageing,
  totalPurchases,
  lastPayment,
  canCollect,
}: CustomerDetailProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'ledger' | 'invoices' | 'payments' | 'credits'>('ledger');
  const [showPayModal, setShowPayModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const openInvoices = invoices.filter(
    (inv) => inv.status !== 'VOID' && inv.status !== 'DRAFT' && Number(inv.total_amount) > Number(inv.paid_amount),
  );

  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'MFS' | 'CHEQUE'>('CASH');
  const [payRef, setPayRef] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(openInvoices[0]?.id ?? '');

  const creditLimit = Number(customer.credit_limit || 0);
  const outstanding = Number(customer.outstanding_balance || 0);
  const utilization = creditLimit > 0 ? Math.min(100, Math.round((outstanding / creditLimit) * 100)) : 0;
  const overLimit = creditLimit > 0 && outstanding > creditLimit;

  const priceListObj = Array.isArray(customer.price_lists)
    ? customer.price_lists[0]
    : customer.price_lists;

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const numericAmt = Number(payAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      showToast('Enter a valid positive payment amount', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const allocations: Array<{ sales_invoice_id: string; amount: number }> = [];
      if (selectedInvoiceId) {
        const inv = openInvoices.find((i) => i.id === selectedInvoiceId);
        if (inv) {
          const remainingDue = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
          const allocAmt = Math.min(numericAmt, remainingDue);
          if (allocAmt > 0) {
            allocations.push({ sales_invoice_id: inv.id, amount: allocAmt });
          }
        }
      }

      const res = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: customer.id,
          amount: numericAmt,
          payment_method: payMethod,
          reference_number: payRef || null,
          allocations,
          idempotency_key: `cust-pay-${customer.id}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to record payment');
      showToast(`Recorded payment ${json.payment_number}`, 'success');
      setShowPayModal(false);
      setPayAmount('');
      setPayRef('');
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <Link
            href="/customers"
            className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary-text hover:text-on-surface print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Customers</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
              {customer.name}
            </h1>
            <span className="rounded border border-outline bg-surface px-2 py-0.5 font-mono text-[12px] text-dark-charcoal">
              {customer.code}
            </span>
            {overLimit && (
              <span className="inline-flex items-center gap-1 rounded bg-error-container px-2 py-0.5 text-[11px] font-medium text-on-error-container">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Credit Limit Exceeded</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] text-secondary-text">
            {[customer.owner_name, customer.phone, customer.territory, priceListObj?.name]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0 print:hidden">
          <a
            href={`/api/customers/${customer.id}/statement?format=csv`}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3.5 text-[13px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-secondary-text" />
            <span>Export Statement</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3.5 text-[13px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4 text-secondary-text" />
            <span>Print</span>
          </button>
          {canCollect && (
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
            >
              <CreditCard className="h-4 w-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-md border border-outline bg-surface px-5 py-4">
          <h2 className="text-[12px] font-medium text-secondary-text">Total Billed Sales</h2>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
            {formatBDT(totalPurchases)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-5 py-4">
          <h2 className="text-[12px] font-medium text-secondary-text">Outstanding Balance</h2>
          <p className={`mt-1.5 text-[22px] font-semibold tabular-nums ${overLimit ? 'text-error' : 'text-on-surface'}`}>
            {formatBDT(outstanding)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-5 py-4">
          <h2 className="text-[12px] font-medium text-secondary-text">Credit Limit</h2>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
            {creditLimit > 0 ? formatBDT(creditLimit) : 'Unlimited'}
          </p>
          {creditLimit > 0 && (
            <div className="mt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className={`h-full ${overLimit ? 'bg-error' : 'bg-primary'}`}
                  style={{ width: `${Math.min(100, utilization)}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-secondary-text tabular-nums">{utilization}% utilized</div>
            </div>
          )}
        </article>
        <article className="rounded-md border border-outline bg-surface px-5 py-4">
          <h2 className="text-[12px] font-medium text-secondary-text">Last Payment</h2>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
            {lastPayment ? formatBDT(lastPayment.amount) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-secondary-text">
            {lastPayment ? `${lastPayment.payment_number} · ${formatDate(lastPayment.payment_date)}` : 'No payments yet'}
          </p>
        </article>
      </section>

      {/* Ageing Strip */}
      <div className="rounded-md border border-outline bg-surface px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-4 text-[12px]">
          <span className="font-medium text-secondary-text">Invoice Ageing Breakdown:</span>
          <div className="flex flex-wrap gap-5 tabular-nums text-dark-charcoal">
            <span>Current: {formatBDT(ageing.current)}</span>
            <span>1–30d: {formatBDT(ageing.days1to30)}</span>
            <span>31–60d: {formatBDT(ageing.days31to60)}</span>
            <span>61–90d: {formatBDT(ageing.days61to90)}</span>
            <span className={ageing.days90Plus > 0 ? 'font-semibold text-error' : ''}>
              90+d: {formatBDT(ageing.days90Plus)}
            </span>
          </div>
        </div>
      </div>

      {/* Unified Tabs + Table Card */}
      <section className="overflow-hidden rounded-md border border-outline bg-surface flex flex-col">
        <div className="px-5 pt-3 border-b border-outline flex items-center gap-6 overflow-x-auto print:hidden">
          {[
            { key: 'ledger', label: `Customer Ledger (${ledger.length})` },
            { key: 'invoices', label: `Invoices (${invoices.length})` },
            { key: 'payments', label: `Payments (${payments.length})` },
            { key: 'credits', label: `Credit Notes (${creditNotes.length})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as typeof tab)}
              className={`border-b-2 pb-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
                tab === item.key
                  ? 'border-primary text-on-surface'
                  : 'border-transparent text-secondary-text hover:text-on-surface'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {tab === 'ledger' && (
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead className="border-b border-outline bg-surface-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Reference</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Description</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Debit</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Credit</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-[13px] text-secondary-text">
                      No financial transactions recorded for this customer yet.
                    </td>
                  </tr>
                ) : (
                  ledger.map((row) => (
                    <tr key={`${row.entryType}-${row.id}`} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface whitespace-nowrap">
                        {row.entryType === 'INVOICE' ? (
                          <Link href={`/sales/invoices/${row.id}`} className="hover:underline">
                            {row.reference}
                          </Link>
                        ) : (
                          row.reference
                        )}
                      </td>
                      <td className="px-4 py-3 text-[13px] text-dark-charcoal">{row.description}</td>
                      <td className="px-4 py-3 text-right text-[13px] tabular-nums text-on-surface whitespace-nowrap">
                        {row.debit > 0 ? formatBDT(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-[13px] tabular-nums text-success whitespace-nowrap">
                        {row.credit > 0 ? formatBDT(row.credit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums text-on-surface whitespace-nowrap">
                        {formatBDT(row.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'invoices' && (
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead className="border-b border-outline bg-surface-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Invoice #</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Due Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Total</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Paid</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-[13px] text-secondary-text">
                      No invoices issued to this customer yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                    return (
                      <tr key={inv.id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface whitespace-nowrap">
                          <Link href={`/sales/invoices/${inv.id}`} className="inline-flex items-center gap-1.5 hover:underline">
                            <FileText className="h-3.5 w-3.5 text-secondary-text" />
                            <span>{inv.invoice_number}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                        <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">{formatDate(inv.due_date)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="rounded border border-outline bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-dark-charcoal">
                            {inv.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] tabular-nums whitespace-nowrap">{formatBDT(inv.total_amount)}</td>
                        <td className="px-4 py-3 text-right text-[13px] tabular-nums text-success whitespace-nowrap">{formatBDT(inv.paid_amount)}</td>
                        <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums whitespace-nowrap">{formatBDT(rem)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'payments' && (
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead className="border-b border-outline bg-surface-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Payment #</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Method</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Reference</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Amount</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Allocated</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Unallocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-[13px] text-secondary-text">
                      No payments received from this customer yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface whitespace-nowrap">{p.payment_number}</td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">{formatDate(p.payment_date)}</td>
                      <td className="px-4 py-3 text-[12px] text-dark-charcoal whitespace-nowrap">{p.payment_method}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-secondary-text whitespace-nowrap">{p.reference_number || '—'}</td>
                      <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums whitespace-nowrap">{formatBDT(p.amount)}</td>
                      <td className="px-4 py-3 text-right text-[13px] tabular-nums text-success whitespace-nowrap">{formatBDT(p.allocated_amount)}</td>
                      <td className="px-4 py-3 text-right text-[13px] tabular-nums text-warning whitespace-nowrap">{formatBDT(p.unallocated_amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'credits' && (
            <table className="w-full min-w-[700px] text-left border-collapse">
              <thead className="border-b border-outline bg-surface-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Credit Note #</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Reason</th>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Issued</th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {creditNotes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-[13px] text-secondary-text">
                      No credit notes issued to this customer yet.
                    </td>
                  </tr>
                ) : (
                  creditNotes.map((cn) => (
                    <tr key={cn.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface whitespace-nowrap">{cn.credit_note_number}</td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text whitespace-nowrap">{formatDate(cn.issue_date)}</td>
                      <td className="px-4 py-3 text-[12px] text-secondary-text">{cn.reason || '—'}</td>
                      <td className="px-4 py-3 text-[12px] whitespace-nowrap">{cn.status}</td>
                      <td className="px-4 py-3 text-right text-[13px] tabular-nums whitespace-nowrap">{formatBDT(cn.amount)}</td>
                      <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums whitespace-nowrap">{formatBDT(cn.remaining_amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-md rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Record Customer Payment</h2>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Customer</label>
                <div className="mt-1 rounded border border-outline bg-surface-subtle px-3 py-2 text-[13px] font-medium text-on-surface tabular-nums">
                  {customer.name} (Due: {formatBDT(outstanding)})
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Amount (BDT) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="20000"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Payment Method *</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="MFS">MFS (bKash/Nagad)</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>
              {openInvoices.length > 0 && (
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Allocate to Open Invoice</label>
                  <select
                    value={selectedInvoiceId}
                    onChange={(e) => setSelectedInvoiceId(e.target.value)}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  >
                    <option value="">Leave Unallocated (On Account)</option>
                    {openInvoices.map((inv) => {
                      const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoice_number} (Due: {formatBDT(rem)})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Reference / TrxID</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Receipt # / bKash TrxID"
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 font-mono text-[13px] focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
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
    </div>
  );
}
