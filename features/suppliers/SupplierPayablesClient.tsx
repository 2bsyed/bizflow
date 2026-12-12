'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Wallet, X } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';

interface OpenBill {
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
}

interface SupplierPaymentRow {
  id: string;
  payment_number: string;
  supplier_id: string;
  payment_method: string;
  amount: number;
  allocated_amount: number;
  payment_date: string;
  reference_number: string | null;
  suppliers?: { id: string; code: string; name: string } | Array<{ id: string; code: string; name: string }> | null;
  supplier_payment_allocations?: Array<{
    id: string;
    amount: number;
    purchase_invoice_id: string;
    purchase_invoices?: { id: string; invoice_number: string } | Array<{ id: string; invoice_number: string }> | null;
  }>;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function SupplierPayablesClient({
  suppliers,
  openBills,
  payments,
  stats,
  ageing,
  canPay,
}: {
  suppliers: Array<{ id: string; code: string; name: string; outstanding_balance: number }>;
  openBills: OpenBill[];
  payments: SupplierPaymentRow[];
  stats: {
    totalPayables: number;
    overdueAmount: number;
    openBillCount: number;
    totalPaidRecent: number;
  };
  ageing: {
    current: number;
    days1to30: number;
    days31to60: number;
    days61to90: number;
    days90Plus: number;
    totalOutstanding: number;
  };
  canPay: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [showPayModal, setShowPayModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'MFS' | 'CHEQUE'>('BANK_TRANSFER');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const supplierOpenBills = useMemo(
    () => openBills.filter((b) => b.supplier_id === supplierId),
    [openBills, supplierId],
  );

  const handleAutoAllocate = () => {
    let remaining = Number(amount || 0);
    const next: Record<string, string> = {};
    for (const bill of supplierOpenBills) {
      if (remaining <= 0) break;
      const due = Math.max(Number(bill.total_amount) - Number(bill.paid_amount), 0);
      const apply = Math.min(remaining, due);
      if (apply > 0) {
        next[bill.id] = apply.toFixed(2);
        remaining = Math.round((remaining - apply) * 100) / 100;
      }
    }
    setAllocations(next);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const allocPayload = Object.entries(allocations)
        .map(([purchaseInvoiceId, val]) => ({
          purchaseInvoiceId,
          amount: Number(val || 0),
        }))
        .filter((item) => item.amount > 0);

      const res = await fetch('/api/suppliers/payables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          amount: Number(amount),
          paymentMethod,
          paymentDate,
          referenceNumber,
          notes,
          allocations: allocPayload,
          idempotencyKey: `spay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to record supplier payment');
      }
      showToast(
        `Recorded supplier payment ${payload.result.payment_number}`,
        'success',
      );
      setShowPayModal(false);
      setAmount('');
      setReferenceNumber('');
      setNotes('');
      setAllocations({});
      router.refresh();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Unable to record supplier payment',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Supplier Payables &amp; Settlements
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Track unpaid manufacturer bills, ageing exposure, and multi-invoice supplier settlements.
          </p>
        </div>
        {canPay && (
          <button
            type="button"
            disabled={suppliers.length === 0}
            onClick={() => setShowPayModal(true)}
            className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Record supplier payment</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Total Outstanding Payables</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(stats.totalPayables)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">{stats.openBillCount} open bills</p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Overdue Payables</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-warning mt-1">
            {formatBDT(stats.overdueAmount)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">
            90+ days: {formatBDT(ageing.days90Plus)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Current (Not Yet Due)</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(ageing.current)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">Within supplier credit window</p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Recent Settlements (50)</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-success mt-1">
            {formatBDT(stats.totalPaidRecent)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">Idempotent payment ledger</p>
        </div>
      </div>

      {/* Open Bills */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-on-surface">Open Supplier Bills</h2>
          <Link href="/purchases/invoices" className="text-[12px] font-medium text-secondary-text hover:text-on-surface">
            View all purchase invoices →
          </Link>
        </div>

        {openBills.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-secondary-text">
            Zero unpaid purchase bills right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Bill #</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Bill Date</th>
                  <th className="py-2.5 px-4 font-medium">Due Date</th>
                  <th className="py-2.5 px-4 font-medium text-right">Bill Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Remaining Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {openBills.map((bill) => {
                  const sup = unwrap(bill.suppliers);
                  const due = Math.max(Number(bill.total_amount) - Number(bill.paid_amount), 0);
                  return (
                    <tr key={bill.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium text-on-surface">
                        {bill.invoice_number}
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={`/suppliers/${bill.supplier_id}`}
                          className="font-medium text-on-surface hover:underline"
                        >
                          {sup?.name ?? 'Supplier'}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(bill.invoice_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {bill.due_date ? formatDate(bill.due_date) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-secondary-text">
                        {formatBDT(Number(bill.total_amount))}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-on-surface">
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

      {/* Supplier Payments History */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline">
          <h2 className="text-[14px] font-semibold text-on-surface">
            Supplier Payment History
          </h2>
        </div>

        {payments.length === 0 ? (
          <div className="p-8 text-center">
            <Wallet className="w-5 h-5 text-secondary-text mx-auto mb-2" />
            <p className="text-[13px] text-secondary-text">No supplier payments recorded yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Payment #</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Method / Ref</th>
                  <th className="py-2.5 px-4 font-medium">Allocated Bills</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {payments.map((pay) => {
                  const sup = unwrap(pay.suppliers);
                  return (
                    <tr key={pay.id} className="hover:bg-surface-subtle/60">
                      <td className="py-3 px-4 font-mono text-[12px] font-medium">
                        {pay.payment_number}
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={`/suppliers/${pay.supplier_id}`}
                          className="font-medium text-on-surface hover:underline"
                        >
                          {sup?.name ?? 'Supplier'}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(pay.payment_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                        {pay.payment_method}
                        {pay.reference_number ? ` · ${pay.reference_number}` : ''}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-secondary-text">
                        {(pay.supplier_payment_allocations ?? []).length === 0
                          ? 'On-account'
                          : (pay.supplier_payment_allocations ?? [])
                              .map((a) => unwrap(a.purchase_invoices)?.invoice_number)
                              .filter(Boolean)
                              .join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-success">
                        {formatBDT(Number(pay.amount))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal */}
      {showPayModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="spay-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between shrink-0">
              <h2 id="spay-title" className="text-[15px] font-semibold text-on-surface">
                Record Supplier Payment
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowPayModal(false)}
                className="p-1 text-secondary-text hover:text-on-surface rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-5 overflow-y-auto flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="spay-supplier" className="text-[12px] font-medium text-on-surface">
                  Supplier *
                </label>
                <select
                  id="spay-supplier"
                  required
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    setAllocations({});
                  }}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Payable: {formatBDT(Number(s.outstanding_balance ?? 0))})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="spay-amt" className="text-[12px] font-medium text-on-surface">
                    Amount (৳) *
                  </label>
                  <input
                    id="spay-amt"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="25000"
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="spay-method" className="text-[12px] font-medium text-on-surface">
                    Method *
                  </label>
                  <select
                    id="spay-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="MFS">MFS (bKash / Nagad)</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="spay-date" className="text-[12px] font-medium text-on-surface">
                    Date
                  </label>
                  <input
                    id="spay-date"
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="spay-ref" className="text-[12px] font-medium text-on-surface">
                    Transaction / Cheque Ref
                  </label>
                  <input
                    id="spay-ref"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="BEFTN-90211"
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="spay-notes" className="text-[12px] font-medium text-on-surface">
                    Notes
                  </label>
                  <input
                    id="spay-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Monthly settlement"
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {supplierOpenBills.length > 0 && (
                <div className="rounded border border-outline overflow-hidden">
                  <div className="px-3.5 py-2 bg-surface-subtle border-b border-outline flex items-center justify-between">
                    <span className="text-[12px] font-medium text-on-surface">
                      Allocate to Open Bills (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoAllocate}
                      className="text-[11px] font-medium text-on-surface hover:underline"
                    >
                      Auto-fill FIFO
                    </button>
                  </div>
                  <div className="divide-y divide-outline max-h-44 overflow-y-auto">
                    {supplierOpenBills.map((bill) => {
                      const due = Math.max(Number(bill.total_amount) - Number(bill.paid_amount), 0);
                      return (
                        <div
                          key={bill.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-3 text-[12px]"
                        >
                          <div>
                            <p className="font-mono font-medium text-on-surface">
                              {bill.invoice_number}
                            </p>
                            <p className="text-secondary-text">
                              Due: <span className="font-mono">{formatBDT(due)}</span>
                            </p>
                          </div>
                          <input
                            type="number"
                            min="0"
                            max={due}
                            step="0.01"
                            value={allocations[bill.id] ?? ''}
                            onChange={(e) =>
                              setAllocations((prev) => ({ ...prev, [bill.id]: e.target.value }))
                            }
                            placeholder="0.00"
                            className="w-28 h-8 px-2 rounded border border-outline bg-surface text-right font-mono text-[12px]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-outline flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="h-9 px-4 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
