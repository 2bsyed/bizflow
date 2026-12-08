import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { createCategorySchema } from '@/lib/validations/inventory';
import { listCategories } from '@/repositories/inventory.repository';
import { createCategory } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:view', request.headers.get('x-organization-id'));
    const categories = await listCategories(ctx.supabase, ctx.organization.id);
    return NextResponse.json({ categories });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('products:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = createCategorySchema.parse(body);
    const category = await createCategory(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
