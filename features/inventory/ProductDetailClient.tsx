'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';
import {
  StockOperationModal,
  type InventoryProductOption,
  type InventoryWarehouseOption,
  type StockOperationKind,
} from '@/features/inventory/StockOperationModal';

interface ProductDetailClientProps {
  product: InventoryProductOption & {
    barcode: string | null;
    description: string | null;
    purchase_price: number;
    selling_price: number;
    reorder_threshold: number;
    track_batches: boolean;
    track_expiry: boolean;
    is_active: boolean;
    updated_at: string;
    brands?: { name: string } | Array<{ name: string }> | null;
    product_categories?: { name: string } | Array<{ name: string }> | null;
  };
  balances: Array<{
    id: string;
    warehouse_id: string;
    batch_id: string | null;
    quantity_on_hand: number;
    weighted_avg_cost: number;
    warehouses?: { code: string; name: string } | Array<{ code: string; name: string }> | null;
    product_batches?: { batch_number: string; expiry_date: string | null } | Array<{ batch_number: string; expiry_date: string | null }> | null;
  }>;
  movements: Array<{
    id: string;
    movement_type: string;
    quantity_base: number;
    unit_cost: number;
    total_cost: number;
    reference_number: string | null;
    notes: string | null;
    occurred_at: string;
    warehouses?: { code: string; name: string } | Array<{ code: string; name: string }> | null;
    product_batches?: { batch_number: string; expiry_date: string | null } | Array<{ batch_number: string; expiry_date: string | null }> | null;
  }>;
  warehouses: InventoryWarehouseOption[];
}

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function ProductDetailClient({
  product,
  balances,
  movements,
  warehouses,
}: ProductDetailClientProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'warehouses' | 'batches' | 'movements'>(
    'overview',
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<StockOperationKind>('RECEIVE');

  const baseUnit = unwrap(product.base_unit);
  const brand = unwrap(product.brands);
  const category = unwrap(product.product_categories);

  const totalOnHand = balances.reduce((s, b) => s + Number(b.quantity_on_hand ?? 0), 0);
  const totalValue = balances.reduce(
    (s, b) => s + Number(b.quantity_on_hand ?? 0) * Number(b.weighted_avg_cost ?? 0),
    0,
  );
  const avgCost = totalOnHand > 0 ? totalValue / totalOnHand : Number(product.purchase_price ?? 0);
  const activeBatches = balances.filter((b) => Number(b.quantity_on_hand ?? 0) > 0);
  const primaryConv = product.product_units?.[0];
  const primaryConvUnit = unwrap(primaryConv?.units);

  const cartonBreakdown =
    primaryConv && primaryConvUnit && Number(primaryConv.conversion_factor) > 1
      ? `${Math.floor(totalOnHand / Number(primaryConv.conversion_factor))} ${primaryConvUnit.name} + ${totalOnHand % Number(primaryConv.conversion_factor)} ${baseUnit?.name ?? 'Units'}`
      : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <Link
            href="/inventory/stock"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-secondary-text hover:text-on-surface mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Inventory</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">
              {product.name}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium">
              {product.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-secondary-text mt-1">
            <span>
              SKU: <span className="font-mono text-on-surface">{product.sku}</span>
            </span>
            <span>·</span>
            <span>Category: {category?.name ?? '—'}</span>
            <span>·</span>
            <span>Brand: {brand?.name ?? '—'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setModalMode('RECEIVE');
              setModalOpen(true);
            }}
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium"
          >
            Receive Stock
          </button>
          <button
            type="button"
            onClick={() => {
              setModalMode('DISPATCH');
              setModalOpen(true);
            }}
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium"
          >
            Dispatch
          </button>
          <button
            type="button"
            onClick={() => {
              setModalMode('ADJUST');
              setModalOpen(true);
            }}
            className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Adjust / Return</span>
          </button>
        </div>
      </div>

      {/* 5-Metric Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <article className="px-4 py-4 bg-surface border border-outline rounded-md">
          <span className="text-[12px] font-medium text-secondary-text">Total Available</span>
          <p className="text-[18px] font-semibold text-on-surface tabular-nums mt-1">
            {totalOnHand.toLocaleString('en-IN')} {baseUnit?.short_code ?? 'PCS'}
          </p>
          <span className="text-[11px] text-secondary-text tabular-nums">
            {cartonBreakdown ?? `Base unit: ${baseUnit?.name ?? 'Piece'}`}
          </span>
        </article>

        <article className="px-4 py-4 bg-surface border border-outline rounded-md">
          <span className="text-[12px] font-medium text-secondary-text">Weighted Avg Cost</span>
          <p className="text-[18px] font-semibold text-on-surface tabular-nums mt-1">
            {formatBDT(avgCost)}
          </p>
          <span className="text-[11px] text-secondary-text">
            Per {baseUnit?.short_code ?? 'unit'}
          </span>
        </article>

        <article className="px-4 py-4 bg-surface border border-outline rounded-md">
          <span className="text-[12px] font-medium text-secondary-text">Selling Price</span>
          <p className="text-[18px] font-semibold text-on-surface tabular-nums mt-1">
            {formatBDT(product.selling_price)}
          </p>
          <span className="text-[11px] text-success tabular-nums">
            {product.selling_price > 0
              ? `${(((product.selling_price - avgCost) / product.selling_price) * 100).toFixed(1)}% margin`
              : '—'}
          </span>
        </article>

        <article className="px-4 py-4 bg-surface border border-outline rounded-md">
          <span className="text-[12px] font-medium text-secondary-text">Stock Valuation</span>
          <p className="text-[18px] font-semibold text-on-surface tabular-nums mt-1">
            {formatBDT(totalValue)}
          </p>
          <span className="text-[11px] text-secondary-text">Weighted avg valuation</span>
        </article>

        <article className="px-4 py-4 bg-surface border border-outline rounded-md">
          <span className="text-[12px] font-medium text-secondary-text">Active Batches</span>
          <p className="text-[18px] font-semibold text-on-surface tabular-nums mt-1">
            {activeBatches.length}
          </p>
          <span className="text-[11px] text-secondary-text">
            {product.track_expiry ? 'FEFO enforced' : 'No expiry tracking'}
          </span>
        </article>
      </section>

      {/* Tabs */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div role="tablist" className="px-5 pt-3 border-b border-outline flex items-center gap-6 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'warehouses', label: 'Stock by Warehouse' },
            { id: 'batches', label: `Batches & Expiry (${activeBatches.length})` },
            { id: 'movements', label: `Movement History (${movements.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`pb-3 border-b-2 text-[13px] font-medium whitespace-nowrap ${
                activeTab === t.id
                  ? 'border-primary text-on-surface'
                  : 'border-transparent text-secondary-text hover:text-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-outline rounded-md overflow-hidden">
              <div className="px-4 py-3 bg-surface-subtle border-b border-outline text-[14px] font-semibold">
                Product Information
              </div>
              <dl className="divide-y divide-outline text-[13px]">
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-secondary-text">SKU</dt>
                  <dd className="font-mono text-on-surface">{product.sku}</dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-secondary-text">Barcode</dt>
                  <dd className="font-mono text-on-surface">{product.barcode ?? '—'}</dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-secondary-text">Base Unit</dt>
                  <dd className="text-on-surface">
                    {baseUnit?.name} ({baseUnit?.short_code})
                  </dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-secondary-text">Reorder Threshold</dt>
                  <dd className="tabular-nums text-on-surface">
                    {Number(product.reorder_threshold).toLocaleString('en-IN')}{' '}
                    {baseUnit?.short_code}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border border-outline rounded-md overflow-hidden">
              <div className="px-4 py-3 bg-surface-subtle border-b border-outline text-[14px] font-semibold">
                Unit Conversion Hierarchy
              </div>
              <div className="p-4 flex flex-col gap-2.5 text-[13px]">
                <div className="p-3 rounded border border-outline bg-surface-subtle flex justify-between">
                  <span className="font-medium">1 {baseUnit?.name ?? 'Unit'}</span>
                  <span className="font-mono text-secondary-text">Canonical Base (1x)</span>
                </div>
                {(product.product_units ?? []).map((pu) => {
                  const u = unwrap(pu.units);
                  return (
                    <div
                      key={pu.unit_id}
                      className="p-3 rounded border border-outline flex justify-between"
                    >
                      <span className="font-medium">
                        1 {u?.name ?? 'Pack'} ({u?.short_code})
                      </span>
                      <span className="font-mono tabular-nums text-on-surface">
                        = {Number(pu.conversion_factor)} {baseUnit?.short_code}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {(activeTab === 'warehouses' || activeTab === 'batches') && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">
                    Warehouse
                  </th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Batch</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Expiry Date
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    On Hand (Base)
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    WAC
                  </th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Valuation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {balances.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[13px] text-secondary-text">
                      No stock balances recorded yet for this product.
                    </td>
                  </tr>
                ) : (
                  balances.map((b) => {
                    const wh = unwrap(b.warehouses);
                    const batch = unwrap(b.product_batches);
                    const qty = Number(b.quantity_on_hand ?? 0);
                    const wac = Number(b.weighted_avg_cost ?? 0);
                    return (
                      <tr key={b.id}>
                        <td className="px-4 py-3 text-[13px] text-on-surface">
                          {wh?.name} ({wh?.code})
                        </td>
                        <td className="px-3 py-3 font-mono text-[12px] text-on-surface">
                          {batch?.batch_number ?? 'DEFAULT'}
                        </td>
                        <td className="px-3 py-3 text-[13px] text-secondary-text tabular-nums">
                          {formatDate(batch?.expiry_date)}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] font-medium tabular-nums">
                          {qty.toLocaleString('en-IN')} {baseUnit?.short_code}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] tabular-nums">
                          {formatBDT(wac)}
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] font-medium tabular-nums">
                          {formatBDT(qty * wac)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'movements' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">Date</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Type</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Warehouse
                  </th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Batch</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Reference
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Qty (Base)
                  </th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Total Cost
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[13px] text-secondary-text">
                      No movements recorded yet.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const wh = unwrap(m.warehouses);
                    const batch = unwrap(m.product_batches);
                    const qty = Number(m.quantity_base);
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-3 text-[13px] text-secondary-text tabular-nums">
                          {formatDate(m.occurred_at)}
                        </td>
                        <td className="px-3 py-3 font-mono text-[12px] text-on-surface">
                          {m.movement_type}
                        </td>
                        <td className="px-3 py-3 text-[13px] text-on-surface">{wh?.name ?? '—'}</td>
                        <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                          {batch?.batch_number ?? '—'}
                        </td>
                        <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                          {m.reference_number ?? '—'}
                        </td>
                        <td
                          className={`px-3 py-3 text-right text-[13px] font-medium tabular-nums ${
                            qty > 0 ? 'text-success' : 'text-error'
                          }`}
                        >
                          {qty > 0 ? `+${qty.toLocaleString('en-IN')}` : qty.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] tabular-nums">
                          {formatBDT(m.total_cost)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <StockOperationModal
          open={modalOpen}
          initialMode={modalMode}
          initialProductId={product.id}
          products={[product]}
          warehouses={warehouses}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
