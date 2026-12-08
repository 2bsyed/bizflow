import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { revokeInvitation } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ invitationId: string }> },
) {
  try {
    const { invitationId } = await context.params;
    const requestedOrgId = request.headers.get('x-organization-id');
    const ctx = await requireApiPermission('team:manage', requestedOrgId);

    const revoked = await revokeInvitation(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      invitationId,
    );

    return NextResponse.json({ invitation: revoked });
  } catch (error) {
    return handleApiError(error);
  }
}
