import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { allocatePaymentSchema } from '@/lib/validations/sales';
import { allocateUnallocatedPayment } from '@/services/collections.service';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('collections:record', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = allocatePaymentSchema.parse(body);
    const result = await allocateUnallocatedPayment(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
