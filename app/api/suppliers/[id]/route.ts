import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { updateSupplierSchema } from '@/lib/validations/purchases';
import { getSupplierStatementData } from '@/repositories/suppliers.repository';
import { updateSupplierRecord } from '@/services/suppliers.service';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireApiPermission('suppliers:view');
    const { id } = await params;
    const statement = await getSupplierStatementData(ctx.supabase, ctx.organization.id, id);
    return NextResponse.json(statement);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireApiPermission('suppliers:manage');
    const { id } = await params;
    const body = await request.json();
    const parsed = updateSupplierSchema.parse(body);
    const supplier = await updateSupplierRecord(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      id,
      parsed,
    );
    return NextResponse.json({ supplier });
  } catch (error) {
    return handleApiError(error);
  }
}
