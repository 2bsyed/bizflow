import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { ACTIVE_ORG_COOKIE, AuthorizationError, getUserMemberships } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { createOrganizationSchema } from '@/lib/validations/auth';
import { createOrganization } from '@/services/organization.service';
import { handleApiError } from '@/lib/utils/api-response';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new AuthorizationError('Authentication required', 401);
    }

    const memberships = await getUserMemberships(supabase, user.id);
    return NextResponse.json({ memberships });
  } catch (error) {
    return handleApiError(error);
  }
}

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
    const parsed = createOrganizationSchema.parse(body);

    const organizationId = await createOrganization(supabase, parsed);

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, organizationId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({ organizationId }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
