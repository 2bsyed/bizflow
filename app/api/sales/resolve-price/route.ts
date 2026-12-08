import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { resolveCustomerUnitPrice } from '@/services/sales.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('sales:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const customerId = sp.get('customerId');
    const productId = sp.get('productId');
    const unitId = sp.get('unitId');
    if (!customerId || !productId || !unitId) {
      return NextResponse.json({ error: 'customerId, productId, and unitId are required' }, { status: 400 });
    }
    const unitPrice = await resolveCustomerUnitPrice(ctx.supabase, ctx.organization.id, customerId, productId, unitId);
    return NextResponse.json({ unitPrice });
  } catch (error) {
    return handleApiError(error);
  }
}
