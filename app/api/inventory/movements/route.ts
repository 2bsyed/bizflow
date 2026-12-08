import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { listStockMovements } from '@/repositories/inventory.repository';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const result = await listStockMovements(ctx.supabase, {
      organizationId: ctx.organization.id,
      warehouseId: sp.get('warehouseId') ?? undefined,
      productId: sp.get('productId') ?? undefined,
      movementType: sp.get('movementType') ?? undefined,
      page: Number(sp.get('page') ?? 1),
      pageSize: Number(sp.get('pageSize') ?? 30),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
