import { NextResponse, type NextRequest } from 'next/server';
import { requireApiPermission } from '@/lib/auth/context';
import { updateOrganizationSchema } from '@/lib/validations/auth';
import { updateOrganizationSettings } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function PATCH(request: NextRequest) {
  try {
    const requestedOrgId = request.headers.get('x-organization-id');
    const ctx = await requireApiPermission('settings:manage', requestedOrgId);

    const body = await request.json();
    const parsed = updateOrganizationSchema.parse(body);

    const organization = await updateOrganizationSettings(
      ctx.supabase,
      ctx.organization.id,
      ctx.user.id,
      parsed,
    );

    return NextResponse.json({ organization });
  } catch (error) {
    return handleApiError(error);
  }
}
