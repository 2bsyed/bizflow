import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { dispatchDeliverySchema } from '@/lib/validations/sales';
import { listDeliveries } from '@/repositories/sales.repository';
import { dispatchSalesDelivery } from '@/services/sales.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('sales:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const result = await listDeliveries(ctx.supabase, {
      organizationId: ctx.organization.id,
      status: sp.get('status') ?? undefined,
      customerId: sp.get('customerId') ?? undefined,
      page: Number(sp.get('page') ?? 1),
      pageSize: Number(sp.get('pageSize') ?? 25),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('sales:manage', request.headers.get('x-organization-id')).catch(
      () => requireApiPermission('inventory:dispatch', request.headers.get('x-organization-id')),
    );
    const body = await request.json();
    const parsed = dispatchDeliverySchema.parse(body);
    if (parsed.allow_negative_override) {
      await requireApiPermission('inventory:override_negative', ctx.organization.id);
    }
    const result = await dispatchSalesDelivery(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
