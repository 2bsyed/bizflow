import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ACTIVE_ORG_COOKIE, AuthorizationError, getUserMemberships } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { handleApiError } from '@/lib/utils/api-response';

const switchOrgSchema = z.object({
  organizationId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new AuthorizationError('Authentication required', 401);
    }

    const body = await request.json();
    const { organizationId } = switchOrgSchema.parse(body);

    const memberships = await getUserMemberships(supabase, user.id);
    const match = memberships.find((m) => m.organizationId === organizationId);

    if (!match) {
      throw new AuthorizationError('Access denied: not an active member of this organization', 403);
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, organizationId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    await supabase
      .from('profiles')
      .update({ default_organization_id: organizationId })
      .eq('id', user.id);

    return NextResponse.json({ organization: match });
  } catch (error) {
    return handleApiError(error);
  }
}
