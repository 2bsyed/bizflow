'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CreditCard,
  Loader2,
  Plus,
  Search,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { formatBDT } from '@/lib/utils/format';
import { useToast } from '@/components/shared/ToastProvider';

export interface CustomerRow {
  id: string;
  code: string;
  name: string;
  owner_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  territory: string | null;
  price_list_id: string | null;
  credit_limit: number;
  payment_terms_days: number;
  opening_balance: number;
  outstanding_balance: number;
  is_active: boolean;
  price_lists?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
}

export interface PriceListOption {
  id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  is_active: boolean;
  price_list_items?: Array<{
    id: string;
    product_id: string;
    unit_id: string | null;
    unit_price: number;
    products?: { id: string; name: string; sku: string } | Array<{ id: string; name: string; sku: string }> | null;
    units?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }> | null;
  }>;
}

export interface ProductOption {
  id: string;
  sku: string;
  name: string;
  selling_price: number;
  base_unit_id: string;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function CustomersDirectoryClient({
  customers,
  priceLists,
  products,
  canManage,
}: {
  customers: CustomerRow[];
  priceLists: PriceListOption[];
  products: ProductOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'customers' | 'price-lists'>('customers');
  const [search, setSearch] = useState('');
  const [territoryFilter, setTerritoryFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPriceListModal, setShowPriceListModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    code: '',
    name: '',
    owner_name: '',
    phone: '',
    email: '',
    address: '',
    territory: '',
    price_list_id: '',
    credit_limit: '50000',
    payment_terms_days: '15',
    opening_balance: '0',
  });

  const [plForm, setPlForm] = useState({
    name: '',
    description: '',
    is_default: false,
    items: [{ product_id: products[0]?.id ?? '', unit_price: '0' }],
  });

  const territories = useMemo(() => {
    const set = new Set<string>();
    for (const c of customers) {
      if (c.territory) set.add(c.territory);
    }
    return Array.from(set).sort();
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (territoryFilter !== 'ALL' && c.territory !== territoryFilter) return false;
      if (!term) return true;
      return (
        c.name.toLowerCase().includes(term) ||
        c.code.toLowerCase().includes(term) ||
        (c.phone ?? '').toLowerCase().includes(term) ||
        (c.territory ?? '').toLowerCase().includes(term)
      );
    });
  }, [customers, search, territoryFilter]);

  const totalReceivables = useMemo(
    () => customers.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0),
    [customers],
  );
  const overLimitCount = useMemo(
    () =>
      customers.filter(
        (c) => Number(c.credit_limit) > 0 && Number(c.outstanding_balance) > Number(c.credit_limit),
      ).length,
    [customers],
  );

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          price_list_id: form.price_list_id || null,
          credit_limit: Number(form.credit_limit || 0),
          payment_terms_days: Number(form.payment_terms_days || 0),
          opening_balance: Number(form.opening_balance || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create customer');
      showToast('Customer created successfully', 'success');
      setShowCreateModal(false);
      setForm({
        code: '',
        name: '',
        owner_name: '',
        phone: '',
        email: '',
        address: '',
        territory: '',
        price_list_id: '',
        credit_limit: '50000',
        payment_terms_days: '15',
        opening_balance: '0',
      });
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create customer', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSavePriceList(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const validItems = plForm.items
        .filter((i) => i.product_id && Number(i.unit_price) >= 0)
        .map((i) => ({
          product_id: i.product_id,
          unit_price: Number(i.unit_price),
        }));

      const res = await fetch('/api/price-lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: plForm.name,
          description: plForm.description,
          is_default: plForm.is_default,
          items: validItems,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save price list');
      showToast('Price list saved', 'success');
      setShowPriceListModal(false);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save price list', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface leading-tight">
            Customers
          </h1>
          <p className="mt-1 text-[13px] text-secondary-text">
            Manage retail accounts, credit limits, territories, and customer-specific price tiers.
          </p>
        </div>
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <Link
            href="/customers/credit"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3.5 text-[13px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap shrink-0"
          >
            <CreditCard className="h-4 w-4 text-secondary-text" />
            <span>Credit &amp; Ageing</span>
          </Link>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowPriceListModal(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3.5 text-[13px] font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap shrink-0"
              >
                <Tag className="h-4 w-4 text-secondary-text" />
                <span>New Price List</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Add Customer</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <section aria-label="Customer summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Total Customers</h2>
            <p className="text-[22px] font-semibold text-on-surface tabular-nums">{customers.length}</p>
          </div>
          <Users className="h-5 w-5 text-muted-text" />
        </article>
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Total Receivables</h2>
            <p className="text-[22px] font-semibold text-on-surface tabular-nums">
              {formatBDT(totalReceivables)}
            </p>
          </div>
          <CreditCard className="h-5 w-5 text-muted-text" />
        </article>
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Over Credit Limit</h2>
            <p className={`text-[22px] font-semibold tabular-nums ${overLimitCount > 0 ? 'text-error' : 'text-on-surface'}`}>
              {overLimitCount}
            </p>
          </div>
          <Building2 className={`h-5 w-5 ${overLimitCount > 0 ? 'text-error' : 'text-muted-text'}`} />
        </article>
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-[12px] font-medium text-secondary-text">Active Price Lists</h2>
            <p className="text-[22px] font-semibold text-on-surface tabular-nums">{priceLists.length}</p>
          </div>
          <Tag className="h-5 w-5 text-muted-text" />
        </article>
      </section>

      {/* Unified Tabs + Filter Bar + Content Panel */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden flex flex-col">
        <div className="px-5 pt-3 border-b border-outline flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`pb-3 border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              tab === 'customers'
                ? 'border-primary text-on-surface'
                : 'border-transparent text-secondary-text hover:text-on-surface'
            }`}
          >
            Customer Directory ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('price-lists')}
            className={`pb-3 border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
              tab === 'price-lists'
                ? 'border-primary text-on-surface'
                : 'border-transparent text-secondary-text hover:text-on-surface'
            }`}
          >
            Price Lists ({priceLists.length})
          </button>
        </div>

        {tab === 'customers' ? (
          <>
            <div className="p-4 border-b border-outline bg-surface flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search store name, code, phone, or territory..."
                  className="h-9 w-full rounded border border-outline bg-surface pl-9 pr-3 text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
                />
              </div>
              <select
                value={territoryFilter}
                onChange={(e) => setTerritoryFilter(e.target.value)}
                className="h-9 rounded border border-outline bg-surface px-3 text-[13px] text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="ALL">All Territories</option>
                {territories.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left border-collapse">
                <thead className="border-b border-outline bg-surface-subtle">
                  <tr>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Customer</th>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Territory</th>
                    <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text whitespace-nowrap">Price Tier</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Credit Limit</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Outstanding</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Terms</th>
                    <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <Users className="h-5 w-5 text-muted-text" />
                          <p className="text-[13px] font-medium text-on-surface">No customers found</p>
                          <p className="text-[12px] text-secondary-text">
                            Add a retail customer or adjust your territory filter.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => {
                      const pl = unwrap(c.price_lists);
                      const overLimit =
                        Number(c.credit_limit) > 0 &&
                        Number(c.outstanding_balance) > Number(c.credit_limit);
                      return (
                        <tr key={c.id} className="hover:bg-surface-subtle/60">
                          <td className="px-4 py-3">
                            <Link
                              href={`/customers/${c.id}`}
                              className="text-[13px] font-medium text-on-surface hover:underline"
                            >
                              {c.name}
                            </Link>
                            <div className="mt-0.5 text-[11px] text-secondary-text">
                              <span className="font-mono">{c.code}</span>
                              {c.phone ? ` · ${c.phone}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[13px] text-secondary-text whitespace-nowrap">
                            {c.territory || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {pl ? (
                              <span className="inline-flex rounded border border-outline bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-dark-charcoal">
                                {pl.name}
                              </span>
                            ) : (
                              <span className="text-[12px] text-muted-text">Standard</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-[13px] tabular-nums text-dark-charcoal whitespace-nowrap">
                            {Number(c.credit_limit) > 0 ? formatBDT(c.credit_limit) : 'Unlimited'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <span
                              className={`text-[13px] font-medium tabular-nums ${
                                overLimit ? 'text-error' : 'text-on-surface'
                              }`}
                            >
                              {formatBDT(c.outstanding_balance)}
                            </span>
                            {overLimit && (
                              <div className="text-[11px] font-medium text-error">Over Limit</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-[13px] tabular-nums text-secondary-text whitespace-nowrap">
                            {c.payment_terms_days}d
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Link
                              href={`/customers/${c.id}`}
                              className="text-[12px] font-medium text-on-surface hover:underline"
                            >
                              View Ledger →
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {priceLists.length === 0 ? (
              <div className="col-span-full py-10 text-center flex flex-col items-center gap-2">
                <Tag className="h-5 w-5 text-muted-text" />
                <p className="text-[13px] font-medium text-on-surface">No custom price lists created</p>
                <p className="text-[12px] text-secondary-text">
                  Create wholesale or key-account pricing tiers to automatically price customer orders.
                </p>
              </div>
            ) : (
              priceLists.map((pl) => (
                <div key={pl.id} className="rounded-md border border-outline bg-surface p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-on-surface">{pl.name}</h3>
                        {pl.is_default && (
                          <span className="rounded border border-outline bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-dark-charcoal">
                            Default
                          </span>
                        )}
                      </div>
                      {pl.description && (
                        <p className="mt-1 text-[12px] text-secondary-text">{pl.description}</p>
                      )}
                    </div>
                    <span className="text-[12px] tabular-nums text-secondary-text whitespace-nowrap">
                      {pl.price_list_items?.length ?? 0} SKUs
                    </span>
                  </div>
                  {pl.price_list_items && pl.price_list_items.length > 0 && (
                    <div className="mt-4 divide-y divide-outline border-t border-outline">
                      {pl.price_list_items.slice(0, 6).map((item) => {
                        const prod = unwrap(item.products);
                        const unit = unwrap(item.units);
                        return (
                          <div key={item.id} className="flex items-center justify-between py-2 text-[12px]">
                            <span className="text-dark-charcoal">
                              {prod?.name ?? 'Product'} {unit ? `(${unit.short_code})` : ''}
                            </span>
                            <span className="font-medium tabular-nums text-on-surface">
                              {formatBDT(item.unit_price)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Create Customer Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-lg rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Add Retail Customer</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Customer Code *</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="CUST-001"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Business Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Bismillah General Store"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Owner / Contact</label>
                  <input
                    value={form.owner_name}
                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                    placeholder="Md. Karim"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+88017..."
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Territory / Route</label>
                  <input
                    value={form.territory}
                    onChange={(e) => setForm({ ...form, territory: e.target.value })}
                    placeholder="Mirpur Zone A"
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Price List</label>
                  <select
                    value={form.price_list_id}
                    onChange={(e) => setForm({ ...form, price_list_id: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                  >
                    <option value="">Default / Standard</option>
                    {priceLists.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Credit Limit (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.credit_limit}
                    onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Terms (Days)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.payment_terms_days}
                    onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-dark-charcoal">Opening Bal (BDT)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.opening_balance}
                    onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop 12, Sector 6 Market"
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 rounded border border-outline bg-surface px-4 text-[13px] font-medium text-dark-charcoal hover:bg-surface-subtle whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{submitting ? 'Saving...' : 'Create Customer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Price List Modal */}
      {showPriceListModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4">
          <div className="w-full max-w-lg rounded-md border border-outline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-outline pb-4">
              <h2 className="text-[16px] font-semibold text-on-surface">Create Customer Price List</h2>
              <button
                type="button"
                onClick={() => setShowPriceListModal(false)}
                className="rounded p-1 text-secondary-text hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePriceList} className="mt-4 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Price List Name *</label>
                <input
                  required
                  value={plForm.name}
                  onChange={(e) => setPlForm({ ...plForm, name: e.target.value })}
                  placeholder="Wholesale Tier A"
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-dark-charcoal">Description</label>
                <input
                  value={plForm.description}
                  onChange={(e) => setPlForm({ ...plForm, description: e.target.value })}
                  placeholder="Preferred pricing for high-volume retailers"
                  className="mt-1 h-9 w-full rounded border border-outline bg-surface px-3 text-[13px] focus:border-primary focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-[12px] text-dark-charcoal">
                <input
                  type="checkbox"
                  checked={plForm.is_default}
                  onChange={(e) => setPlForm({ ...plForm, is_default: e.target.checked })}
                />
                Set as default organization price list
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-dark-charcoal">SKU Overrides (Base Unit Price)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPlForm({
                        ...plForm,
                        items: [...plForm.items, { product_id: products[0]?.id ?? '', unit_price: '0' }],
                      })
                    }
                    className="text-[12px] font-medium text-on-surface hover:underline"
                  >
                    + Add SKU
                  </button>
                </div>
                {plForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <select
                      value={item.product_id}
                      onChange={(e) => {
                        const next = [...plForm.items];
                        const row = next[idx];
                        if (row) row.product_id = e.target.value;
                        setPlForm({ ...plForm, items: next });
                      }}
                      className="col-span-8 h-9 rounded border border-outline bg-surface px-2 text-[12px] focus:border-primary focus:outline-none"
                    >
                      <option value="">Select Product</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unit_price}
                      onChange={(e) => {
                        const next = [...plForm.items];
                        const row = next[idx];
                        if (row) row.unit_price = e.target.value;
                        setPlForm({ ...plForm, items: next });
                      }}
                      placeholder="Price"
                      className="col-span-4 h-9 rounded border border-outline bg-surface px-2 text-[12px] tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-outline pt-4">
                <button
                  type="button"
                  onClick={() => setShowPriceListModal(false)}
                  className="h-9 rounded border border-outline bg-surface px-4 text-[13px] font-medium text-dark-charcoal hover:bg-surface-subtle whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-secondary inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{submitting ? 'Saving...' : 'Save Price List'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
