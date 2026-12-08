import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ACTIVE_ORG_COOKIE, AuthorizationError } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { handleApiError } from '@/lib/utils/api-response';

const acceptSchema = z.object({
  token: z.string().min(10),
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
    const { token } = acceptSchema.parse(body);

    const { data: organizationId, error } = await supabase.rpc('accept_organization_invitation', {
      p_token: token,
    });

    if (error || !organizationId) {
      throw new Error(error?.message ?? 'Failed to accept invitation');
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, organizationId as string, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({ organizationId });
  } catch (error) {
    return handleApiError(error);
  }
}
