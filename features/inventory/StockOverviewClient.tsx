'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  Plus,
  Search,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { formatBDT } from '@/lib/utils/format';
import {
  StockOperationModal,
  type InventoryProductOption,
  type InventoryWarehouseOption,
  type StockOperationKind,
} from '@/features/inventory/StockOperationModal';

interface StockRow {
  product: InventoryProductOption & {
    reorder_threshold: number;
    selling_price: number;
    brands?: { name: string } | Array<{ name: string }> | null;
    product_categories?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  };
  totalOnHand: number;
  totalValue: number;
  isOut: boolean;
  isLow: boolean;
  hasExpiringSoon: boolean;
  hasExpired: boolean;
}

interface StockOverviewClientProps {
  kpis: {
    totalProducts: number;
    totalValuation: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringSoonCount: number;
    expiredCount: number;
  };
  rows: StockRow[];
  warehouses: InventoryWarehouseOption[];
  categories: Array<{ id: string; name: string }>;
}

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function StockOverviewClient({
  kpis,
  rows,
  warehouses,
  categories,
}: StockOverviewClientProps) {
  const [tab, setTab] = useState<'all' | 'low' | 'out' | 'expiring' | 'expired'>('all');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<StockOperationKind>('RECEIVE');
  const [modalProductId, setModalProductId] = useState<string | undefined>(undefined);

  const productsForModal = useMemo(() => rows.map((r) => r.product), [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (tab === 'low' && !row.isLow) return false;
      if (tab === 'out' && !row.isOut) return false;
      if (tab === 'expiring' && !row.hasExpiringSoon) return false;
      if (tab === 'expired' && !row.hasExpired) return false;

      if (categoryId) {
        const cat = unwrap(row.product.product_categories);
        if (cat?.id !== categoryId) return false;
      }

      if (q) {
        const match =
          row.product.name.toLowerCase().includes(q) ||
          row.product.sku.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [rows, tab, search, categoryId]);

  const openModal = (mode: StockOperationKind, productId?: string) => {
    setModalMode(mode);
    setModalProductId(productId);
    setModalOpen(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">Inventory</h1>
          <p className="text-[13px] text-secondary-text mt-1">
            Real-time stock balances, weighted average valuation, batches, and warehouse movements.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openModal('RECEIVE')}
            disabled={rows.length === 0}
            className="h-9 px-3 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ArrowDownToLine className="w-4 h-4 text-secondary-text" />
            <span>Receive Stock</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('DISPATCH')}
            disabled={rows.length === 0}
            className="h-9 px-3 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ArrowUpFromLine className="w-4 h-4 text-secondary-text" />
            <span>Dispatch Stock</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('ADJUST')}
            disabled={rows.length === 0}
            className="h-9 px-3 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <SlidersHorizontal className="w-4 h-4 text-secondary-text" />
            <span>Adjust / Transfer</span>
          </button>
          <Link
            href="/inventory/products?new=1"
            className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div>
            <h2 className="text-[12px] font-medium text-secondary-text">Total Products</h2>
            <p className="text-[20px] font-semibold text-on-surface tabular-nums mt-1">
              {kpis.totalProducts}
            </p>
          </div>
          <Boxes className="w-5 h-5 text-secondary-text" />
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div>
            <h2 className="text-[12px] font-medium text-secondary-text">Total Stock Value (WAC)</h2>
            <p className="text-[20px] font-semibold text-on-surface tabular-nums mt-1">
              {formatBDT(kpis.totalValuation)}
            </p>
          </div>
          <Wallet className="w-5 h-5 text-secondary-text" />
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div>
            <h2 className="text-[12px] font-medium text-secondary-text">Low Stock Items</h2>
            <p className="text-[20px] font-semibold text-warning tabular-nums mt-1">
              {kpis.lowStockCount}
            </p>
          </div>
          <AlertTriangle className="w-5 h-5 text-warning" />
        </article>

        <article className="px-5 py-4 bg-surface border border-outline rounded-md flex items-center justify-between">
          <div>
            <h2 className="text-[12px] font-medium text-secondary-text">Expiring Within 30d</h2>
            <p className="text-[20px] font-semibold text-error tabular-nums mt-1">
              {kpis.expiringSoonCount}
            </p>
          </div>
          <CalendarClock className="w-5 h-5 text-error" />
        </article>
      </section>

      {/* Main Inventory Table Card */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden flex flex-col">
        {/* Tabs */}
        <div
          role="tablist"
          className="px-5 pt-3 border-b border-outline flex items-center gap-6 overflow-x-auto"
        >
          {[
            { id: 'all', label: 'All Products', count: rows.length },
            { id: 'low', label: 'Low Stock', count: kpis.lowStockCount },
            { id: 'out', label: 'Out of Stock', count: kpis.outOfStockCount },
            { id: 'expiring', label: 'Expiring Soon', count: kpis.expiringSoonCount },
            { id: 'expired', label: 'Expired', count: kpis.expiredCount },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`pb-3 border-b-2 text-[13px] font-medium whitespace-nowrap ${
                tab === item.id
                  ? 'border-primary text-on-surface'
                  : 'border-transparent text-secondary-text hover:text-on-surface'
              }`}
            >
              {item.label}{' '}
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-surface-subtle border border-outline text-[11px] tabular-nums">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="p-4 border-b border-outline flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or SKU..."
              className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-[14px] font-medium text-on-surface">
              {rows.length === 0 ? 'No products in catalog yet' : 'No matching inventory items'}
            </p>
            <p className="text-[13px] text-secondary-text mt-1">
              {rows.length === 0
                ? 'Create your first SKU with packaging conversions (e.g., 1 Carton = 24 Units) to start tracking stock.'
                : 'Adjust your search query or status tab.'}
            </p>
            {rows.length === 0 && (
              <Link
                href="/inventory/products?new=1"
                className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">
                    Product
                  </th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">SKU</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Category
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    On Hand (Base)
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Stock Value
                  </th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filteredRows.map((row) => {
                  const baseUnit = unwrap(row.product.base_unit);
                  const category = unwrap(row.product.product_categories);
                  const primaryConv = row.product.product_units?.[0];
                  const primaryConvUnit = unwrap(primaryConv?.units);
                  const cartonBreakdown =
                    primaryConv && primaryConvUnit && Number(primaryConv.conversion_factor) > 1
                      ? `${Math.floor(row.totalOnHand / Number(primaryConv.conversion_factor))} ${primaryConvUnit.short_code} + ${row.totalOnHand % Number(primaryConv.conversion_factor)} ${baseUnit?.short_code ?? ''}`
                      : null;

                  return (
                    <tr key={row.product.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/inventory/products/${row.product.id}`}
                          className="text-[13px] font-medium text-on-surface hover:underline"
                        >
                          {row.product.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                        {row.product.sku}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-secondary-text">
                        {category?.name ?? '—'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <div className="text-[13px] font-medium text-on-surface">
                          {row.totalOnHand.toLocaleString('en-IN')} {baseUnit?.short_code ?? 'PCS'}
                        </div>
                        {cartonBreakdown && (
                          <div className="text-[11px] text-secondary-text">{cartonBreakdown}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] font-medium text-on-surface tabular-nums">
                        {formatBDT(row.totalValue)}
                      </td>
                      <td className="px-3 py-3">
                        {row.hasExpired ? (
                          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-[11px] font-medium">
                            Expired batch
                          </span>
                        ) : row.isOut ? (
                          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-[11px] font-medium">
                            Out of stock
                          </span>
                        ) : row.hasExpiringSoon ? (
                          <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container text-[11px] font-medium">
                            Expiring soon
                          </span>
                        ) : row.isLow ? (
                          <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container text-[11px] font-medium">
                            Low stock
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium">
                            In stock
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openModal('RECEIVE', row.product.id)}
                            className="text-[12px] font-medium text-on-surface hover:underline"
                          >
                            Receive
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal('DISPATCH', row.product.id)}
                            className="text-[12px] font-medium text-secondary-text hover:text-on-surface"
                          >
                            Dispatch
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <StockOperationModal
          open={modalOpen}
          initialMode={modalMode}
          initialProductId={modalProductId}
          products={productsForModal}
          warehouses={warehouses}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
