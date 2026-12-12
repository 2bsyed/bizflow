import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { createPurchaseInvoiceSchema } from '@/lib/validations/purchases';
import { listPurchaseInvoices } from '@/repositories/purchases.repository';
import { createPurchaseInvoiceRecord } from '@/services/purchases.service';

export async function GET() {
  try {
    const ctx = await requireApiPermission('purchases:view');
    const result = await listPurchaseInvoices(ctx.supabase, ctx.organization.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('purchases:manage');
    const body = await request.json();
    const parsed = createPurchaseInvoiceSchema.parse(body);
    const result = await createPurchaseInvoiceRecord(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
