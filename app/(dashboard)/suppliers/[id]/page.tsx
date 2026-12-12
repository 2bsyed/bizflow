import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Mail, MapPin, Phone, User } from 'lucide-react';
import { requirePageOrgContext } from '@/lib/auth/context';
import { formatBDT, formatDate } from '@/lib/utils/format';
import { getSupplierStatementData } from '@/repositories/suppliers.repository';

export const dynamic = 'force-dynamic';

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePageOrgContext('suppliers:view');
  const { id } = await params;

  let statement;
  try {
    statement = await getSupplierStatementData(ctx.supabase, ctx.organization.id, id);
  } catch {
    notFound();
  }

  const { supplier, ledger, invoices, payments, ageing } = statement;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/suppliers"
            className="w-9 h-9 rounded border border-outline bg-surface hover:bg-surface-subtle flex items-center justify-center text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
                {supplier.name}
              </h1>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-outline bg-surface-subtle text-secondary-text">
                {supplier.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-secondary-text mt-1">
              {supplier.contact_person && (
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5" />
                  {supplier.contact_person}
                </span>
              )}
              {supplier.phone && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3.5 h-3.5" />
                  {supplier.phone}
                </span>
              )}
              {supplier.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  {supplier.email}
                </span>
              )}
              {supplier.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {supplier.address}
                </span>
              )}
            </div>
          </div>
        </div>

        <Link
          href="/suppliers/payables"
          className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center justify-center shrink-0"
        >
          Record Supplier Payment
        </Link>
      </div>

      {/* KPI & Ageing Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-lg border border-outline bg-surface p-4">
          <p className="text-[11px] text-secondary-text uppercase tracking-wider">
            Total Payable
          </p>
          <p className="text-[20px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(Number(supplier.outstanding_balance ?? 0))}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-4">
          <p className="text-[11px] text-secondary-text uppercase tracking-wider">Current</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(ageing.current)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-4">
          <p className="text-[11px] text-secondary-text uppercase tracking-wider">1–30 Days</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-warning mt-1">
            {formatBDT(ageing.days1to30)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-4">
          <p className="text-[11px] text-secondary-text uppercase tracking-wider">31–60 Days</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-warning mt-1">
            {formatBDT(ageing.days31to60)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-4">
          <p className="text-[11px] text-secondary-text uppercase tracking-wider">61+ Days</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-error mt-1">
            {formatBDT(ageing.days61to90 + ageing.days90Plus)}
          </p>
        </div>
      </div>

      {/* Running Ledger Statement */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
          <div>
            <h2 className="text-[14px] font-semibold text-on-surface">Supplier Ledger Statement</h2>
            <p className="text-[12px] text-secondary-text">
              Chronological record of bills posted, payments made, and purchase returns.
            </p>
          </div>
          <span className="font-mono text-[11px] text-secondary-text">
            {ledger.length} entries
          </span>
        </div>

        {ledger.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-secondary-text">
            No financial activity recorded yet for this supplier.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Reference</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Paid / Return</th>
                  <th className="py-2.5 px-4 font-medium text-right">Billed (Payable)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {ledger.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-subtle/60">
                    <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                      {formatDate(row.date)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-on-surface font-medium">
                      {row.reference}
                    </td>
                    <td className="py-2.5 px-4 text-on-surface">{row.description}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-success">
                      {row.debit > 0 ? formatBDT(row.debit) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-on-surface">
                      {row.credit > 0 ? formatBDT(row.credit) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-on-surface">
                      {formatBDT(row.runningBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bills & Payments Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-outline bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline">
            <h2 className="text-[14px] font-semibold text-on-surface">
              Purchase Invoices ({invoices.length})
            </h2>
          </div>
          {invoices.length === 0 ? (
            <div className="p-6 text-[13px] text-secondary-text">No purchase bills yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                    <th className="py-2 px-4 font-medium">Bill #</th>
                    <th className="py-2 px-4 font-medium">Date</th>
                    <th className="py-2 px-4 font-medium">Status</th>
                    <th className="py-2 px-4 font-medium text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {invoices.map((inv) => {
                    const due = Math.max(
                      Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0),
                      0,
                    );
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 px-4 font-mono text-[12px] font-medium">
                          {inv.invoice_number}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                          {formatDate(inv.invoice_date)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-outline bg-surface-subtle">
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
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

        <div className="rounded-lg border border-outline bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-outline">
            <h2 className="text-[14px] font-semibold text-on-surface">
              Payments History ({payments.length})
            </h2>
          </div>
          {payments.length === 0 ? (
            <div className="p-6 text-[13px] text-secondary-text">No supplier payments recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                    <th className="py-2 px-4 font-medium">Payment #</th>
                    <th className="py-2 px-4 font-medium">Date</th>
                    <th className="py-2 px-4 font-medium">Method</th>
                    <th className="py-2 px-4 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-2.5 px-4 font-mono text-[12px] font-medium">
                        {pay.payment_number}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(pay.payment_date)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                        {pay.payment_method}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-success">
                        {formatBDT(Number(pay.amount ?? 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
