import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { getSalesInvoiceDetail } from '@/repositories/sales.repository';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ctx = await requireApiPermission('sales:view', request.headers.get('x-organization-id'));
    const detail = await getSalesInvoiceDetail(ctx.supabase, ctx.organization.id, id);
    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
