import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { inviteMemberSchema } from '@/lib/validations/auth';
import { inviteMember } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const requestedOrgId = request.headers.get('x-organization-id');
    const ctx = await requireApiPermission('team:manage', requestedOrgId);

    const body = await request.json();
    const parsed = inviteMemberSchema.parse(body);

    const invitation = await inviteMember(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      parsed,
    );

    return NextResponse.json({ invitation }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
