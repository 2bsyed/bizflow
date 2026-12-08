import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { getCustomerStatementData } from '@/repositories/customers.repository';

function escapeCsv(value: string | number): string {
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ctx = await requireApiPermission('customers:view', request.headers.get('x-organization-id'));
    const statement = await getCustomerStatementData(ctx.supabase, ctx.organization.id, id);

    const format = request.nextUrl.searchParams.get('format');
    if (format === 'csv') {
      const header = ['Date', 'Type', 'Reference', 'Description', 'Debit (BDT)', 'Credit (BDT)', 'Running Balance (BDT)'].join(',');
      const lines = statement.ledger.map((row) =>
        [
          escapeCsv(row.date),
          escapeCsv(row.entryType),
          escapeCsv(row.reference),
          escapeCsv(row.description),
          row.debit.toFixed(2),
          row.credit.toFixed(2),
          row.runningBalance.toFixed(2),
        ].join(','),
      );
      const csv = [header, ...lines].join('\n');
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="statement-${statement.customer.code}.csv"`,
        },
      });
    }

    return NextResponse.json(statement);
  } catch (error) {
    return handleApiError(error);
  }
}
