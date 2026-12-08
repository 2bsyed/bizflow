import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { returnStockSchema } from '@/lib/validations/inventory';
import { returnInventoryStock } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = returnStockSchema.parse(body);
    const perm = parsed.return_kind === 'PURCHASE_RETURN' ? 'purchases:manage' : 'sales:manage';
    const ctx = await requireApiPermission(perm, request.headers.get('x-organization-id'));
    const result = await returnInventoryStock(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
