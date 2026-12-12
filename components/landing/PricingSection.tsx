'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';

interface PricingTier {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  recommended?: boolean;
  ctaLabel: string;
  features: string[];
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For single-depot distributors replacing manual khata and spreadsheets.',
    monthlyPrice: 3500,
    annualPrice: 2900,
    ctaLabel: 'Start Starter trial',
    features: [
      '1 Warehouse location',
      'Up to 300 active SKUs',
      '3 Team members (Owner, Accountant, Warehouse)',
      'Multi-unit conversions (CTN ↔ PKT ↔ PCS)',
      'Sales orders, invoicing & delivery tracking',
      'Customer directory & receivable balances',
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'For active regional FMCG wholesalers running routes and retailer credit.',
    monthlyPrice: 8500,
    annualPrice: 6900,
    recommended: true,
    ctaLabel: 'Start Growth workspace',
    features: [
      'Up to 3 Warehouses with stock transfers',
      'Up to 2,000 SKUs with FEFO batch & expiry alerts',
      '15 Team users across all 5 RBAC roles',
      'Customer credit limits & audited override workflow',
      'Partial & split deliveries without stock duplication',
      'Multi-invoice payment allocation & 0–90+ day ageing',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'For multi-city distribution networks requiring full operational scale.',
    monthlyPrice: 18000,
    annualPrice: 14900,
    ctaLabel: 'Create Enterprise tenant',
    features: [
      'Unlimited Warehouses & inter-hub transfers',
      'Unlimited SKUs, batches & historical movements',
      'Unlimited Team seats & custom territory assignments',
      'Custom price lists per distributor channel',
      'Dedicated onboarding & migration assistance',
      'Priority support & structured backup exports',
    ],
  },
];

const COMPARISON_ROWS = [
  { label: 'Warehouses included', starter: '1 Hub', growth: 'Up to 3 Hubs', enterprise: 'Unlimited' },
  { label: 'Active SKUs & Batch Lots', starter: '300 SKUs', growth: '2,000 SKUs', enterprise: 'Unlimited' },
  { label: 'Staff Seats & RBAC Roles', starter: '3 Users', growth: '15 Users (5 Roles)', enterprise: 'Unlimited Seats' },
  { label: 'Credit Limit & Override Audits', starter: 'Standard limit', growth: 'Limit + Override Log', enterprise: 'Limit + Override Log' },
  { label: 'PostgreSQL Row-Level Isolation', starter: 'Included', growth: 'Included', enterprise: 'Included' },
];

export function PricingSection() {
  const [annual, setAnnual] = useState(true);

  return (
    <section id="pricing" className="border-y border-outline bg-surface py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
              Transparent BDT Plans
            </p>
            <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
              Simple pricing built for Bangladesh distributors
            </h2>
            <p className="text-[13px] text-secondary-text mt-2 max-w-xl">
              Start free with full multi-tenant workspace provisioning. Upgrade as your warehouses, SKUs, and field team expand.
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center p-1 rounded border border-outline bg-surface-subtle self-start"
          >
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors ${
                !annual ? 'bg-surface text-on-surface border border-outline' : 'text-secondary-text'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`px-3 py-1.5 rounded text-[12px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                annual ? 'bg-primary text-on-primary' : 'text-secondary-text'
              }`}
            >
              <span>Annual</span>
              <span className="font-mono text-[10px] opacity-80">-18%</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PRICING_TIERS.map((tier) => {
            const price = annual ? tier.annualPrice : tier.monthlyPrice;
            return (
              <div
                key={tier.id}
                className={`rounded-lg p-6 sm:p-7 flex flex-col justify-between bg-surface ${
                  tier.recommended
                    ? 'border-2 border-primary'
                    : 'border border-outline'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-semibold text-on-surface">{tier.name}</h3>
                    {tier.recommended && (
                      <span className="px-2 py-0.5 rounded bg-primary text-on-primary font-mono text-[10px] uppercase tracking-wider">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-secondary-text mt-2 min-h-[40px] leading-relaxed">
                    {tier.tagline}
                  </p>

                  <div className="mt-5 pb-5 border-b border-outline">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[30px] font-semibold tracking-tight text-on-surface tabular-nums font-mono">
                        ৳{price.toLocaleString('en-BD')}
                      </span>
                      <span className="text-[12px] text-secondary-text">/ month</span>
                    </div>
                    <p className="font-mono text-[11px] text-secondary-text mt-1">
                      {annual
                        ? `Billed annually · ৳${(price * 12).toLocaleString('en-BD')}/yr`
                        : 'Billed month-to-month · Switch anytime'}
                    </p>
                  </div>

                  <ul className="mt-5 flex flex-col gap-2.5">
                    {tier.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2.5 text-[13px] text-on-surface"
                      >
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/register?plan=${tier.id}`}
                  className={`mt-7 h-10 rounded text-[13px] font-medium transition-colors inline-flex items-center justify-center gap-1.5 ${
                    tier.recommended
                      ? 'bg-primary hover:bg-secondary text-on-primary'
                      : 'border border-outline bg-surface-subtle hover:bg-surface text-on-surface'
                  }`}
                >
                  <span>{tier.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>

        <div className="mt-10 rounded-lg border border-outline overflow-hidden bg-surface">
          <div className="px-5 py-3 bg-surface-subtle border-b border-outline flex items-center justify-between">
            <span className="text-[12px] font-semibold text-on-surface">
              Plan Specification Matrix
            </span>
            <span className="font-mono text-[11px] text-secondary-text">All prices in BDT (৳)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface text-[12px] text-secondary-text">
                  <th className="py-3 px-5 font-medium">Capability</th>
                  <th className="py-3 px-5 font-medium">Starter</th>
                  <th className="py-3 px-5 font-medium text-on-surface">Growth</th>
                  <th className="py-3 px-5 font-medium">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-surface-subtle/60">
                    <td className="py-3 px-5 font-medium text-on-surface">{row.label}</td>
                    <td className="py-3 px-5 font-mono text-[12px] text-secondary-text">
                      {row.starter}
                    </td>
                    <td className="py-3 px-5 font-mono text-[12px] text-on-surface font-medium">
                      {row.growth}
                    </td>
                    <td className="py-3 px-5 font-mono text-[12px] text-secondary-text">
                      {row.enterprise}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
