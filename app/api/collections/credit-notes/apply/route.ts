import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { applyCreditNoteSchema } from '@/lib/validations/sales';
import { applyCreditNoteToInvoice } from '@/services/collections.service';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('collections:record', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = applyCreditNoteSchema.parse(body);
    const result = await applyCreditNoteToInvoice(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
