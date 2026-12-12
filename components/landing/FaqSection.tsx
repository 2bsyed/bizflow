'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'How does BizFlow handle carton-to-packet and loose piece conversions?',
    a: 'Every SKU has a canonical base unit (such as Piece or Packet) alongside configurable purchase and selling units like Carton = 24 Packets. All stock balances and weighted average costs are calculated atomically in base units, preventing rounding drift.',
  },
  {
    q: 'Does BizFlow prevent stock from being deducted twice across invoices and deliveries?',
    a: 'Yes. Sales orders, sales invoices, and delivery challans are stored as separate ledger documents. Inventory is deducted strictly during confirmed physical dispatch in transactional PostgreSQL functions, supporting partial and multi-trip deliveries safely.',
  },
  {
    q: 'What happens if a retailer exceeds their assigned credit limit?',
    a: 'Orders and invoices check live customer exposure against the configured credit limit. Standard staff are blocked from posting over-limit sales, while authorized managers or owners can record a permissioned override with a mandatory audit reason.',
  },
  {
    q: 'Can one distributor owner manage multiple companies or branches?',
    a: 'Yes. Users can belong to multiple organizations with distinct roles in each workspace and switch tenants cleanly via server-verified memberships backed by PostgreSQL Row-Level Security.',
  },
  {
    q: 'How is financial and tenant data protected from cross-organization leaks?',
    a: 'Every tenant table enforces PostgreSQL Row-Level Security keyed by organization_id, paired with server-side RBAC permission checks and private security-definer helper functions. User A in Organization A cannot read or write Organization B records even via direct API calls.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
      <div className="text-center mb-10">
        <p className="font-mono text-[11px] uppercase tracking-wider text-secondary-text mb-2">
          Frequently Asked Questions
        </p>
        <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-on-surface">
          Operational clarity before you switch
        </h2>
      </div>

      <div className="rounded-lg border border-outline bg-surface divide-y divide-outline overflow-hidden">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-surface-subtle transition-colors"
              >
                <span className="text-[14px] font-medium text-on-surface">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-secondary-text shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-[13px] text-secondary-text leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
