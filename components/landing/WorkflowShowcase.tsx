'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Boxes,
  Check,
  ReceiptText,
  Truck,
  Wallet,
} from 'lucide-react';

interface WorkflowTab {
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  imageCaption: string;
  highlights: string[];
  ledgerPreview: {
    header: string;
    rows: Array<{ label: string; meta: string; value: string; status?: 'ok' | 'warn' }>;
  };
  icon: typeof Boxes;
}

const WORKFLOW_TABS: WorkflowTab[] = [
  {
    id: 'inventory',
    label: 'Inventory & Batches',
    eyebrow: '01 · TRANSACTIONAL STOCK ENGINE',
    title: 'Multi-unit precision with FEFO batch control',
    description:
      'Receive stock in cartons, sell in cartons or packets, and enforce weighted average costing in canonical base units. Negative stock is blocked by default unless an authorized manager logs a controlled override.',
    imageSrc: '/images/warehouse-batches.jpg',
    imageAlt: 'Warehouse supervisor scanning batch barcodes on FMCG cartons',
    imageCaption: 'Lot-level barcode & expiry intake · WH-01 Mirpur Central',
    highlights: [
      'Automatic unit conversion (e.g., 1 CTN = 24 PKT = 240 PCS)',
      'FEFO (First-Expired, First-Out) allocation at dispatch',
      'Immutable movement ledger for receipts, transfers, damages & expiry write-offs',
    ],
    ledgerPreview: {
      header: 'Stock Balance Projection · Canonical Base Units',
      rows: [
        { label: 'RCV-0041 · Purchase Receipt (+100 CTN)', meta: 'BATCH-26A · Exp 2027-08', value: '+2,400 PCS', status: 'ok' },
        { label: 'DLV-0108 · Sales Dispatch (-10 CTN)', meta: 'FEFO Deducted · WH-01', value: '-240 PCS' },
        { label: 'RET-0012 · Saleable Return (+2 CTN)', meta: 'Restocked · Credit Note Issued', value: '+48 PCS', status: 'ok' },
      ],
    },
    icon: Boxes,
  },
  {
    id: 'sales',
    label: 'Sales & Credit Control',
    eyebrow: '02 · ORDER-TO-INVOICE INTEGRITY',
    title: 'Credit-checked sales orders without double deductions',
    description:
      'Orders, invoices, and delivery challans remain distinct documents. Customer price lists resolve automatically, retailer credit exposure is checked before confirmation, and partial deliveries reconcile line-by-line.',
    imageSrc: '/images/hero-distribution.jpg',
    imageAlt: 'High-density FMCG distributor warehouse pallets staged by route',
    imageCaption: 'Order reservation & credit verification · Real-time exposure checks',
    highlights: [
      'Customer-specific pricing tiers with base price fallback',
      'Hard credit limit guardrails + audited manager override reasons',
      'Separate invoice creation and multi-trip delivery tracking',
    ],
    ledgerPreview: {
      header: 'Customer Exposure Guardrail · Live Check',
      rows: [
        { label: 'Bismillah General Store · Credit Limit', meta: 'Net 15 Days · Dhaka North', value: '৳75,000.00' },
        { label: 'SO-2026-019 · Order Total (50 CTN)', meta: 'Price List: Tier A Wholesale', value: '৳50,000.00', status: 'ok' },
        { label: 'INV-2026-019 · Remaining After Dispatch', meta: 'Check Passed · Audit #941', value: '৳25,000.00 left', status: 'ok' },
      ],
    },
    icon: ReceiptText,
  },
  {
    id: 'collections',
    label: 'Collections & Ageing',
    eyebrow: '03 · RECEIVABLES & CASH DISCIPLINE',
    title: 'Split one retailer collection across multiple invoices',
    description:
      'Record Cash, bKash/Nagad MFS, Bank Transfer, or Cheque collections idempotently. Payments reduce customer receivables without inflating sales revenue, and unallocated balances remain tracked in the ledger.',
    imageSrc: '/images/warehouse-batches.jpg',
    imageAlt: 'Distributor operations team reconciling batches and invoice settlements',
    imageCaption: 'Idempotent payment allocation · 0–90+ day ageing buckets',
    highlights: [
      'Allocate a single ৳20,000 receipt across multiple open invoices',
      'Unallocated customer credits carry cleanly on the statement',
      'Automatic 0–30, 31–60, 61–90, and 90+ day ageing visibility',
    ],
    ledgerPreview: {
      header: 'Customer Statement Settlement · BDT (৳)',
      rows: [
        { label: 'INV-2026-019 · Goods Invoiced', meta: 'Due 2026-12-27 · Partial Delivery', value: '৳50,000.00' },
        { label: 'PAY-2026-044 · bKash MFS Collection', meta: 'Ref: BKX8912 · Collected by Hasan', value: '-৳20,000.00', status: 'ok' },
        { label: 'Closing Receivable Balance', meta: 'Current Bucket (0–30 Days)', value: '৳30,000.00', status: 'warn' },
      ],
    },
    icon: Wallet,
  },
  {
    id: 'dispatch',
    label: 'Warehouses & Fleet',
    eyebrow: '04 · MULTI-HUB FULFILLMENT',
    title: 'Inter-warehouse transfers, challans, and route dispatch',
    description:
      'Move inventory across regional depots cleanly, split large orders across multiple delivery vans, assign driver and vehicle references, and process damaged or saleable customer returns with instant credit notes.',
    imageSrc: '/images/retail-dispatch.jpg',
    imageAlt: 'Delivery vans loading sealed FMCG cartons at distributor bay',
    imageCaption: 'Route dispatch bays · Split & partial challan tracking',
    highlights: [
      'Zero-sum inter-warehouse transfers across hubs and depots',
      'Split and partial delivery challans tied directly to orders & invoices',
      'Driver name, vehicle number, and damaged vs. saleable return grading',
    ],
    ledgerPreview: {
      header: 'Dispatch Challan Log · Route Manifest',
      rows: [
        { label: 'TRF-0018 · Mirpur Hub -> Gazipur Depot', meta: '40 CTN · Verified Transfer', value: 'Completed', status: 'ok' },
        { label: 'DLV-0109 · Van DM-MA-11-4021 (Trip 1/2)', meta: 'Driver: Kamal · Partial Dispatch', value: '25 / 50 CTN', status: 'warn' },
        { label: 'DLV-0112 · Van DM-MA-11-4021 (Trip 2/2)', meta: 'Remaining Balance Delivered', value: '50 / 50 CTN', status: 'ok' },
      ],
    },
    icon: Truck,
  },
];

export function WorkflowShowcase() {
  const [activeId, setActiveId] = useState<string>('inventory');
  const activeTab = WORKFLOW_TABS.find((t) => t.id === activeId) ?? WORKFLOW_TABS[0];
  if (!activeTab) return null;

  return (
    <section id="workflows" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
            Core Operational Workflows
          </p>
          <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
            Every stock unit and taka reconciled in one database
          </h2>
        </div>
        <p className="text-[13px] text-secondary-text max-w-md leading-relaxed">
          Explore how BizFlow connects warehouse shelves, retailer credit exposure, route vans, and cash drawers.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="BizFlow workflows"
        className="flex flex-wrap gap-2 pb-4 border-b border-outline"
      >
        {WORKFLOW_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(tab.id)}
              className={`px-3.5 py-2 rounded border text-[13px] font-medium transition-colors inline-flex items-center gap-2 ${
                isActive
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface text-on-surface border-outline hover:bg-surface-subtle'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-stretch">
        <div className="lg:col-span-6 bg-surface border border-outline rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text">
              {activeTab.eyebrow}
            </p>
            <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-on-surface mt-2">
              {activeTab.title}
            </h3>
            <p className="text-[13px] text-secondary-text mt-3 leading-relaxed">
              {activeTab.description}
            </p>

            <ul className="mt-5 flex flex-col gap-2.5">
              {activeTab.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-on-surface">
                  <span className="w-4 h-4 rounded-full border border-outline bg-surface-subtle flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-2.5 h-2.5 text-on-surface" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border border-outline bg-surface-subtle overflow-hidden">
            <div className="px-3.5 py-2 border-b border-outline flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium text-on-surface">
                {activeTab.ledgerPreview.header}
              </span>
              <span className="font-mono text-[10px] text-secondary-text uppercase">
                Sample Ledger
              </span>
            </div>
            <div className="divide-y divide-outline">
              {activeTab.ledgerPreview.rows.map((row) => (
                <div
                  key={row.label}
                  className="px-3.5 py-2.5 bg-surface flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-on-surface truncate">{row.label}</p>
                    <p className="font-mono text-[11px] text-secondary-text truncate">{row.meta}</p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-[12px] font-medium shrink-0 ${
                      row.status === 'ok'
                        ? 'text-success'
                        : row.status === 'warn'
                          ? 'text-warning'
                          : 'text-on-surface'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-on-surface hover:underline"
            >
              Launch this workflow in your workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 bg-surface border border-outline rounded-lg overflow-hidden flex flex-col justify-between">
          <div className="relative aspect-[4/3] w-full bg-surface-subtle overflow-hidden">
            <Image
              src={activeTab.imageSrc}
              alt={activeTab.imageAlt}
              fill
              className="object-cover"
            />
          </div>
          <div className="px-5 py-3.5 border-t border-outline bg-surface flex items-center justify-between gap-4">
            <span className="font-mono text-[11px] text-secondary-text">
              {activeTab.imageCaption}
            </span>
            <span className="font-mono text-[11px] text-on-surface shrink-0">
              RLS Verified
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
