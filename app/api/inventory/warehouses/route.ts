import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { createWarehouseSchema } from '@/lib/validations/inventory';
import { listWarehouses } from '@/repositories/inventory.repository';
import { createWarehouse } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:view', request.headers.get('x-organization-id'));
    const warehouses = await listWarehouses(ctx.supabase, ctx.organization.id);
    return NextResponse.json({ warehouses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:adjust', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createWarehouseSchema.parse(body);
    const warehouse = await createWarehouse(ctx.supabase, ctx.organization.id, ctx.user.id, parsed);
    return NextResponse.json({ warehouse }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
