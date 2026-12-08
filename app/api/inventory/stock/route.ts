import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { getComputedInventorySummary } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:view', request.headers.get('x-organization-id'));
    const warehouseId = request.nextUrl.searchParams.get('warehouseId') ?? undefined;
    const summary = await getComputedInventorySummary(ctx.supabase, ctx.organization.id, warehouseId);
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
