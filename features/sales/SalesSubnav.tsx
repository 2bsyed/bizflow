'use client';

import Link from 'next/link';
import { formatBDT } from '@/lib/utils/format';

interface SalesSubnavProps {
  active: 'orders' | 'invoices' | 'deliveries' | 'returns';
  stats?: {
    totalSales: number;
    pendingOrders: number;
    deliveredOrders: number;
    unpaidInvoicesCount: number;
    unpaidAmount: number;
  };
}

export function SalesSubnav({ active, stats }: SalesSubnavProps) {
  const tabs = [
    { key: 'orders', label: 'Orders', href: '/sales/orders' },
    { key: 'invoices', label: 'Invoices', href: '/sales/invoices' },
    { key: 'deliveries', label: 'Deliveries', href: '/sales/deliveries' },
    { key: 'returns', label: 'Sales Returns', href: '/sales/returns' },
  ] as const;

  return (
    <div className="space-y-5">
      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Total Billed Sales</div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
              {formatBDT(stats.totalSales)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Open / Pending Orders</div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
              {stats.pendingOrders}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">Delivered Orders</div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
              {stats.deliveredOrders}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-[#737373]">
              Unpaid Invoices ({stats.unpaidInvoicesCount})
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#111111]">
              {formatBDT(stats.unpaidAmount)}
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-6 border-b border-[#E5E5E5]">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
              active === tab.key
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-[#737373] hover:text-[#111111]'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
