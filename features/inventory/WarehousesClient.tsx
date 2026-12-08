'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Loader2, Plus, Warehouse, X } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';
import { formatBDT } from '@/lib/utils/format';
import {
  StockOperationModal,
  type InventoryProductOption,
  type InventoryWarehouseOption,
} from '@/features/inventory/StockOperationModal';

interface WarehouseSummaryRow extends InventoryWarehouseOption {
  address: string | null;
  city: string | null;
  manager_name: string | null;
  phone: string | null;
  is_active: boolean;
  totalUnits: number;
  totalValuation: number;
}

export function WarehousesClient({
  warehouses,
  products,
}: {
  warehouses: WarehouseSummaryRow[];
  products: InventoryProductOption[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [showAddModal, setShowAddModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/inventory/warehouses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name, city, address, manager_name: managerName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to create warehouse');
      showToast(`Warehouse ${name} created`, 'success');
      setShowAddModal(false);
      setCode('');
      setName('');
      setCity('');
      setAddress('');
      setManagerName('');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Creation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">Warehouses</h1>
          <p className="text-[13px] text-secondary-text mt-1">
            Manage distributor depots, stock valuation by location, and inter-warehouse transfers.
          </p>
        </div>
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={warehouses.length < 2 || products.length === 0}
            onClick={() => setShowTransferModal(true)}
            className="h-9 px-3.5 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ArrowLeftRight className="w-4 h-4 text-secondary-text" />
            <span>Transfer Stock</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Warehouse</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {warehouses.map((wh) => (
          <article
            key={wh.id}
            className="bg-surface border border-outline rounded-md p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Warehouse className="w-4 h-4 text-on-surface" />
                  <h2 className="text-[15px] font-semibold text-on-surface">{wh.name}</h2>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-subtle border border-outline">
                  {wh.code}
                </span>
              </div>
              <p className="text-[12px] text-secondary-text mt-2">
                {[wh.address, wh.city].filter(Boolean).join(', ') || 'No address configured'}
              </p>
              {wh.manager_name && (
                <p className="text-[12px] text-secondary-text mt-1">Manager: {wh.manager_name}</p>
              )}
            </div>

            <div className="pt-3 border-t border-outline flex items-center justify-between text-[13px]">
              <div>
                <p className="text-[11px] text-secondary-text">Units On Hand</p>
                <p className="font-semibold tabular-nums text-on-surface">
                  {wh.totalUnits.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-secondary-text">Valuation (WAC)</p>
                <p className="font-semibold tabular-nums text-on-surface">
                  {formatBDT(wh.totalValuation)}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-outline rounded-lg w-full max-w-md overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Add Warehouse</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-secondary-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="wh-code" className="text-[12px] font-medium">
                    Code
                  </label>
                  <input
                    id="wh-code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="WH-02"
                    className="h-9 px-3 rounded border border-outline font-mono text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="wh-city" className="text-[12px] font-medium">
                    City
                  </label>
                  <input
                    id="wh-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Gazipur"
                    className="h-9 px-3 rounded border border-outline text-[13px]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="wh-name" className="text-[12px] font-medium">
                  Warehouse name
                </label>
                <input
                  id="wh-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Gazipur Hub"
                  className="h-9 px-3 rounded border border-outline text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="wh-addr" className="text-[12px] font-medium">
                  Address
                </label>
                <input
                  id="wh-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Tongi Industrial Area"
                  className="h-9 px-3 rounded border border-outline text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="wh-mgr" className="text-[12px] font-medium">
                  Manager name
                </label>
                <input
                  id="wh-mgr"
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="h-9 px-3 rounded border border-outline text-[13px]"
                />
              </div>
              <div className="pt-3 border-t border-outline flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-9 px-4 rounded border border-outline text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-medium inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create warehouse</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTransferModal && (
        <StockOperationModal
          open={showTransferModal}
          initialMode="TRANSFER"
          products={products}
          warehouses={warehouses}
          onClose={() => setShowTransferModal(false)}
        />
      )}
    </div>
  );
}
