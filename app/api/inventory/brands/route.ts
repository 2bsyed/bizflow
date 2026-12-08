import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { createBrandSchema } from '@/lib/validations/inventory';
import { listBrands } from '@/repositories/inventory.repository';
import { createBrand } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:view', request.headers.get('x-organization-id'));
    const brands = await listBrands(ctx.supabase, ctx.organization.id);
    return NextResponse.json({ brands });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createBrandSchema.parse(body);
    const brand = await createBrand(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ brand }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
