'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Search, Tag, X } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';
import { formatBDT } from '@/lib/utils/format';

interface UnitOption {
  id: string;
  name: string;
  short_code: string;
  is_base: boolean;
}

interface ProductRow {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  purchase_price: number;
  selling_price: number;
  reorder_threshold: number;
  track_batches: boolean;
  track_expiry: boolean;
  is_active: boolean;
  base_unit_id: string;
  brands?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  product_categories?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  base_unit?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }> | null;
  product_units?: Array<{
    unit_id: string;
    conversion_factor: number;
    units?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }>;
  }>;
}

interface ProductsClientProps {
  initialProducts: ProductRow[];
  total: number;
  categories: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
  units: UnitOption[];
  openCreateInitially?: boolean;
}

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function ProductsClient({
  initialProducts,
  total,
  categories: initialCategories,
  brands: initialBrands,
  units,
  openCreateInitially = false,
}: ProductsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [brands, setBrands] = useState(initialBrands);
  const [search, setSearch] = useState('');
  const [showProductModal, setShowProductModal] = useState(openCreateInitially);
  const [showMetaModal, setShowMetaModal] = useState<'category' | 'brand' | null>(null);
  const [metaName, setMetaName] = useState('');

  const defaultBaseUnit = units.find((u) => u.short_code === 'PCS')?.id ?? units[0]?.id ?? '';
  const defaultPackUnit = units.find((u) => u.short_code === 'CTN')?.id ?? '';

  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [baseUnitId, setBaseUnitId] = useState(defaultBaseUnit);
  const [packUnitId, setPackUnitId] = useState(defaultPackUnit);
  const [packFactor, setPackFactor] = useState('24');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [reorderThreshold, setReorderThreshold] = useState('0');
  const [trackBatches, setTrackBatches] = useState(true);
  const [trackExpiry, setTrackExpiry] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode ?? '').toLowerCase().includes(q)
    );
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const conversions =
        packUnitId && packUnitId !== baseUnitId && Number(packFactor) > 0
          ? [
              {
                unit_id: packUnitId,
                conversion_factor: Number(packFactor),
                is_purchase_unit: true,
                is_selling_unit: true,
              },
            ]
          : [];

      const res = await fetch('/api/inventory/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku,
          barcode,
          name,
          category_id: categoryId || null,
          brand_id: brandId || null,
          base_unit_id: baseUnitId,
          default_purchase_unit_id: packUnitId || baseUnitId,
          default_selling_unit_id: baseUnitId,
          purchase_price: Number(purchasePrice),
          selling_price: Number(sellingPrice),
          reorder_threshold: Number(reorderThreshold),
          track_batches: trackBatches,
          track_expiry: trackExpiry,
          conversions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to create product');

      showToast(`Product ${name} created`, 'success');
      setShowProductModal(false);
      setSku('');
      setBarcode('');
      setName('');
      router.refresh();
      const refreshRes = await fetch('/api/inventory/products?pageSize=50');
      if (refreshRes.ok) {
        const refreshed = await refreshRes.json();
        setProducts(refreshed.items ?? []);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Creation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showMetaModal) return;
    setSubmitting(true);
    try {
      const endpoint =
        showMetaModal === 'category' ? '/api/inventory/categories' : '/api/inventory/brands';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: metaName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to create item');

      if (showMetaModal === 'category') {
        setCategories((prev) => [...prev, data.category]);
      } else {
        setBrands((prev) => [...prev, data.brand]);
      }
      showToast(`${showMetaModal === 'category' ? 'Category' : 'Brand'} added`, 'success');
      setMetaName('');
      setShowMetaModal(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Creation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">Products</h1>
          <p className="text-[13px] text-secondary-text mt-1">
            SKU catalog, packaging unit conversions, pricing, and batch tracking configuration ({total} total).
          </p>
        </div>
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMetaModal('category')}
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Tag className="w-4 h-4 text-secondary-text" />
            <span>Add Category</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMetaModal('brand')}
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Tag className="w-4 h-4 text-secondary-text" />
            <span>Add Brand</span>
          </button>
          <button
            type="button"
            onClick={() => setShowProductModal(true)}
            className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="p-4 border-b border-outline">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, SKU, or barcode..."
              className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-secondary-text">
            No products found. Click &ldquo;Add Product&rdquo; to create your first SKU.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-[12px] font-medium text-secondary-text">Name</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">SKU</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Category / Brand
                  </th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Unit Conversions
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Purchase (Base)
                  </th>
                  <th className="px-3 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Selling (Base)
                  </th>
                  <th className="px-4 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((p) => {
                  const base = unwrap(p.base_unit);
                  const cat = unwrap(p.product_categories);
                  const brand = unwrap(p.brands);
                  const convLabels = (p.product_units ?? []).map((pu) => {
                    const u = unwrap(pu.units);
                    return `1 ${u?.short_code ?? 'PACK'} = ${Number(pu.conversion_factor)} ${base?.short_code ?? 'BASE'}`;
                  });

                  return (
                    <tr key={p.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/inventory/products/${p.id}`}
                          className="text-[13px] font-medium text-on-surface hover:underline"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-secondary-text">
                        {p.sku}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-secondary-text">
                        {[cat?.name, brand?.name].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[12px] text-on-surface">
                        {convLabels.length > 0 ? convLabels.join(', ') : `Base: ${base?.short_code ?? 'PCS'}`}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] tabular-nums text-on-surface">
                        {formatBDT(p.purchase_price)}
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] tabular-nums font-medium text-on-surface">
                        {formatBDT(p.selling_price)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={
                            p.is_active
                              ? 'px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium'
                              : 'px-2 py-0.5 rounded-full bg-surface-subtle text-secondary-text text-[11px] font-medium'
                          }
                        >
                          {p.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Product Modal */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-outline rounded-lg w-full max-w-2xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-on-surface">Create Product SKU</h2>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1.5 rounded hover:bg-surface-subtle text-secondary-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateProduct}
              className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[75vh] overflow-y-auto"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-name" className="text-[12px] font-medium text-on-surface">
                  Product name
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Fresh Milk 500ml"
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-sku" className="text-[12px] font-medium text-on-surface">
                  SKU
                </label>
                <input
                  id="prod-sku"
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="SKU-MLK-500"
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-cat" className="text-[12px] font-medium text-on-surface">
                  Category
                </label>
                <select
                  id="prod-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-brand" className="text-[12px] font-medium text-on-surface">
                  Brand
                </label>
                <select
                  id="prod-brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                >
                  <option value="">No brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-base" className="text-[12px] font-medium text-on-surface">
                  Canonical base unit
                </label>
                <select
                  id="prod-base"
                  required
                  value={baseUnitId}
                  onChange={(e) => setBaseUnitId(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.short_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-barcode" className="text-[12px] font-medium text-on-surface">
                  Barcode (optional)
                </label>
                <input
                  id="prod-barcode"
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="8941100450128"
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-pack" className="text-[12px] font-medium text-on-surface">
                  Packaging unit (optional)
                </label>
                <select
                  id="prod-pack"
                  value={packUnitId}
                  onChange={(e) => setPackUnitId(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
                >
                  <option value="">None</option>
                  {units
                    .filter((u) => u.id !== baseUnitId)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.short_code})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-factor" className="text-[12px] font-medium text-on-surface">
                  Base units per packaging unit
                </label>
                <input
                  id="prod-factor"
                  type="number"
                  step="any"
                  min="1"
                  disabled={!packUnitId}
                  value={packFactor}
                  onChange={(e) => setPackFactor(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] disabled:opacity-50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-buy" className="text-[12px] font-medium text-on-surface">
                  Purchase price per base unit (BDT)
                </label>
                <input
                  id="prod-buy"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-sell" className="text-[12px] font-medium text-on-surface">
                  Selling price per base unit (BDT)
                </label>
                <input
                  id="prod-sell"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-reorder" className="text-[12px] font-medium text-on-surface">
                  Reorder threshold (base units)
                </label>
                <input
                  id="prod-reorder"
                  type="number"
                  step="any"
                  min="0"
                  value={reorderThreshold}
                  onChange={(e) => setReorderThreshold(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px]"
                />
              </div>

              <div className="flex flex-col justify-end gap-2">
                <label className="flex items-center gap-2 text-[13px] text-on-surface">
                  <input
                    type="checkbox"
                    checked={trackBatches}
                    onChange={(e) => setTrackBatches(e.target.checked)}
                    className="rounded border-outline"
                  />
                  <span>Track batches</span>
                </label>
                <label className="flex items-center gap-2 text-[13px] text-on-surface">
                  <input
                    type="checkbox"
                    checked={trackExpiry}
                    onChange={(e) => setTrackExpiry(e.target.checked)}
                    className="rounded border-outline"
                  />
                  <span>Track expiry dates</span>
                </label>
              </div>

              <div className="sm:col-span-2 pt-3 border-t border-outline flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="h-9 px-4 rounded border border-outline bg-surface text-[13px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save product</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category / Brand Quick Modal */}
      {showMetaModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-outline rounded-lg w-full max-w-sm overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-outline flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-on-surface">
                Add {showMetaModal === 'category' ? 'Category' : 'Brand'}
              </h2>
              <button
                type="button"
                onClick={() => setShowMetaModal(null)}
                className="p-1 text-secondary-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMeta} className="p-5 flex flex-col gap-4">
              <input
                type="text"
                required
                value={metaName}
                onChange={(e) => setMetaName(e.target.value)}
                placeholder={showMetaModal === 'category' ? 'Dairy & Beverages' : 'Aarong Dairy'}
                className="h-9 px-3 rounded border border-outline bg-surface text-[13px]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMetaModal(null)}
                  className="h-9 px-3 rounded border border-outline text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-medium"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
