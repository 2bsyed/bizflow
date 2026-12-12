'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Menu, X } from 'lucide-react';
import { BizFlowMark } from '@/components/shared/BizFlowMark';

const NAV_LINKS = [
  { href: '#platform', label: 'Platform' },
  { href: '#workflows', label: 'Workflows' },
  { href: '#pricing', label: 'Plans' },
  { href: '#security', label: 'Security' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-surface border-b border-outline">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
            <BizFlowMark size={16} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-on-surface">
              BizFlow
            </span>
            <span className="hidden sm:inline-flex font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-outline bg-surface-subtle text-secondary-text">
              v1.0
            </span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[13px] font-medium text-secondary-text hover:text-on-surface transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5 shrink-0">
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

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          className="md:hidden w-9 h-9 rounded border border-outline bg-surface flex items-center justify-center text-on-surface"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-outline bg-surface px-4 py-4 flex flex-col gap-3">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded text-[13px] font-medium text-on-surface hover:bg-surface-subtle"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-3 border-t border-outline flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="h-10 rounded border border-outline bg-surface text-[13px] font-medium text-on-surface inline-flex items-center justify-center"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="h-10 rounded bg-primary text-on-primary text-[13px] font-medium inline-flex items-center justify-center gap-1.5"
            >
              Create workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
