'use client';

import Link from 'next/link';
import { AlertCircle, ArrowLeft, CreditCard, ShieldAlert } from 'lucide-react';
import { formatBDT } from '@/lib/utils/format';
import type { AgeingBuckets, CustomerAgeingRow } from '@/lib/utils/receivables';

interface CreditCustomerRow {
  id: string;
  code: string;
  name: string;
  territory: string | null;
  credit_limit: number;
  outstanding_balance: number;
  payment_terms_days: number;
}

export function CreditAgeingClient({
  summary,
  byCustomer,
  customers,
}: {
  summary: AgeingBuckets;
  byCustomer: CustomerAgeingRow[];
  customers: CreditCustomerRow[];
}) {
  const highRiskCustomers = customers.filter(
    (c) => Number(c.credit_limit) > 0 && Number(c.outstanding_balance) >= Number(c.credit_limit) * 0.8,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/customers"
            className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary-text hover:text-on-surface"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Customer Directory</span>
          </Link>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Credit &amp; Receivables Ageing
          </h1>
          <p className="mt-1 text-[13px] text-secondary-text">
            Monitor overdue trade credit across ageing buckets and credit utilization limits.
          </p>
        </div>
        <Link
          href="/collections"
          className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
        >
          <CreditCard className="h-4 w-4" />
          <span>Record Collection</span>
        </Link>
      </div>

      {/* Ageing Bucket Summary */}
      <section aria-label="Ageing summary" className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">Total Open AR</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-on-surface">
            {formatBDT(summary.totalOutstanding)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">Current</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-success">
            {formatBDT(summary.current)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">1–30 Days</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-on-surface">
            {formatBDT(summary.days1to30)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">31–60 Days</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-warning">
            {formatBDT(summary.days31to60)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">61–90 Days</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-warning">
            {formatBDT(summary.days61to90)}
          </p>
        </article>
        <article className="rounded-md border border-outline bg-surface px-4 py-3.5">
          <h2 className="text-[12px] font-medium text-secondary-text">90+ Days</h2>
          <p className="mt-1.5 text-[18px] font-semibold tabular-nums text-error">
            {formatBDT(summary.days90Plus)}
          </p>
        </article>
      </section>

      {/* High Credit Utilization Alerts */}
      {highRiskCustomers.length > 0 && (
        <div className="rounded-md border border-outline bg-warning-container p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-on-warning-container">
            <ShieldAlert className="h-4 w-4" />
            <span>Credit Limit Warnings ({highRiskCustomers.length})</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {highRiskCustomers.map((c) => {
              const pct = Math.round((Number(c.outstanding_balance) / Number(c.credit_limit)) * 100);
              return (
                <Link
                  key={c.id}
                  href={`/customers/${c.id}`}
                  className="flex items-center justify-between rounded border border-outline bg-surface px-3 py-2 text-[12px] hover:border-primary"
                >
                  <div>
                    <div className="font-medium text-on-surface">{c.name}</div>
                    <div className="text-secondary-text tabular-nums">
                      {formatBDT(c.outstanding_balance)} / {formatBDT(c.credit_limit)}
                    </div>
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                      pct >= 100
                        ? 'bg-error-container text-on-error-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {pct}%
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Ageing Matrix Table */}
      <section className="overflow-hidden rounded-md border border-outline bg-surface">
        <div className="border-b border-outline px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-on-surface">Receivables Ageing by Customer</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead className="border-b border-outline bg-surface-subtle">
              <tr>
                <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Open Invoices</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Current</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">1–30d</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">31–60d</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">61–90d</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">90+d</th>
                <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Total Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {byCustomer.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="h-5 w-5 text-muted-text" />
                      <p className="text-[13px] font-medium text-on-surface">No open receivables</p>
                      <p className="text-[12px] text-secondary-text">
                        All customer invoices are currently settled.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                byCustomer.map((row) => (
                  <tr key={row.customerId} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-3 text-[13px]">
                      <Link
                        href={`/customers/${row.customerId}`}
                        className="font-medium text-on-surface hover:underline"
                      >
                        {row.customerName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-secondary-text whitespace-nowrap">
                      {row.openInvoiceCount}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-dark-charcoal whitespace-nowrap">
                      {formatBDT(row.current)}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-dark-charcoal whitespace-nowrap">
                      {formatBDT(row.days1to30)}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-warning whitespace-nowrap">
                      {formatBDT(row.days31to60)}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-warning whitespace-nowrap">
                      {formatBDT(row.days61to90)}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-error whitespace-nowrap">
                      {formatBDT(row.days90Plus)}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums text-on-surface whitespace-nowrap">
                      {formatBDT(row.totalOutstanding)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
