'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Loader2,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { formatBDT } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';

interface SupplierRow {
  id: string;
  code: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  payment_terms_days: number;
  opening_balance: number;
  outstanding_balance: number;
  is_active: boolean;
}

export function SuppliersDirectoryClient({
  suppliers,
  canManage,
}: {
  suppliers: SupplierRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [paymentTermsDays, setPaymentTermsDays] = useState('15');
  const [openingBalance, setOpeningBalance] = useState('0');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.contact_person ?? '').toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const totalPayables = suppliers.reduce(
    (sum, s) => sum + Number(s.outstanding_balance ?? 0),
    0,
  );
  const activeCount = suppliers.filter((s) => s.is_active).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          name,
          contactPerson,
          phone,
          email,
          address,
          paymentTermsDays: Number(paymentTermsDays || 0),
          openingBalance: Number(openingBalance || 0),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? 'Failed to add supplier');
      }
      showToast('Supplier created successfully', 'success');
      setShowCreate(false);
      setCode('');
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setAddress('');
      setPaymentTermsDays('15');
      setOpeningBalance('0');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to create supplier', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Supplier Directory
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Manage manufacturers, principal wholesalers, payment terms, and outstanding payables.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/suppliers/payables"
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5"
          >
            <span>Payables &amp; Settlements</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add supplier</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Total Suppliers</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {suppliers.length}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">{activeCount} active vendors</p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Total Outstanding Payables</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(totalPayables)}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">Across all posted supplier bills</p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Vendors With Open Balance</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {suppliers.filter((s) => Number(s.outstanding_balance ?? 0) > 0).length}
          </p>
          <p className="text-[12px] text-secondary-text mt-1">Click a supplier to view ledger</p>
        </div>
      </div>

      {/* Search & Table */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <div className="p-4 border-b border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, supplier name, contact, phone..."
              className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
          <span className="font-mono text-[11px] text-secondary-text">
            {filtered.length} {filtered.length === 1 ? 'supplier' : 'suppliers'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-10 h-10 rounded-full bg-surface-subtle border border-outline mx-auto flex items-center justify-center mb-3">
              <Truck className="w-4 h-4 text-secondary-text" />
            </div>
            <p className="text-[14px] font-medium text-on-surface">No suppliers found</p>
            <p className="text-[13px] text-secondary-text mt-1">
              Add your manufacturers and principal distributors to start creating Purchase Orders and GRNs.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Code</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Contact</th>
                  <th className="py-2.5 px-4 font-medium">Terms</th>
                  <th className="py-2.5 px-4 font-medium text-right">Outstanding Payable</th>
                  <th className="py-2.5 px-4 font-medium text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((sup) => (
                  <tr key={sup.id} className="hover:bg-surface-subtle/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                      {sup.code}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/suppliers/${sup.id}`}
                        className="font-medium text-on-surface hover:underline"
                      >
                        {sup.name}
                      </Link>
                      {sup.address && (
                        <p className="text-[11px] text-secondary-text truncate max-w-[260px]">
                          {sup.address}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-secondary-text">
                      <div>{sup.contact_person || '—'}</div>
                      {sup.phone && (
                        <div className="font-mono text-[11px] text-on-surface-variant">{sup.phone}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-secondary-text">
                      Net {sup.payment_terms_days}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-on-surface">
                      {formatBDT(Number(sup.outstanding_balance ?? 0))}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/suppliers/${sup.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline bg-surface hover:bg-surface-subtle text-[12px] font-medium text-on-surface"
                      >
                        View ledger
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Supplier Modal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-supplier-title"
          className="fixed inset-0 z-50 bg-near-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-lg max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-on-surface" />
                <h2 id="add-supplier-title" className="text-[15px] font-semibold text-on-surface">
                  Add Supplier
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCreate(false)}
                className="p-1 text-secondary-text hover:text-on-surface rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-code" className="text-[12px] font-medium text-on-surface">
                    Code *
                  </label>
                  <input
                    id="sup-code"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="SUP-001"
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="sup-name" className="text-[12px] font-medium text-on-surface">
                    Supplier name *
                  </label>
                  <input
                    id="sup-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="City Group Consumer Foods"
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-contact" className="text-[12px] font-medium text-on-surface">
                    Contact person
                  </label>
                  <input
                    id="sup-contact"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Mahmudul Hasan"
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-phone" className="text-[12px] font-medium text-on-surface">
                    Phone
                  </label>
                  <input
                    id="sup-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+880 1712-345678"
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-email" className="text-[12px] font-medium text-on-surface">
                    Email
                  </label>
                  <input
                    id="sup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="orders@supplier.bd"
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-terms" className="text-[12px] font-medium text-on-surface">
                    Terms (days)
                  </label>
                  <input
                    id="sup-terms"
                    type="number"
                    min="0"
                    value={paymentTermsDays}
                    onChange={(e) => setPaymentTermsDays(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="sup-opening" className="text-[12px] font-medium text-on-surface">
                    Opening payable (৳)
                  </label>
                  <input
                    id="sup-opening"
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="sup-addr" className="text-[12px] font-medium text-on-surface">
                  Address / Depot location
                </label>
                <input
                  id="sup-addr"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Tejgaon Industrial Area, Dhaka"
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px] focus:border-primary focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-outline flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-9 px-4 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save supplier</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
