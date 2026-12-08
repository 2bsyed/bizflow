import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { handleApiError } from '@/lib/utils/api-response';
import { recordPaymentSchema } from '@/lib/validations/sales';
import {
  getCollectionsDashboardStats,
  listCustomerPayments,
  listOpenCreditNotes,
} from '@/repositories/collections.repository';
import { recordCustomerPayment } from '@/services/collections.service';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('collections:view', request.headers.get('x-organization-id'));
    const sp = request.nextUrl.searchParams;
    const [payments, openCreditNotes, stats] = await Promise.all([
      listCustomerPayments(ctx.supabase, {
        organizationId: ctx.organization.id,
        customerId: sp.get('customerId') ?? undefined,
        paymentMethod: sp.get('paymentMethod') ?? undefined,
        unallocatedOnly: sp.get('unallocatedOnly') === 'true',
        page: Number(sp.get('page') ?? 1),
        pageSize: Number(sp.get('pageSize') ?? 25),
      }),
      listOpenCreditNotes(ctx.supabase, ctx.organization.id, sp.get('customerId') ?? undefined),
      getCollectionsDashboardStats(ctx.supabase, ctx.organization.id),
    ]);
    return NextResponse.json({ payments, openCreditNotes, stats });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireApiPermission('collections:record', request.headers.get('x-organization-id'));
    const body = await request.json();
    const parsed = recordPaymentSchema.parse(body);
    const result = await recordCustomerPayment(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
