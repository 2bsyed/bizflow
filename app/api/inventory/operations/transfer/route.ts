import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { transferStockSchema } from '@/lib/validations/inventory';
import { transferInventoryStock } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('inventory:adjust', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = transferStockSchema.parse(body);
    const result = await transferInventoryStock(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
