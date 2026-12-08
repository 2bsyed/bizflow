import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { updateMembershipSchema } from '@/lib/validations/auth';
import { updateMembership } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ membershipId: string }> },
) {
  try {
    const { membershipId } = await context.params;
    const requestedOrgId = request.headers.get('x-organization-id');
    const ctx = await requireApiPermission('team:manage', requestedOrgId);

    const body = await request.json();
    const parsed = updateMembershipSchema.parse(body);

    const updated = await updateMembership(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      ctx.roleCode,
      membershipId,
      parsed,
    );

    return NextResponse.json({ membership: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
