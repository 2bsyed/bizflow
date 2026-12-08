import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { createCustomerSchema } from '@/lib/validations/sales';
import { listCustomers } from '@/repositories/customers.repository';
import { createCustomer } from '@/services/customers.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('customers:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const result = await listCustomers(ctx.supabase, {
      organizationId: ctx.organization.id,
      search: sp.get('search') ?? undefined,
      territory: sp.get('territory') ?? undefined,
      activeOnly: sp.get('activeOnly') === 'true',
      page: Number(sp.get('page') ?? 1),
      pageSize: Number(sp.get('pageSize') ?? 50),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('customers:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createCustomerSchema.parse(body);
    const customer = await createCustomer(ctx.supabase, ctx.organization.id, ctx.user.id, parsed);
    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
