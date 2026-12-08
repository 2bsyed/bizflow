import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { updateProductSchema } from '@/lib/validations/inventory';
import { getProductDetails } from '@/repositories/inventory.repository';
import { updateProductWithConversions } from '@/services/inventory.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = await requireApiPermission('products:view', request.headers.get('x-organization-id'));
    const details = await getProductDetails(ctx.supabase, ctx.organization.id, id);
    return NextResponse.json(details);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const ctx = await requireApiPermission('products:manage', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = updateProductSchema.parse(body);
    const product = await updateProductWithConversions(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      id,
      parsed,
    );
    return NextResponse.json({ product });
  } catch (error) {
    return handleApiError(error);
  }
}
