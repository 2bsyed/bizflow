'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, Download, Filter } from 'lucide-react';
import { formatBDT, formatDate } from '@/lib/utils/format';

type ReportTab =
  | 'profitability'
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'receivables'
  | 'payables'
  | 'collections'
  | 'expenses';

interface ReportsDataset {
  filter: { fromDate: string; toDate: string; warehouseId: string };
  warehouses: Array<{ id: string; code: string; name: string }>;
  kpis: {
    grossSales: number;
    salesReturnsTotal: number;
    netSales: number;
    totalCogs: number;
    grossProfit: number;
    grossMarginPct: number;
    grossPurchases: number;
    purchaseReturnsTotal: number;
    netPurchases: number;
    inventoryValuation: number;
    totalUnitsOnHand: number;
    collectionsTotal: number;
    operatingExpensesTotal: number;
    netOperatingEstimate: number;
    totalReceivables: number;
    totalPayables: number;
  };
  salesRows: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    customerName: string;
    warehouseName: string;
    totalAmount: number;
    paidAmount: number;
    cogsTotal: number;
    status: string;
  }>;
  purchaseRows: Array<{
    id: string;
    invoiceNumber: string;
    supplierRef: string | null;
    invoiceDate: string;
    supplierName: string;
    totalAmount: number;
    paidAmount: number;
    status: string;
  }>;
  inventoryItems: Array<{
    id: string;
    sku: string;
    productName: string;
    warehouseCode: string;
    warehouseName: string;
    batchNumber: string | null;
    expiryDate: string | null;
    quantityOnHand: number;
    weightedAvgCost: number;
    valuation: number;
  }>;
  customerAgeing: {
    current: number;
    days1to30: number;
    days31to60: number;
    days61to90: number;
    days90Plus: number;
    totalOutstanding: number;
  };
  debtorCustomers: Array<{
    id: string;
    code: string;
    name: string;
    territory: string | null;
    credit_limit: number;
    outstanding_balance: number;
  }>;
  supplierAgeing: {
    current: number;
    days1to30: number;
    days31to60: number;
    days61to90: number;
    days90Plus: number;
    totalOutstanding: number;
  };
  creditorSuppliers: Array<{
    id: string;
    code: string;
    name: string;
    phone: string | null;
    payment_terms_days: number;
    outstanding_balance: number;
  }>;
  collectionRows: Array<{
    id: string;
    paymentNumber: string;
    paymentDate: string;
    customerName: string;
    paymentMethod: string;
    referenceNumber: string | null;
    amount: number;
    allocatedAmount: number;
  }>;
  expenseRows: Array<{
    id: string;
    expense_number: string;
    category: string;
    amount: number;
    payment_method: string;
    expense_date: string;
    description: string | null;
  }>;
}

const REPORT_TABS: Array<{ id: ReportTab; label: string; csvSection: string }> = [
  { id: 'profitability', label: 'Gross Profit & P&L', csvSection: 'profitability' },
  { id: 'sales', label: 'Sales', csvSection: 'sales' },
  { id: 'purchases', label: 'Purchases', csvSection: 'purchases' },
  { id: 'inventory', label: 'Stock Valuation', csvSection: 'inventory' },
  { id: 'receivables', label: 'Customer Ageing', csvSection: 'receivables' },
  { id: 'payables', label: 'Supplier Payables', csvSection: 'payables' },
  { id: 'collections', label: 'Collections', csvSection: 'collections' },
  { id: 'expenses', label: 'Expenses', csvSection: 'profitability' },
];

export function ReportsClient({ dataset }: { dataset: ReportsDataset }) {
  const router = useRouter();
  const [tab, setTab] = useState<ReportTab>('profitability');
  const [fromDate, setFromDate] = useState(dataset.filter.fromDate);
  const [toDate, setToDate] = useState(dataset.filter.toDate);
  const [warehouseId, setWarehouseId] = useState(dataset.filter.warehouseId);

  const activeTabMeta = REPORT_TABS.find((t) => t.id === tab) ?? REPORT_TABS[0]!;

  const applyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams({ from: fromDate, to: toDate });
    if (warehouseId) qs.set('warehouseId', warehouseId);
    router.push(`/reports?${qs.toString()}`);
  };

  const exportUrl = `/api/reports?format=csv&section=${activeTabMeta.csvSection}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}${warehouseId ? `&warehouseId=${encodeURIComponent(warehouseId)}` : ''}`;

  const { kpis } = dataset;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-on-surface">
            Financial &amp; Operational Reports
          </h1>
          <p className="text-[13px] text-secondary-text mt-0.5">
            Real database-backed analytics distinguishing gross sales, net sales, COGS, gross profit, stock valuation, and ageing.
          </p>
        </div>

        <a
          href={exportUrl}
          className="h-9 px-3.5 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-1.5 self-start lg:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export {activeTabMeta.label} CSV</span>
        </a>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={applyFilter}
        className="rounded-lg border border-outline bg-surface p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="rep-from" className="text-[11px] font-medium text-secondary-text">
            From Date
          </label>
          <input
            id="rep-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[12px]"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="rep-to" className="text-[11px] font-medium text-secondary-text">
            To Date
          </label>
          <input
            id="rep-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[12px]"
          />
        </div>
        <div className="flex flex-col gap-1 min-w-[180px]">
          <label htmlFor="rep-wh" className="text-[11px] font-medium text-secondary-text">
            Warehouse Scope
          </label>
          <select
            id="rep-wh"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="h-9 px-3 rounded border border-outline bg-surface text-[12px]"
          >
            <option value="">All Warehouses</option>
            {dataset.warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} · {w.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="h-9 px-4 rounded border border-outline bg-surface-subtle hover:bg-surface text-[12px] font-medium text-on-surface inline-flex items-center gap-1.5"
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Apply Filters</span>
        </button>
      </form>

      {/* Top Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Net Sales ({dataset.salesRows.length} inv)</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(kpis.netSales)}
          </p>
          <p className="text-[11px] text-secondary-text mt-1 font-mono">
            Gross {formatBDT(kpis.grossSales)} · Returns {formatBDT(kpis.salesReturnsTotal)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Gross Profit</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-success mt-1">
            {formatBDT(kpis.grossProfit)}
          </p>
          <p className="text-[11px] text-secondary-text mt-1 font-mono">
            Margin {kpis.grossMarginPct}% · COGS {formatBDT(kpis.totalCogs)}
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Inventory Valuation (WAC)</p>
          <p className="text-[22px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            {formatBDT(kpis.inventoryValuation)}
          </p>
          <p className="text-[11px] text-secondary-text mt-1 font-mono">
            {kpis.totalUnitsOnHand.toLocaleString()} base units
          </p>
        </div>
        <div className="rounded-lg border border-outline bg-surface p-5">
          <p className="text-[12px] text-secondary-text">Receivables / Payables</p>
          <p className="text-[18px] font-semibold font-mono tabular-nums text-on-surface mt-1">
            AR {formatBDT(kpis.totalReceivables)}
          </p>
          <p className="text-[11px] text-secondary-text mt-1 font-mono">
            AP {formatBDT(kpis.totalPayables)} · Coll {formatBDT(kpis.collectionsTotal)}
          </p>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-outline pb-3">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded text-[12px] font-medium border transition-colors ${
              tab === t.id
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface text-secondary-text border-outline hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content Panels */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        {tab === 'profitability' && (
          <div className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-on-surface" />
              <h2 className="text-[15px] font-semibold text-on-surface">
                Management Gross Profit &amp; Margin Summary
              </h2>
            </div>
            <p className="text-[12px] text-secondary-text mb-4">
              Operational management figures based on invoiced revenue, returned credit notes, WAC cost of goods dispatched, and approved operating expenses (non-statutory).
            </p>
            <div className="border border-outline rounded-md divide-y divide-outline text-[13px]">
              <div className="px-4 py-3 flex justify-between">
                <span>Gross Sales Invoiced</span>
                <span className="font-mono tabular-nums">{formatBDT(kpis.grossSales)}</span>
              </div>
              <div className="px-4 py-3 flex justify-between text-secondary-text">
                <span>Less: Sales Returns</span>
                <span className="font-mono tabular-nums">({formatBDT(kpis.salesReturnsTotal)})</span>
              </div>
              <div className="px-4 py-3 flex justify-between font-medium bg-surface-subtle">
                <span>Net Sales Revenue</span>
                <span className="font-mono tabular-nums">{formatBDT(kpis.netSales)}</span>
              </div>
              <div className="px-4 py-3 flex justify-between text-secondary-text">
                <span>Less: Cost of Goods Sold (COGS)</span>
                <span className="font-mono tabular-nums">({formatBDT(kpis.totalCogs)})</span>
              </div>
              <div className="px-4 py-3 flex justify-between font-semibold bg-surface-subtle">
                <span>Gross Profit ({kpis.grossMarginPct}%)</span>
                <span className="font-mono tabular-nums text-success">{formatBDT(kpis.grossProfit)}</span>
              </div>
              <div className="px-4 py-3 flex justify-between text-secondary-text">
                <span>Less: Approved Operating Expenses</span>
                <span className="font-mono tabular-nums">
                  ({formatBDT(kpis.operatingExpensesTotal)})
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between font-semibold">
                <span>Net Operational Surplus (Excl. Tax/Statutory)</span>
                <span className="font-mono tabular-nums">{formatBDT(kpis.netOperatingEstimate)}</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'sales' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Invoice #</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Customer</th>
                  <th className="py-2.5 px-4 font-medium">Warehouse</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                  <th className="py-2.5 px-4 font-medium text-right">COGS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {dataset.salesRows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-subtle/60">
                    <td className="py-2.5 px-4 font-mono text-[12px] font-medium">
                      {row.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                      {formatDate(row.invoiceDate)}
                    </td>
                    <td className="py-2.5 px-4">{row.customerName}</td>
                    <td className="py-2.5 px-4 text-secondary-text">{row.warehouseName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                      {formatBDT(row.totalAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-success">
                      {formatBDT(row.paidAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-secondary-text">
                      {formatBDT(row.cogsTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'purchases' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Bill #</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {dataset.purchaseRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-secondary-text">
                      No purchase invoices found in this date range.
                    </td>
                  </tr>
                ) : (
                  dataset.purchaseRows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-4 font-mono text-[12px] font-medium">
                        {row.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(row.invoiceDate)}
                      </td>
                      <td className="py-2.5 px-4">{row.supplierName}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px]">{row.status}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatBDT(row.totalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-success">
                        {formatBDT(row.paidAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'inventory' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">SKU</th>
                  <th className="py-2.5 px-4 font-medium">Product</th>
                  <th className="py-2.5 px-4 font-medium">Warehouse</th>
                  <th className="py-2.5 px-4 font-medium">Batch / Expiry</th>
                  <th className="py-2.5 px-4 font-medium text-right">Base Qty</th>
                  <th className="py-2.5 px-4 font-medium text-right">WAC / Unit</th>
                  <th className="py-2.5 px-4 font-medium text-right">Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {dataset.inventoryItems.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                      {row.sku}
                    </td>
                    <td className="py-2.5 px-4 font-medium">{row.productName}</td>
                    <td className="py-2.5 px-4 font-mono text-[12px]">{row.warehouseCode}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-secondary-text">
                      {row.batchNumber ?? 'Unbatched'}
                      {row.expiryDate ? ` · Exp ${row.expiryDate}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {row.quantityOnHand.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-secondary-text">
                      {formatBDT(row.weightedAvgCost)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(row.valuation)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'receivables' && (
          <div className="p-5 flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                ['Current', dataset.customerAgeing.current],
                ['1–30 Days', dataset.customerAgeing.days1to30],
                ['31–60 Days', dataset.customerAgeing.days31to60],
                ['61–90 Days', dataset.customerAgeing.days61to90],
                ['90+ Days', dataset.customerAgeing.days90Plus],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-3 rounded border border-outline bg-surface-subtle">
                  <p className="text-[11px] text-secondary-text">{label}</p>
                  <p className="font-mono tabular-nums text-[15px] font-semibold mt-1">
                    {formatBDT(Number(val))}
                  </p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto border border-outline rounded">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                    <th className="py-2 px-4 font-medium">Code</th>
                    <th className="py-2 px-4 font-medium">Customer</th>
                    <th className="py-2 px-4 font-medium">Territory</th>
                    <th className="py-2 px-4 font-medium text-right">Credit Limit</th>
                    <th className="py-2 px-4 font-medium text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {dataset.debtorCustomers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">{c.code}</td>
                      <td className="py-2.5 px-4 font-medium">{c.name}</td>
                      <td className="py-2.5 px-4 text-secondary-text">{c.territory || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatBDT(Number(c.credit_limit ?? 0))}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatBDT(Number(c.outstanding_balance ?? 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'payables' && (
          <div className="p-5 flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                ['Current', dataset.supplierAgeing.current],
                ['1–30 Days', dataset.supplierAgeing.days1to30],
                ['31–60 Days', dataset.supplierAgeing.days31to60],
                ['61–90 Days', dataset.supplierAgeing.days61to90],
                ['90+ Days', dataset.supplierAgeing.days90Plus],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-3 rounded border border-outline bg-surface-subtle">
                  <p className="text-[11px] text-secondary-text">{label}</p>
                  <p className="font-mono tabular-nums text-[15px] font-semibold mt-1">
                    {formatBDT(Number(val))}
                  </p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto border border-outline rounded">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                    <th className="py-2 px-4 font-medium">Code</th>
                    <th className="py-2 px-4 font-medium">Supplier</th>
                    <th className="py-2 px-4 font-medium">Terms</th>
                    <th className="py-2 px-4 font-medium text-right">Outstanding Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {dataset.creditorSuppliers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-secondary-text">
                        No open supplier balances right now.
                      </td>
                    </tr>
                  ) : (
                    dataset.creditorSuppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-mono text-[12px]">{s.code}</td>
                        <td className="py-2.5 px-4 font-medium">{s.name}</td>
                        <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                          Net {s.payment_terms_days}d
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatBDT(Number(s.outstanding_balance ?? 0))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'collections' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Receipt #</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Customer</th>
                  <th className="py-2.5 px-4 font-medium">Method / Ref</th>
                  <th className="py-2.5 px-4 font-medium text-right">Collected</th>
                  <th className="py-2.5 px-4 font-medium text-right">Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {dataset.collectionRows.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-mono text-[12px] font-medium">{c.paymentNumber}</td>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                      {formatDate(c.paymentDate)}
                    </td>
                    <td className="py-2.5 px-4">{c.customerName}</td>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                      {c.paymentMethod}
                      {c.referenceNumber ? ` · ${c.referenceNumber}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-success font-medium">
                      {formatBDT(c.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatBDT(c.allocatedAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'expenses' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-outline bg-surface-subtle text-[12px] text-secondary-text">
                  <th className="py-2.5 px-4 font-medium">Expense #</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Method</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {dataset.expenseRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-secondary-text">
                      No approved operating expenses recorded in this period.
                    </td>
                  </tr>
                ) : (
                  dataset.expenseRows.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-2.5 px-4 font-mono text-[12px] font-medium">
                        {exp.expense_number}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                        {formatDate(exp.expense_date)}
                      </td>
                      <td className="py-2.5 px-4">{exp.category}</td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-secondary-text">
                        {exp.payment_method}
                      </td>
                      <td className="py-2.5 px-4 text-secondary-text">{exp.description || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                        {formatBDT(Number(exp.amount))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
