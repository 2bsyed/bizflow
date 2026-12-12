import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { getReportsDataset } from '@/repositories/reports.repository';

function toCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(toCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(toCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\n')}`;
}

function defaultDateRange(): { fromDate: string; toDate: string } {
  const now = new Date();
  const toDate = now.toISOString().slice(0, 10);
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const fromDate = start.toISOString().slice(0, 10);
  return { fromDate, toDate };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('reports:view');
    const sp = request.nextUrl.searchParams;
    const defaults = defaultDateRange();
    const fromDate = sp.get('from') || defaults.fromDate;
    const toDate = sp.get('to') || defaults.toDate;
    const warehouseId = sp.get('warehouseId') || undefined;
    const format = sp.get('format') || 'json';
    const section = sp.get('section') || 'sales';

    const dataset = await getReportsDataset(ctx.supabase, {
      organizationId: ctx.organization.id,
      fromDate,
      toDate,
      warehouseId,
    });

    if (format === 'csv') {
      let csv = '';
      const filename = `bizflow-${section}-${fromDate}-to-${toDate}.csv`;

      if (section === 'sales') {
        csv = buildCsv(
          ['Invoice Number', 'Date', 'Customer', 'Warehouse', 'Total (BDT)', 'Paid (BDT)', 'COGS (BDT)', 'Status'],
          dataset.salesRows.map((r) => [
            r.invoiceNumber,
            r.invoiceDate,
            r.customerName,
            r.warehouseName,
            r.totalAmount,
            r.paidAmount,
            r.cogsTotal,
            r.status,
          ]),
        );
      } else if (section === 'purchases') {
        csv = buildCsv(
          ['Bill Number', 'Supplier Ref', 'Date', 'Supplier', 'Total (BDT)', 'Paid (BDT)', 'Status'],
          dataset.purchaseRows.map((r) => [
            r.invoiceNumber,
            r.supplierRef ?? '',
            r.invoiceDate,
            r.supplierName,
            r.totalAmount,
            r.paidAmount,
            r.status,
          ]),
        );
      } else if (section === 'inventory') {
        csv = buildCsv(
          ['SKU', 'Product', 'Warehouse', 'Batch', 'Expiry', 'On Hand (Base)', 'WAC (BDT)', 'Valuation (BDT)'],
          dataset.inventoryItems.map((r) => [
            r.sku,
            r.productName,
            r.warehouseCode,
            r.batchNumber ?? '',
            r.expiryDate ?? '',
            r.quantityOnHand,
            r.weightedAvgCost,
            r.valuation,
          ]),
        );
      } else if (section === 'collections') {
        csv = buildCsv(
          ['Receipt Number', 'Date', 'Customer', 'Method', 'Reference', 'Amount (BDT)', 'Allocated (BDT)'],
          dataset.collectionRows.map((r) => [
            r.paymentNumber,
            r.paymentDate,
            r.customerName,
            r.paymentMethod,
            r.referenceNumber ?? '',
            r.amount,
            r.allocatedAmount,
          ]),
        );
      } else if (section === 'receivables') {
        csv = buildCsv(
          ['Customer Code', 'Customer Name', 'Territory', 'Credit Limit (BDT)', 'Outstanding (BDT)'],
          dataset.debtorCustomers.map((c) => [
            c.code,
            c.name,
            c.territory ?? '',
            Number(c.credit_limit ?? 0),
            Number(c.outstanding_balance ?? 0),
          ]),
        );
      } else if (section === 'payables') {
        csv = buildCsv(
          ['Supplier Code', 'Supplier Name', 'Phone', 'Terms (Days)', 'Outstanding Payable (BDT)'],
          dataset.creditorSuppliers.map((s) => [
            s.code,
            s.name,
            s.phone ?? '',
            Number(s.payment_terms_days ?? 0),
            Number(s.outstanding_balance ?? 0),
          ]),
        );
      } else {
        csv = buildCsv(
          ['Metric', 'Amount (BDT)'],
          [
            ['Gross Sales', dataset.kpis.grossSales],
            ['Sales Returns', dataset.kpis.salesReturnsTotal],
            ['Net Sales', dataset.kpis.netSales],
            ['Cost of Goods Sold (COGS)', dataset.kpis.totalCogs],
            ['Gross Profit', dataset.kpis.grossProfit],
            ['Approved Operating Expenses', dataset.kpis.operatingExpensesTotal],
            ['Net Operating Result', dataset.kpis.netOperatingEstimate],
          ],
        );
      }

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    return NextResponse.json(dataset);
  } catch (error) {
    return handleApiError(error);
  }
}
