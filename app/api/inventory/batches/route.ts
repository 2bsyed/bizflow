import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { listBatchesWithStock } from '@/repositories/inventory.repository';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:view', request.headers.get('x-organization-id'));
    const warehouseId = request.nextUrl.searchParams.get('warehouseId') ?? undefined;
    const batches = await listBatchesWithStock(ctx.supabase, ctx.organization.id, warehouseId);
    return NextResponse.json({ batches });
  } catch (error) {
    return handleApiError(error);
  }
}
