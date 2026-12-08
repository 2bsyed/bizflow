import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { createProductSchema } from '@/lib/validations/inventory';
import { listProducts } from '@/repositories/inventory.repository';
import { createProductWithConversions } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const result = await listProducts(ctx.supabase, {
      organizationId: ctx.organization.id,
      search: sp.get('search') ?? undefined,
      categoryId: sp.get('categoryId') ?? undefined,
      brandId: sp.get('brandId') ?? undefined,
      page: Number(sp.get('page') ?? 1),
      pageSize: Number(sp.get('pageSize') ?? 25),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createProductSchema.parse(body);
    const product = await createProductWithConversions(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      parsed,
    );
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
