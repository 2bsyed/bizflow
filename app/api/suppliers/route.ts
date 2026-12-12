import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { createSupplierSchema } from '@/lib/validations/purchases';
import { listSuppliers } from '@/repositories/suppliers.repository';
import { createSupplierRecord } from '@/services/suppliers.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('suppliers:view');
    const sp = request.nextUrl.searchParams;
    const result = await listSuppliers(ctx.supabase, {
      organizationId: ctx.organization.id,
      search: sp.get('search') ?? undefined,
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
    const ctx = await requireApiPermission('suppliers:manage');
    const body = await request.json();
    const parsed = createSupplierSchema.parse(body);
    const supplier = await createSupplierRecord(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      parsed,
    );
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
