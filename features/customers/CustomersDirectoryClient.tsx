'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CreditCard,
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">Customers &amp; Pricing</h1>
          <p className="mt-1 text-sm text-[#737373]">
            Manage retail accounts, credit limits, territories, and customer-specific price tiers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/customers/credit"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
          >
            <CreditCard className="h-4 w-4 text-[#737373]" />
            Credit &amp; Ageing
          </Link>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowPriceListModal(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 text-sm font-medium text-[#111111] hover:bg-[#F7F7F5]"
              >
                <Tag className="h-4 w-4 text-[#737373]" />
                New Price List
              </button>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
              >
                <Plus className="h-4 w-4" />
                Add Customer
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Total Customers</span>
            <Users className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#111111]">{customers.length}</p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Total Receivables</span>
            <CreditCard className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#111111]">
            {formatBDT(totalReceivables)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Over Credit Limit</span>
            <Building2 className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#111111]">{overLimitCount}</p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#737373]">
            <span>Active Price Lists</span>
            <Tag className="h-4 w-4 text-[#A0A0A0]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#111111]">{priceLists.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-[#E5E5E5]">
        <div className="flex gap-6">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === 'customers'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-[#737373] hover:text-[#111111]'
            }`}
          >
            Customer Directory ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('price-lists')}
            className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === 'price-lists'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-[#737373] hover:text-[#111111]'
            }`}
          >
            Price Lists ({priceLists.length})
          </button>
        </div>
      </div>

      {tab === 'customers' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A0A0]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by store name, code, phone, or territory..."
                className="h-9 w-full rounded-lg border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm text-[#111111] placeholder:text-[#A0A0A0] focus:border-[#111111] focus:outline-none"
              />
            </div>
            <select
              value={territoryFilter}
              onChange={(e) => setTerritoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
            >
              <option value="ALL">All Territories</option>
              {territories.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5E5] bg-[#F7F7F5] text-xs font-medium uppercase tracking-wider text-[#737373]">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-4 py-3">Price Tier</th>
                    <th className="px-4 py-3 text-right">Credit Limit</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                    <th className="px-4 py-3 text-right">Terms</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#737373]">
                        No customers found. Add your first retail customer to start billing.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => {
                      const pl = unwrap(c.price_lists);
                      const overLimit =
                        Number(c.credit_limit) > 0 &&
                        Number(c.outstanding_balance) > Number(c.credit_limit);
                      return (
                        <tr key={c.id} className="hover:bg-[#F7F7F5]/60">
                          <td className="px-4 py-3">
                            <Link
                              href={`/customers/${c.id}`}
                              className="font-medium text-[#111111] hover:underline"
                            >
                              {c.name}
                            </Link>
                            <div className="mt-0.5 text-xs text-[#737373]">
                              <span className="font-mono">{c.code}</span>
                              {c.phone ? ` • ${c.phone}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#737373]">{c.territory || '—'}</td>
                          <td className="px-4 py-3">
                            {pl ? (
                              <span className="inline-flex rounded-md border border-[#E5E5E5] bg-[#F7F7F5] px-2 py-0.5 text-xs font-medium text-[#242424]">
                                {pl.name}
                              </span>
                            ) : (
                              <span className="text-xs text-[#A0A0A0]">Standard</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242424]">
                            {Number(c.credit_limit) > 0 ? formatBDT(c.credit_limit) : 'Unlimited'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`font-mono font-medium tabular-nums ${
                                overLimit ? 'text-red-700' : 'text-[#111111]'
                              }`}
                            >
                              {formatBDT(c.outstanding_balance)}
                            </span>
                            {overLimit && (
                              <div className="text-[11px] font-medium text-red-600">Over Limit</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#737373]">
                            {c.payment_terms_days}d
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/customers/${c.id}`}
                              className="text-xs font-medium text-[#111111] hover:underline"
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
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {priceLists.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E5E5E5] bg-white p-10 text-center text-sm text-[#737373]">
              No custom price lists created yet. Create tiers like Wholesale A or Supermarket Key Accounts.
            </div>
          ) : (
            priceLists.map((pl) => (
              <div key={pl.id} className="rounded-xl border border-[#E5E5E5] bg-white p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-[#111111]">{pl.name}</h3>
                      {pl.is_default && (
                        <span className="rounded border border-[#E5E5E5] bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#242424]">
                          Default
                        </span>
                      )}
                    </div>
                    {pl.description && <p className="mt-1 text-xs text-[#737373]">{pl.description}</p>}
                  </div>
                  <span className="text-xs tabular-nums text-[#737373]">
                    {pl.price_list_items?.length ?? 0} SKUs
                  </span>
                </div>
                {pl.price_list_items && pl.price_list_items.length > 0 && (
                  <div className="mt-4 divide-y divide-[#E5E5E5] border-t border-[#E5E5E5]">
                    {pl.price_list_items.slice(0, 6).map((item) => {
                      const prod = unwrap(item.products);
                      const unit = unwrap(item.units);
                      return (
                        <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                          <span className="text-[#242424]">
                            {prod?.name ?? 'Product'} {unit ? `(${unit.short_code})` : ''}
                          </span>
                          <span className="font-mono font-medium tabular-nums text-[#111111]">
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

      {/* Create Customer Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Add Retail Customer</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Customer Code *</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="CUST-001"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Business Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Bismillah General Store"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Owner / Contact</label>
                  <input
                    value={form.owner_name}
                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                    placeholder="Md. Karim"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+88017..."
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Territory / Route</label>
                  <input
                    value={form.territory}
                    onChange={(e) => setForm({ ...form, territory: e.target.value })}
                    placeholder="Mirpur Zone A"
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Price List</label>
                  <select
                    value={form.price_list_id}
                    onChange={(e) => setForm({ ...form, price_list_id: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm"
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
                  <label className="block text-xs font-medium text-[#242424]">Credit Limit (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.credit_limit}
                    onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Terms (Days)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.payment_terms_days}
                    onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#242424]">Opening Bal (BDT)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.opening_balance}
                    onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424]">Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop 12, Sector 6 Market"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424] disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Price List Modal */}
      {showPriceListModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-lg font-semibold text-[#111111]">Create Customer Price List</h2>
              <button
                type="button"
                onClick={() => setShowPriceListModal(false)}
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePriceList} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#242424]">Price List Name *</label>
                <input
                  required
                  value={plForm.name}
                  onChange={(e) => setPlForm({ ...plForm, name: e.target.value })}
                  placeholder="Wholesale Tier A"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424]">Description</label>
                <input
                  value={plForm.description}
                  onChange={(e) => setPlForm({ ...plForm, description: e.target.value })}
                  placeholder="Preferred pricing for high-volume retailers"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E5E5E5] px-3 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#242424]">
                <input
                  type="checkbox"
                  checked={plForm.is_default}
                  onChange={(e) => setPlForm({ ...plForm, is_default: e.target.checked })}
                />
                Set as default organization price list
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#242424]">SKU Overrides (Base Unit Price)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPlForm({
                        ...plForm,
                        items: [...plForm.items, { product_id: products[0]?.id ?? '', unit_price: '0' }],
                      })
                    }
                    className="text-xs font-medium text-[#111111] hover:underline"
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
                      className="col-span-8 h-9 rounded-lg border border-[#E5E5E5] bg-white px-2 text-xs"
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
                      className="col-span-4 h-9 rounded-lg border border-[#E5E5E5] px-2 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
                <button
                  type="button"
                  onClick={() => setShowPriceListModal(false)}
                  className="h-9 rounded-lg border border-[#E5E5E5] px-4 text-sm font-medium text-[#242424]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-[#111111] px-4 text-sm font-medium text-white hover:bg-[#242424]"
                >
                  {submitting ? 'Saving...' : 'Save Price List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
