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
    <div className="flex flex-col gap-5">
      {stats && (
        <section aria-label="Sales summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-md border border-outline bg-surface px-5 py-4">
            <h2 className="text-[12px] font-medium text-secondary-text">Total Billed Sales</h2>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
              {formatBDT(stats.totalSales)}
            </p>
          </article>
          <article className="rounded-md border border-outline bg-surface px-5 py-4">
            <h2 className="text-[12px] font-medium text-secondary-text">Open / Pending Orders</h2>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
              {stats.pendingOrders}
            </p>
          </article>
          <article className="rounded-md border border-outline bg-surface px-5 py-4">
            <h2 className="text-[12px] font-medium text-secondary-text">Delivered Orders</h2>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-success">
              {stats.deliveredOrders}
            </p>
          </article>
          <article className="rounded-md border border-outline bg-surface px-5 py-4">
            <h2 className="text-[12px] font-medium text-secondary-text">
              Unpaid Invoices ({stats.unpaidInvoicesCount})
            </h2>
            <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-on-surface">
              {formatBDT(stats.unpaidAmount)}
            </p>
          </article>
        </section>
      )}

      <div className="flex gap-6 border-b border-outline overflow-x-auto">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`border-b-2 pb-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
              active === tab.key
                ? 'border-primary text-on-surface'
                : 'border-transparent text-secondary-text hover:text-on-surface'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
