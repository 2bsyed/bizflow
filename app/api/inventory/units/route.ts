import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { createUnitSchema } from '@/lib/validations/inventory';
import { listUnits } from '@/repositories/inventory.repository';
import { createUnit } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:view', request.headers.get('x-organization-id'));
    const units = await listUnits(ctx.supabase, ctx.organization.id);
    return NextResponse.json({ units });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createUnitSchema.parse(body);
    const unit = await createUnit(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
