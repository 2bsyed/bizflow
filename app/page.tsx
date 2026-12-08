import Link from 'next/link';
import { ArrowRight, ShieldCheck, Boxes, Wallet } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-surface-subtle text-on-surface flex flex-col justify-between">
      <header className="h-16 bg-surface border-b border-outline px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M4 6C4 4.89543 4.89543 4 6 4H20V9.5H9.5V20H4V6Z" fill="currentColor" />
              <path d="M28 26C28 27.1046 27.1046 28 26 28H12V22.5H22.5V12H28V26Z" fill="currentColor" />
              <rect x="12.5" y="12.5" width="7" height="7" rx="1.5" fill="currentColor" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-tight">BizFlow</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="px-3.5 py-2 text-[13px] font-medium text-on-surface hover:bg-surface-subtle rounded border border-outline bg-surface transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="px-3.5 py-2 text-[13px] font-medium text-on-primary bg-primary hover:bg-secondary rounded transition-colors inline-flex items-center gap-1.5"
          >
            Create workspace
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-6 py-16 w-full">
        <div className="bg-surface border border-outline rounded-lg p-8 md:p-12">
          <p className="font-mono text-[12px] text-secondary-text uppercase tracking-wider mb-3">
            B2B FMCG Distribution Operating System
          </p>
          <h1 className="text-[30px] md:text-[36px] font-semibold tracking-tight text-on-surface leading-tight max-w-2xl">
            Control your stock. Control your credit. Understand your business.
          </h1>
          <p className="text-[14px] text-secondary-text mt-4 max-w-2xl leading-relaxed">
            Built for independent FMCG distributors in Bangladesh. Unify multi-warehouse inventory,
            batch and expiry tracking, purchasing, credit-checked sales, collections, and daily cash
            reconciliation in one auditable workspace.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/overview"
              className="px-4 py-2.5 text-[13px] font-medium text-on-primary bg-primary hover:bg-secondary rounded transition-colors inline-flex items-center gap-2"
            >
              Open dashboard
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/api/health"
              className="px-4 py-2.5 text-[13px] font-medium text-on-surface bg-surface-subtle hover:bg-surface border border-outline rounded transition-colors font-mono"
            >
              System status
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12 pt-8 border-t border-outline">
            <div className="p-4 rounded-md bg-surface-subtle border border-outline">
              <Boxes className="w-4 h-4 text-on-surface mb-2" />
              <h2 className="text-[14px] font-semibold">Immutable Stock Ledger</h2>
              <p className="text-[13px] text-secondary-text mt-1">
                Multi-unit conversions, batch expiry tracking, and weighted average costing across warehouses.
              </p>
            </div>
            <div className="p-4 rounded-md bg-surface-subtle border border-outline">
              <Wallet className="w-4 h-4 text-on-surface mb-2" />
              <h2 className="text-[14px] font-semibold">Credit &amp; Cash Control</h2>
              <p className="text-[13px] text-secondary-text mt-1">
                Enforced retailer credit limits, multi-invoice collections, and daily cash reconciliation.
              </p>
            </div>
            <div className="p-4 rounded-md bg-surface-subtle border border-outline">
              <ShieldCheck className="w-4 h-4 text-on-surface mb-2" />
              <h2 className="text-[14px] font-semibold">Multi-Tenant Security</h2>
              <p className="text-[13px] text-secondary-text mt-1">
                Organization-scoped RBAC and PostgreSQL Row-Level Security protecting every ledger entry.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-outline bg-surface px-6 py-4 text-[12px] text-secondary-text flex items-center justify-between">
        <span>BizFlow Enterprise</span>
        <span className="font-mono">BDT (৳) · Asia/Dhaka</span>
      </footer>
    </main>
  );
}
