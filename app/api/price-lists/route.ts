import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { upsertPriceListSchema } from '@/lib/validations/sales';
import { listPriceLists } from '@/repositories/customers.repository';
import { upsertPriceList } from '@/services/customers.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('customers:view', request.headers.get('x-organization-id'));
    const items = await listPriceLists(ctx.supabase, ctx.organization.id);
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('customers:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = upsertPriceListSchema.parse(body);
    const result = await upsertPriceList(ctx.supabase, ctx.organization.id, ctx.user.id, parsed);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
