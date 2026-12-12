import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { recordSupplierPaymentSchema } from '@/lib/validations/purchases';
import { getSupplierPayablesOverview } from '@/repositories/suppliers.repository';
import { recordSupplierPaymentRecord } from '@/services/suppliers.service';

export async function GET() {
  try {
    const ctx = await requireApiPermission('suppliers:view');
    const data = await getSupplierPayablesOverview(ctx.supabase, ctx.organization.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('payments:manage');
    const body = await request.json();
    const parsed = recordSupplierPaymentSchema.parse(body);
    const result = await recordSupplierPaymentRecord(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
