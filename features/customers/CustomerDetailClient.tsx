'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Download,
  FileText,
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/customers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Customers
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">{customer.name}</h1>
            <span className="rounded border border-[#E5E5E5] bg-white px-2 py-0.5 font-mono text-xs text-[#242424]">
              {customer.code}
            </span>
            {overLimit && (
              <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                <ShieldAlert className="h-3.5 w-3.5" />
                Credit Limit Exceeded
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#737373]">
            {[customer.owner_name, customer.phone, customer.territory, priceListObj?.name]
              .filter(Boolean)
              .join(' • ')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={`/api/customers/${customer.id}/statement?format=csv`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
          >
            <Download className="h-4 w-4 text-[#737373]" />
            Export Statement CSV
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
          >
            <Printer className="h-4 w-4 text-[#737373]" />
            Print
          </button>
          {canCollect && (
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
            >
              <CreditCard className="h-4 w-4" />
              Record Payment
            </button>
          )}
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Total Billed Sales</div>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(totalPurchases)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Outstanding Balance</div>
          <p className={`mt-2 font-mono text-xl font-semibold tabular-nums ${overLimit ? 'text-red-700' : 'text-[#111111]'}`}>
            {formatBDT(outstanding)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Credit Limit</div>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#111111]">
            {creditLimit > 0 ? formatBDT(creditLimit) : 'Unlimited'}
          </p>
          {creditLimit > 0 && (
            <div className="mt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                <div
                  className={`h-full ${overLimit ? 'bg-red-600' : 'bg-[#111111]'}`}
                  style={{ width: `${Math.min(100, utilization)}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-[#737373]">{utilization}% utilized</div>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Last Payment</div>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#111111]">
            {lastPayment ? formatBDT(lastPayment.amount) : '—'}
          </p>
          <p className="mt-1 text-xs text-[#737373]">
            {lastPayment ? `${lastPayment.payment_number} • ${formatDate(lastPayment.payment_date)}` : 'No payments yet'}
          </p>
        </div>
      </div>

      {/* Ageing Mini-strip */}
      <div className="rounded-xl border border-[#E5E5E5] bg-white px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="font-medium text-[#737373]">Invoice Ageing Breakdown:</span>
          <div className="flex flex-wrap gap-6 font-mono tabular-nums">
            <span>Current: {formatBDT(ageing.current)}</span>
            <span>1–30d: {formatBDT(ageing.days1to30)}</span>
            <span>31–60d: {formatBDT(ageing.days31to60)}</span>
            <span>61–90d: {formatBDT(ageing.days61to90)}</span>
            <span className={ageing.days90Plus > 0 ? 'font-semibold text-red-700' : ''}>
              90+d: {formatBDT(ageing.days90Plus)}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-[#E5E5E5] print:hidden">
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
            className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === item.key
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-[#737373] hover:text-[#111111]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'ledger' && (
        <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Credit</th>
                  <th className="px-4 py-3 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#737373]">
                      No financial transactions recorded for this customer yet.
                    </td>
                  </tr>
                ) : (
                  ledger.map((row) => (
                    <tr key={`${row.entryType}-${row.id}`} className="hover:bg-[#F7F7F5]/60">
                      <td className="px-4 py-3 text-[#737373]">{formatDate(row.date)}</td>
                      <td className="px-4 py-3 font-mono text-xs font-medium text-[#111111]">
                        {row.entryType === 'INVOICE' ? (
                          <Link href={`/sales/invoices/${row.id}`} className="hover:underline">
                            {row.reference}
                          </Link>
                        ) : (
                          row.reference
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#242424]">{row.description}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111111]">
                        {row.debit > 0 ? formatBDT(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        {row.credit > 0 ? formatBDT(row.credit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                        {formatBDT(row.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {invoices.map((inv) => {
                const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                return (
                  <tr key={inv.id} className="hover:bg-[#F7F7F5]/60">
                    <td className="px-4 py-3 font-mono font-medium text-[#111111]">
                      <Link href={`/sales/invoices/${inv.id}`} className="inline-flex items-center gap-1.5 hover:underline">
                        <FileText className="h-3.5 w-3.5 text-[#737373]" />
                        {inv.invoice_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#737373]">{formatDate(inv.invoice_date)}</td>
                    <td className="px-4 py-3 text-[#737373]">{formatDate(inv.due_date)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[#E5E5E5] bg-[#F7F7F5] px-2 py-0.5 text-xs font-medium text-[#242424]">
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.total_amount)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatBDT(inv.paid_amount)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatBDT(rem)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payments' && (
        <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Payment #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Allocated</th>
                <th className="px-4 py-3 text-right">Unallocated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-medium text-[#111111]">{p.payment_number}</td>
                  <td className="px-4 py-3 text-[#737373]">{formatDate(p.payment_date)}</td>
                  <td className="px-4 py-3 text-xs">{p.payment_method}</td>
                  <td className="px-4 py-3 text-xs text-[#737373]">{p.reference_number || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">{formatBDT(p.amount)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatBDT(p.allocated_amount)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">{formatBDT(p.unallocated_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'credits' && (
        <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Credit Note #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Issued</th>
                <th className="px-4 py-3 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {creditNotes.map((cn) => (
                <tr key={cn.id}>
                  <td className="px-4 py-3 font-mono font-medium text-[#111111]">{cn.credit_note_number}</td>
                  <td className="px-4 py-3 text-[#737373]">{formatDate(cn.issue_date)}</td>
                  <td className="px-4 py-3 text-xs text-[#737373]">{cn.reason || '—'}</td>
                  <td className="px-4 py-3 text-xs">{cn.status}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(cn.amount)}</td>
                  <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">{formatBDT(cn.remaining_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Record Customer Payment</h2>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#242424]">Customer</label>
                <div className="mt-1 rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] px-3 py-2 text-sm font-medium text-[#111111]">
                  {customer.name} (Due: {formatBDT(outstanding)})
                </div>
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
                    placeholder="20000"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Payment Method *</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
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
                  <label className="block text-xs font-medium text-[#242424]">Allocate to Open Invoice</label>
                  <select
                    value={selectedInvoiceId}
                    onChange={(e) => setSelectedInvoiceId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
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
                <label className="block text-xs font-medium text-[#242424]">Reference / TrxID</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Receipt # / bKash TrxID"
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
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
