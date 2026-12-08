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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/customers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Customer Directory
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">
            Credit Control &amp; Receivables Ageing
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Monitor overdue trade credit across ageing buckets and credit utilization limits.
          </p>
        </div>
        <Link
          href="/collections"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
        >
          <CreditCard className="h-4 w-4" />
          Record Collection
        </Link>
      </div>

      {/* Ageing Bucket Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Total Open AR</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-[#111111]">
            {formatBDT(summary.totalOutstanding)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Current</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-emerald-700">
            {formatBDT(summary.current)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">1–30 Days</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-[#111111]">
            {formatBDT(summary.days1to30)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">31–60 Days</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-amber-700">
            {formatBDT(summary.days31to60)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">61–90 Days</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-amber-800">
            {formatBDT(summary.days61to90)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">90+ Days</div>
          <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-red-700">
            {formatBDT(summary.days90Plus)}
          </p>
        </div>
      </div>

      {/* High Credit Utilization Alerts */}
      {highRiskCustomers.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <ShieldAlert className="h-4 w-4" />
            Credit Limit Warnings ({highRiskCustomers.length})
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {highRiskCustomers.map((c) => {
              const pct = Math.round((Number(c.outstanding_balance) / Number(c.credit_limit)) * 100);
              return (
                <Link
                  key={c.id}
                  href={`/customers/${c.id}`}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs hover:border-amber-400"
                >
                  <div>
                    <div className="font-medium text-[#111111]">{c.name}</div>
                    <div className="text-[#737373]">
                      {formatBDT(c.outstanding_balance)} / {formatBDT(c.credit_limit)}
                    </div>
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                      pct >= 100 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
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
      <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
        <div className="border-b border-[#E5E5E5] px-5 py-4">
          <h2 className="text-base font-semibold text-[#111111]">Receivables Ageing by Customer</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Open Invoices</th>
                <th className="px-4 py-3 text-right">Current</th>
                <th className="px-4 py-3 text-right">1–30d</th>
                <th className="px-4 py-3 text-right">31–60d</th>
                <th className="px-4 py-3 text-right">61–90d</th>
                <th className="px-4 py-3 text-right">90+d</th>
                <th className="px-4 py-3 text-right">Total Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {byCustomer.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#737373]">
                    <AlertCircle className="mx-auto mb-2 h-5 w-5 text-[#A0A0A0]" />
                    No open overdue invoices across customers.
                  </td>
                </tr>
              ) : (
                byCustomer.map((row) => (
                  <tr key={row.customerId} className="hover:bg-[#F7F7F5]/60">
                    <td className="px-4 py-3">
                      <Link
                        href={`/customers/${row.customerId}`}
                        className="font-medium text-[#111111] hover:underline"
                      >
                        {row.customerName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#737373]">
                      {row.openInvoiceCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242424]">
                      {formatBDT(row.current)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242424]">
                      {formatBDT(row.days1to30)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                      {formatBDT(row.days31to60)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-800">
                      {formatBDT(row.days61to90)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700">
                      {formatBDT(row.days90Plus)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                      {formatBDT(row.totalOutstanding)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
