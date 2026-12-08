import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { getTeamOverview } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const requestedOrgId = request.nextUrl.searchParams.get('organizationId');
    const ctx = await requireApiPermission('team:manage', requestedOrgId);
    const data = await getTeamOverview(ctx.supabase, ctx.organization.id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
