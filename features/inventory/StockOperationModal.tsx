'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';

export type StockOperationKind = 'RECEIVE' | 'DISPATCH' | 'RETURN' | 'TRANSFER' | 'ADJUST';

export interface InventoryProductOption {
  id: string;
  sku: string;
  name: string;
  purchase_price: number;
  base_unit_id: string;
  base_unit?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }>;
  product_units?: Array<{
    unit_id: string;
    conversion_factor: number;
    units?: { id: string; name: string; short_code: string } | Array<{ id: string; name: string; short_code: string }>;
  }>;
}

export interface InventoryWarehouseOption {
  id: string;
  code: string;
  name: string;
  is_default?: boolean;
}

interface StockOperationModalProps {
  open: boolean;
  initialMode: StockOperationKind;
  initialProductId?: string;
  products: InventoryProductOption[];
  warehouses: InventoryWarehouseOption[];
  onClose: () => void;
}

function unwrap<T>(val: T | T[] | undefined | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function StockOperationModal({
  open,
  initialMode,
  initialProductId,
  products,
  warehouses,
  onClose,
}: StockOperationModalProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const defaultWh = warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? '';
  const secondWh = warehouses.find((w) => w.id !== defaultWh)?.id ?? '';
  const defaultProd = initialProductId || products[0]?.id || '';

  const [mode, setMode] = useState<StockOperationKind>(initialMode);
  const [productId, setProductId] = useState(defaultProd);
  const [warehouseId, setWarehouseId] = useState(defaultWh);
  const [toWarehouseId, setToWarehouseId] = useState(secondWh);
  const [unitId, setUnitId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [returnKind, setReturnKind] = useState<'SALES_RETURN' | 'PURCHASE_RETURN'>('SALES_RETURN');
  const [returnCondition, setReturnCondition] = useState<'SALEABLE' | 'DAMAGED'>('SALEABLE');
  const [adjustReason, setAdjustReason] = useState<
    'PHYSICAL_COUNT' | 'DAMAGE' | 'EXPIRY_WRITEOFF' | 'OPENING_STOCK' | 'CORRECTION'
  >('DAMAGE');
  const [adjustDelta, setAdjustDelta] = useState('-1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) ?? products[0],
    [products, productId],
  );

  const availableUnits = useMemo(() => {
    if (!selectedProduct) return [];
    const base = unwrap(selectedProduct.base_unit);
    const list: Array<{ id: string; label: string; factor: number }> = [];
    if (base) {
      list.push({ id: base.id, label: `${base.name} (${base.short_code}) · Base (1x)`, factor: 1 });
    }
    for (const pu of selectedProduct.product_units ?? []) {
      const u = unwrap(pu.units);
      if (u) {
        list.push({
          id: u.id,
          label: `${u.name} (${u.short_code}) · = ${Number(pu.conversion_factor)} base`,
          factor: Number(pu.conversion_factor),
        });
      }
    }
    return list;
  }, [selectedProduct]);

  const effectiveUnitId =
    availableUnits.some((u) => u.id === unitId) ? unitId : (availableUnits[0]?.id ?? '');
  const activeUnit = availableUnits.find((u) => u.id === effectiveUnitId);
  const computedBaseQty = (Number(quantity) || 0) * (activeUnit?.factor ?? 1);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    setSubmitting(true);
    const idempotencyKey = `ui-${mode.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      let endpoint = '/api/inventory/operations/receive';
      let payload: Record<string, unknown> = {};

      if (mode === 'RECEIVE') {
        endpoint = '/api/inventory/operations/receive';
        payload = {
          warehouse_id: warehouseId,
          product_id: selectedProduct.id,
          unit_id: effectiveUnitId,
          quantity: Number(quantity),
          unit_cost: Number(unitCost || selectedProduct.purchase_price * (activeUnit?.factor ?? 1)),
          batch_number: batchNumber || 'DEFAULT',
          expiry_date: expiryDate || null,
          notes,
          idempotency_key: idempotencyKey,
        };
      } else if (mode === 'DISPATCH') {
        endpoint = '/api/inventory/operations/dispatch';
        payload = {
          warehouse_id: warehouseId,
          product_id: selectedProduct.id,
          unit_id: effectiveUnitId,
          quantity: Number(quantity),
          notes,
          idempotency_key: idempotencyKey,
        };
      } else if (mode === 'RETURN') {
        endpoint = '/api/inventory/operations/return';
        payload = {
          warehouse_id: warehouseId,
          product_id: selectedProduct.id,
          unit_id: effectiveUnitId,
          quantity: Number(quantity),
          return_kind: returnKind,
          condition: returnCondition,
          notes,
          idempotency_key: idempotencyKey,
        };
      } else if (mode === 'TRANSFER') {
        endpoint = '/api/inventory/operations/transfer';
        payload = {
          from_warehouse_id: warehouseId,
          to_warehouse_id: toWarehouseId,
          product_id: selectedProduct.id,
          unit_id: effectiveUnitId,
          quantity: Number(quantity),
          notes,
          idempotency_key: idempotencyKey,
        };
      } else if (mode === 'ADJUST') {
        endpoint = '/api/inventory/operations/adjust';
        payload = {
          warehouse_id: warehouseId,
          product_id: selectedProduct.id,
          reason_type: adjustReason,
          delta_quantity_base: Number(adjustDelta),
          notes,
          idempotency_key: idempotencyKey,
        };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Operation failed');
      }

      showToast(`Stock ${mode.toLowerCase()} recorded atomically`, 'success');
      onClose();
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Stock operation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-primary/40 flex items-center justify-center p-4">
      <div className="bg-surface border border-outline rounded-lg w-full max-w-lg overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-on-surface">
              Transactional Stock Operation
            </h2>
            <p className="text-[12px] text-secondary-text">
              Every operation posts an immutable movement ledger entry and audit record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded hover:bg-surface-subtle text-secondary-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-outline flex items-center gap-2 overflow-x-auto">
          {(['RECEIVE', 'DISPATCH', 'RETURN', 'TRANSFER', 'ADJUST'] as StockOperationKind[]).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMode(tab)}
                className={`pb-2.5 px-2 text-[12px] font-medium border-b-2 whitespace-nowrap ${
                  mode === tab
                    ? 'border-primary text-on-surface'
                    : 'border-transparent text-secondary-text hover:text-on-surface'
                }`}
              >
                {tab === 'RECEIVE'
                  ? 'Receive'
                  : tab === 'DISPATCH'
                    ? 'Dispatch'
                    : tab === 'RETURN'
                      ? 'Return'
                      : tab === 'TRANSFER'
                        ? 'Transfer'
                        : 'Adjust / Damage'}
              </button>
            ),
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="op-product" className="text-[12px] font-medium text-on-surface">
              Product
            </label>
            <select
              id="op-product"
              value={selectedProduct?.id ?? ''}
              onChange={(e) => setProductId(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="op-wh" className="text-[12px] font-medium text-on-surface">
                {mode === 'TRANSFER' ? 'Source warehouse' : 'Warehouse'}
              </label>
              <select
                id="op-wh"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>

            {mode === 'TRANSFER' ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-to-wh" className="text-[12px] font-medium text-on-surface">
                  Destination warehouse
                </label>
                <select
                  id="op-to-wh"
                  value={toWarehouseId}
                  onChange={(e) => setToWarehouseId(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                >
                  {warehouses
                    .filter((w) => w.id !== warehouseId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              mode !== 'ADJUST' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="op-unit" className="text-[12px] font-medium text-on-surface">
                    Unit
                  </label>
                  <select
                    id="op-unit"
                    value={effectiveUnitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                  >
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              )
            )}
          </div>

          {mode !== 'ADJUST' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-qty" className="text-[12px] font-medium text-on-surface">
                  Quantity
                </label>
                <input
                  id="op-qty"
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface"
                />
                <span className="text-[11px] text-secondary-text tabular-nums">
                  Canonical: {computedBaseQty.toLocaleString('en-IN')} base units
                </span>
              </div>

              {mode === 'RECEIVE' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="op-cost" className="text-[12px] font-medium text-on-surface">
                    Cost per selected unit (BDT)
                  </label>
                  <input
                    id="op-cost"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    placeholder={String(
                      (selectedProduct?.purchase_price ?? 0) * (activeUnit?.factor ?? 1),
                    )}
                    className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface"
                  />
                </div>
              )}

              {mode === 'TRANSFER' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="op-t-unit" className="text-[12px] font-medium text-on-surface">
                    Unit
                  </label>
                  <select
                    id="op-t-unit"
                    value={effectiveUnitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                  >
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-reason" className="text-[12px] font-medium text-on-surface">
                  Adjustment reason
                </label>
                <select
                  id="op-reason"
                  value={adjustReason}
                  onChange={(e) =>
                    setAdjustReason(
                      e.target.value as
                        | 'PHYSICAL_COUNT'
                        | 'DAMAGE'
                        | 'EXPIRY_WRITEOFF'
                        | 'OPENING_STOCK'
                        | 'CORRECTION',
                    )
                  }
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                >
                  <option value="DAMAGE">Damage write-off (-)</option>
                  <option value="EXPIRY_WRITEOFF">Expiry write-off (-)</option>
                  <option value="PHYSICAL_COUNT">Physical count variance (+/-)</option>
                  <option value="OPENING_STOCK">Opening stock (+)</option>
                  <option value="CORRECTION">Inventory correction (+/-)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-delta" className="text-[12px] font-medium text-on-surface">
                  Delta (base units)
                </label>
                <input
                  id="op-delta"
                  type="number"
                  step="any"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface"
                />
              </div>
            </div>
          )}

          {mode === 'RECEIVE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-batch" className="text-[12px] font-medium text-on-surface">
                  Batch number
                </label>
                <input
                  id="op-batch"
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  placeholder="B-2026-12"
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-expiry" className="text-[12px] font-medium text-on-surface">
                  Expiry date (optional)
                </label>
                <input
                  id="op-expiry"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface"
                />
              </div>
            </div>
          )}

          {mode === 'RETURN' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="op-rkind" className="text-[12px] font-medium text-on-surface">
                  Return type
                </label>
                <select
                  id="op-rkind"
                  value={returnKind}
                  onChange={(e) =>
                    setReturnKind(e.target.value as 'SALES_RETURN' | 'PURCHASE_RETURN')
                  }
                  className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                >
                  <option value="SALES_RETURN">Sales Return (from customer)</option>
                  <option value="PURCHASE_RETURN">Purchase Return (to supplier)</option>
                </select>
              </div>
              {returnKind === 'SALES_RETURN' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="op-cond" className="text-[12px] font-medium text-on-surface">
                    Goods condition
                  </label>
                  <select
                    id="op-cond"
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as 'SALEABLE' | 'DAMAGED')}
                    className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
                  >
                    <option value="SALEABLE">Saleable (restock)</option>
                    <option value="DAMAGED">Damaged (auto write-off)</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="op-notes" className="text-[12px] font-medium text-on-surface">
              Notes / reference
            </label>
            <input
              id="op-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional operational note or reference"
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface"
            />
          </div>

          <div className="pt-3 border-t border-outline flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedProduct || (mode === 'TRANSFER' && !toWarehouseId)}
              className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Confirm {mode.toLowerCase()}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
