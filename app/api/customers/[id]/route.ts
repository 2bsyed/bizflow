import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { updateCustomerSchema } from '@/lib/validations/sales';
import { getCustomerStatementData } from '@/repositories/customers.repository';
import { updateCustomer } from '@/services/customers.service';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ctx = await requireApiPermission('customers:view', request.headers.get('x-organization-id'));
    const data = await getCustomerStatementData(ctx.supabase, ctx.organization.id, id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ctx = await requireApiPermission('customers:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = updateCustomerSchema.parse(body);
    const customer = await updateCustomer(ctx.supabase, ctx.organization.id, ctx.user.id, id, parsed);
    return NextResponse.json({ customer });
  } catch (error) {
    return handleApiError(error);
  }
}
