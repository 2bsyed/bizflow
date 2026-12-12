import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { LandingHeader } from '@/components/landing/LandingHeader';
import { WorkflowShowcase } from '@/components/landing/WorkflowShowcase';
import { PricingSection } from '@/components/landing/PricingSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { BizFlowMark } from '@/components/shared/BizFlowMark';

const PROOF_METRICS = [
  {
    value: '100–2,000+',
    label: 'Active SKUs per Tenant',
    detail: 'Canonical base units & CTN/PKT conversions',
  },
  {
    value: '100%',
    label: 'Immutable Stock Ledger',
    detail: 'Zero direct balance edits · WAC cost flow',
  },
  {
    value: '5 Roles',
    label: 'Server & RLS Permissions',
    detail: 'Owner, Admin, Accountant, Warehouse, Sales Rep',
  },
  {
    value: 'BDT (৳)',
    label: 'NUMERIC(14,2) Accounting',
    detail: 'Asia/Dhaka timezone · No float rounding drift',
  },
];

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Receive & Batch Stock',
    description:
      'Log carton receipts with batch numbers, expiry dates, and weighted average cost directly into your main or satellite depot.',
  },
  {
    step: '02',
    title: 'Price & Credit Check',
    description:
      'Apply customer-specific price tiers automatically and validate live exposure against credit limits before confirming orders.',
  },
  {
    step: '03',
    title: 'Dispatch Partial or Full',
    description:
      'Deduct FEFO batches strictly on physical dispatch while keeping orders, invoices, and delivery challans cleanly separated.',
  },
  {
    step: '04',
    title: 'Collect & Reconcile',
    description:
      'Allocate Cash, Bank, bKash/Nagad MFS, or Cheque collections across multiple invoices and track 0–90+ day retailer ageing.',
  },
];

const ROLE_GOVERNANCE = [
  {
    role: 'OWNER',
    scope: 'Full Tenant Control',
    permissions: 'Organization profile, billing, user roles, credit overrides, and all financial & stock operations.',
  },
  {
    role: 'ADMIN',
    scope: 'Operational Administration',
    permissions: 'Master catalog, warehouse configuration, sales/credit oversight, and team administration.',
  },
  {
    role: 'ACCOUNTANT',
    scope: 'Finance & Receivables',
    permissions: 'Invoices, collections, multi-invoice payment allocations, credit notes, and customer statements.',
  },
  {
    role: 'WAREHOUSE_MANAGER',
    scope: 'Stock & Fulfillment',
    permissions: 'Batch receipts, FEFO dispatches, inter-warehouse transfers, stock adjustments, and returns.',
  },
  {
    role: 'SALES_REPRESENTATIVE',
    scope: 'Field Ordering & Collections',
    permissions: 'Customer directory, order booking, pricing checks, and permitted collection entries.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-surface-subtle text-on-surface flex flex-col">
      <LandingHeader />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section id="platform" className="border-b border-outline bg-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-outline bg-surface-subtle font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-5">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                  <span>B2B FMCG Distribution OS · Bangladesh</span>
                </div>

                <h1 className="text-[32px] sm:text-[40px] lg:text-[44px] font-semibold tracking-tight text-on-surface leading-[1.12]">
                  Control your stock. Control your credit. Understand your business.
                </h1>

                <p className="text-[14px] sm:text-[15px] text-secondary-text mt-5 leading-relaxed max-w-xl">
                  Built for independent FMCG distributors in Bangladesh. Unify multi-warehouse
                  inventory, FEFO batch and expiry control, customer credit limits, partial
                  deliveries, and multi-invoice BDT (৳) collections in one auditable SaaS platform.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/register"
                    className="h-10 px-5 text-[13px] font-medium text-on-primary bg-primary hover:bg-secondary rounded transition-colors inline-flex items-center gap-2"
                  >
                    Create free workspace
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="h-10 px-4 text-[13px] font-medium text-on-surface bg-surface hover:bg-surface-subtle border border-outline rounded transition-colors inline-flex items-center"
                  >
                    Sign in
                  </Link>
                  <a
                    href="#pricing"
                    className="h-10 px-3 text-[13px] font-medium text-secondary-text hover:text-on-surface inline-flex items-center gap-1 transition-colors"
                  >
                    View plans
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="mt-8 pt-6 border-t border-outline grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px] text-secondary-text">
                  <div className="flex items-center gap-2">
                    <Boxes className="w-3.5 h-3.5 text-on-surface shrink-0" />
                    <span>CTN ↔ PKT ↔ PCS Units</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-on-surface shrink-0" />
                    <span>Credit Limit Guardrails</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-on-surface shrink-0" />
                    <span>PostgreSQL RLS Isolation</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-lg border border-outline bg-surface-subtle overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-outline bg-surface flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-medium text-on-surface">
                        WH-01 · Central Distribution Hub
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-success inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Ledger Synced
                    </span>
                  </div>

                  <div className="relative aspect-[16/10] w-full bg-surface-subtle overflow-hidden">
                    <Image
                      src="/images/hero-distribution.jpg"
                      alt="Organized FMCG distribution warehouse aisle with stacked cartons and loading bays"
                      fill
                      priority
                      className="object-cover"
                    />
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-outline border-t border-outline bg-surface">
                    <div className="p-3.5">
                      <p className="font-mono text-[10px] uppercase text-secondary-text">
                        Unit Math
                      </p>
                      <p className="font-mono tabular-nums text-[13px] font-semibold text-on-surface mt-0.5">
                        1 CTN = 24 PKT
                      </p>
                    </div>
                    <div className="p-3.5">
                      <p className="font-mono text-[10px] uppercase text-secondary-text">
                        Costing Method
                      </p>
                      <p className="font-mono text-[13px] font-semibold text-on-surface mt-0.5">
                        FEFO + WAC
                      </p>
                    </div>
                    <div className="p-3.5">
                      <p className="font-mono text-[10px] uppercase text-secondary-text">
                        Settlement
                      </p>
                      <p className="font-mono tabular-nums text-[13px] font-semibold text-on-surface mt-0.5">
                        BDT (৳) Exact
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ARCHITECTURAL PROOF BAR */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-1 pt-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-lg border border-outline bg-surface divide-y sm:divide-y-0 sm:divide-x divide-outline overflow-hidden">
            {PROOF_METRICS.map((item) => (
              <div key={item.label} className="p-5 sm:p-6">
                <p className="font-mono tabular-nums text-[22px] font-semibold text-on-surface tracking-tight">
                  {item.value}
                </p>
                <p className="text-[13px] font-semibold text-on-surface mt-1">{item.label}</p>
                <p className="text-[12px] text-secondary-text mt-1 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* INTERACTIVE WORKFLOW EXPLORER */}
        <WorkflowShowcase />

        {/* FIELD & DEPOT VISUAL FEATURE GRID */}
        <section className="border-y border-outline bg-surface py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
                Built for Real Warehouse Floors
              </p>
              <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
                Designed around how distributors receive, verify, and deliver stock
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <article className="rounded-lg border border-outline bg-surface-subtle overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface">
                  <Image
                    src="/images/warehouse-batches.jpg"
                    alt="Warehouse operator scanning carton barcodes on a tablet for batch verification"
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="p-6 bg-surface border-t border-outline flex-1 flex flex-col justify-between">
                  <div>
                    <p className="font-mono text-[11px] text-secondary-text uppercase tracking-wider">
                      Batch &amp; Expiry Traceability
                    </p>
                    <h3 className="text-[18px] font-semibold text-on-surface mt-1.5">
                      Catch near-expiry stock before retailers reject deliveries
                    </h3>
                    <p className="text-[13px] text-secondary-text mt-2 leading-relaxed">
                      Every carton intake records manufacturer batch number and expiry date. Dispatches prioritize earliest-expiring lots automatically and segregate damaged or expired stock cleanly.
                    </p>
                  </div>
                  <div className="mt-4 pt-4 border-t border-outline flex items-center justify-between text-[12px]">
                    <span className="font-mono text-secondary-text">FEFO Lot Allocation</span>
                    <Link href="/register" className="font-medium text-on-surface hover:underline">
                      Try Batch Control →
                    </Link>
                  </div>
                </div>
              </article>

              <article className="rounded-lg border border-outline bg-surface-subtle overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface">
                  <Image
                    src="/images/retail-dispatch.jpg"
                    alt="Distribution delivery vans staged beside loading bay pallets ready for morning dispatch"
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="p-6 bg-surface border-t border-outline flex-1 flex flex-col justify-between">
                  <div>
                    <p className="font-mono text-[11px] text-secondary-text uppercase tracking-wider">
                      Partial &amp; Multi-Trip Challans
                    </p>
                    <h3 className="text-[18px] font-semibold text-on-surface mt-1.5">
                      Split large wholesale invoices across multiple delivery vans
                    </h3>
                    <p className="text-[13px] text-secondary-text mt-2 leading-relaxed">
                      Dispatch 60% today on Van A and the remaining 40% tomorrow on Van B against a single invoice, without deducting inventory twice or losing line-level quantity tracking.
                    </p>
                  </div>
                  <div className="mt-4 pt-4 border-t border-outline flex items-center justify-between text-[12px]">
                    <span className="font-mono text-secondary-text">Single-Deduction Guarantee</span>
                    <Link href="/register" className="font-medium text-on-surface hover:underline">
                      Explore Deliveries →
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 4-STAGE ORDER-TO-CASH PIPELINE */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
              Order-to-Cash Blueprint
            </p>
            <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
              Four enforced stages from stock receipt to bank deposit
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-lg border border-outline bg-surface p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-[12px] font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-outline text-on-surface">
                    {item.step}
                  </span>
                  <h3 className="text-[15px] font-semibold text-on-surface mt-4">{item.title}</h3>
                  <p className="text-[13px] text-secondary-text mt-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PRICING PLANS */}
        <PricingSection />

        {/* SECURITY, RBAC & ARCHITECTURE */}
        <section id="security" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
                Security &amp; Multi-Tenant Governance
              </p>
              <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
                Database-enforced tenant isolation and strict role control
              </h2>
              <p className="text-[13px] text-secondary-text mt-3 leading-relaxed">
                BizFlow enforces Row-Level Security across all 55 PostgreSQL tables. Permission checks run both on Next.js server boundaries and inside transactional database functions.
              </p>

              <div className="mt-6 flex flex-col gap-3">
                <div className="p-4 rounded-lg border border-outline bg-surface flex items-start gap-3">
                  <Database className="w-4 h-4 text-on-surface shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[13px] font-semibold text-on-surface">
                      Zero Cross-Tenant Leakage
                    </p>
                    <p className="text-[12px] text-secondary-text mt-0.5">
                      Verified via automated live RLS tests across separate organizations and roles.
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-lg border border-outline bg-surface flex items-start gap-3">
                  <Lock className="w-4 h-4 text-on-surface shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[13px] font-semibold text-on-surface">
                      Idempotent Financial Writes
                    </p>
                    <p className="text-[12px] text-secondary-text mt-0.5">
                      Duplicate double-clicks or retries never double-post invoices, movements, or collections.
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-lg border border-outline bg-surface flex items-start gap-3">
                  <KeyRound className="w-4 h-4 text-on-surface shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[13px] font-semibold text-on-surface">
                      Multi-Org Owner Switching
                    </p>
                    <p className="text-[12px] text-secondary-text mt-0.5">
                      Run multiple distribution companies from one verified account with server-checked active cookies.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-outline bg-surface overflow-hidden">
              <div className="px-5 py-3.5 border-b border-outline bg-surface-subtle flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-on-surface" />
                  <span className="text-[13px] font-semibold text-on-surface">
                    Built-In RBAC Role Matrix
                  </span>
                </div>
                <span className="font-mono text-[11px] text-secondary-text">5 Default Roles</span>
              </div>
              <div className="divide-y divide-outline">
                {ROLE_GOVERNANCE.map((item) => (
                  <div key={item.role} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5">
                    <div className="sm:w-44 shrink-0">
                      <span className="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded border border-outline bg-surface-subtle text-on-surface">
                        {item.role}
                      </span>
                      <p className="text-[11px] text-secondary-text mt-1">{item.scope}</p>
                    </div>
                    <p className="text-[13px] text-secondary-text leading-relaxed">
                      {item.permissions}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <FaqSection />

        {/* CLOSING CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-20">
          <div className="rounded-lg bg-primary text-on-primary p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-text mb-2">
                Ready in Under Two Minutes
              </p>
              <h2 className="text-[24px] sm:text-[30px] font-semibold tracking-tight leading-tight">
                Provision your distributor workspace today
              </h2>
              <p className="text-[13px] text-muted-text mt-2.5 leading-relaxed">
                Create your account, initialize your first warehouse and main cash drawer automatically, and start booking SKUs, orders, and collections.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/register"
                className="h-10 px-5 rounded bg-surface text-on-surface hover:bg-surface-subtle text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
              >
                Create workspace
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="h-10 px-4 rounded border border-muted-text/40 text-on-primary hover:bg-secondary text-[13px] font-medium inline-flex items-center transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* MULTI-COLUMN FOOTER */}
      <footer className="border-t border-outline bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-[12px]">
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-primary text-on-primary flex items-center justify-center">
                <BizFlowMark size={14} />
              </div>
              <span className="text-[14px] font-semibold text-on-surface">BizFlow</span>
            </div>
            <p className="text-secondary-text mt-3 leading-relaxed">
              Multi-tenant FMCG distribution operating system built for speed, accuracy, and financial control.
            </p>
          </div>

          <div>
            <p className="font-semibold text-on-surface mb-2.5">Platform</p>
            <ul className="flex flex-col gap-2 text-secondary-text">
              <li>
                <a href="#workflows" className="hover:text-on-surface">
                  Inventory &amp; Batches
                </a>
              </li>
              <li>
                <a href="#workflows" className="hover:text-on-surface">
                  Sales &amp; Credit Control
                </a>
              </li>
              <li>
                <a href="#workflows" className="hover:text-on-surface">
                  Collections &amp; Ageing
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-on-surface">
                  Plans &amp; Pricing
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="font-semibold text-on-surface mb-2.5">Workspace</p>
            <ul className="flex flex-col gap-2 text-secondary-text">
              <li>
                <Link href="/register" className="hover:text-on-surface">
                  Create account
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-on-surface">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/overview" className="hover:text-on-surface">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/forgot-password" className="hover:text-on-surface">
                  Reset password
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="font-semibold text-on-surface mb-2.5">Operations</p>
            <ul className="flex flex-col gap-2 text-secondary-text">
              <li>
                <a href="#security" className="hover:text-on-surface">
                  RLS &amp; Security
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-on-surface">
                  FAQ
                </a>
              </li>
              <li>
                <Link href="/api/health" className="hover:text-on-surface font-mono inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  System status
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-outline px-4 sm:px-6 py-4 max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-secondary-text">
          <span>BizFlow Enterprise Distribution Management</span>
          <span className="font-mono">BDT (৳) · Asia/Dhaka</span>
        </div>
      </footer>
    </div>
  );
}
