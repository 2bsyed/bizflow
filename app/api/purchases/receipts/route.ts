import { NextResponse, type NextRequest } from 'next/server';
import { AuthorizationError, getApiOrgContext } from '@/lib/auth/context';
import { hasRolePermission } from '@/lib/permissions/rbac';
import { handleApiError } from '@/lib/utils/api-response';
import { confirmGoodsReceiptSchema } from '@/lib/validations/purchases';
import { listGoodsReceipts } from '@/repositories/purchases.repository';
import { confirmGoodsReceiptRecord } from '@/services/purchases.service';

export async function GET() {
  try {
    const ctx = await getApiOrgContext();
    if (!hasRolePermission(ctx.roleCode, 'purchases:view') && !hasRolePermission(ctx.roleCode, 'inventory:view')) {
      throw new AuthorizationError('Missing permission to view goods receipts', 403);
    }
    const result = await listGoodsReceipts(ctx.supabase, ctx.organization.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await getApiOrgContext();
    if (
      !hasRolePermission(ctx.roleCode, 'inventory:receive') &&
      !hasRolePermission(ctx.roleCode, 'purchases:manage')
    ) {
      throw new AuthorizationError('Missing permission: inventory:receive or purchases:manage', 403);
    }
    const body = await request.json();
    const parsed = confirmGoodsReceiptSchema.parse(body);
    const result = await confirmGoodsReceiptRecord(ctx.supabase, ctx.organization.id, parsed);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
