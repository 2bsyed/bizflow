import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { receiveStockSchema } from '@/lib/validations/inventory';
import { receiveInventoryStock } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:receive', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = receiveStockSchema.parse(body);
    const result = await receiveInventoryStock(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
