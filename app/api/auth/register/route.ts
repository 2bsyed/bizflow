import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { registerSchema } from '@/lib/validations/auth';

function isTransientAuthFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: number; message?: string; name?: string };
  if (typeof err.status === 'number' && err.status >= 500) {
    return true;
  }
  const msg = (err.message ?? '').toLowerCase();
  return (
    err.name === 'AuthRetryableFetchError' ||
    msg.includes('526') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('unexpected token')
  );
}

function isDuplicateEmailError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: number; message?: string; code?: string };
  const msg = (err.message ?? '').toLowerCase();
  return (
    err.code === 'email_exists' ||
    err.code === 'user_already_exists' ||
    err.status === 422 ||
    msg.includes('already been registered') ||
    msg.includes('already exists') ||
    msg.includes('already registered')
  );
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function extractInviteToken(nextPath?: string): string | null {
  if (!nextPath || typeof nextPath !== 'string') return null;
  const match = nextPath.match(/^\/invite\/([A-Za-z0-9_-]{12,128})$/);
  return match?.[1] ?? null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid registration details' },
        { status: 400 },
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const fullName = parsed.data.fullName.trim();
    const phone = parsed.data.phone?.trim() || null;
    const password = parsed.data.password;
    const nextPath = typeof body?.nextPath === 'string' ? body.nextPath : undefined;
    const inviteToken = extractInviteToken(nextPath);

    const hasServiceRole = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
    );

    if (hasServiceRole) {
      const admin = createAdminClient();

      // Prevent bypassing email ownership checks for uninvited signups when a pending invite exists.
      const { data: pendingInvite } = await admin
        .from('invitations')
        .select('id, token')
        .ilike('email', email)
        .eq('status', 'PENDING')
        .maybeSingle();

      const possessesMatchingInvite =
        pendingInvite !== null && inviteToken !== null && pendingInvite.token === inviteToken;
      const canAutoConfirm = !pendingInvite || possessesMatchingInvite;

      if (canAutoConfirm) {
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, error } = await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: {
              full_name: fullName,
              phone,
            },
          });

          if (!error && data.user) {
            return NextResponse.json(
              {
                userId: data.user.id,
                email: data.user.email ?? email,
                requiresEmailConfirmation: false,
              },
              { status: 201 },
            );
          }

          if (isDuplicateEmailError(error)) {
            return NextResponse.json(
              { error: 'An account with this email already exists. Please sign in instead.' },
              { status: 409 },
            );
          }

          lastError = error;
          if (!isTransientAuthFailure(error) || attempt === 2) {
            const message =
              error && typeof error === 'object' && 'message' in error
                ? String((error as { message: string }).message)
                : 'Unable to create account right now.';
            return NextResponse.json({ error: message }, { status: 400 });
          }

          await sleep(600 * (attempt + 1));
        }

        const fallbackMsg =
          lastError && typeof lastError === 'object' && 'message' in lastError
            ? String((lastError as { message: string }).message)
            : 'Authentication service is waking up. Please retry in a few seconds.';
        return NextResponse.json({ error: fallbackMsg }, { status: 503 });
      }
    }

    // Standard Supabase signUp path (when service role is absent or user must verify email ownership)
    const supabase = await createClient();
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL ||
      request.headers.get('origin') ||
      'http://localhost:3000';
    const safeNext =
      nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/onboarding';
    const redirectTo = `${appOrigin.replace(/\/$/, '')}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            full_name: fullName,
            phone,
          },
        },
      });

      if (!error && data.user) {
        return NextResponse.json(
          {
            userId: data.user.id,
            email: data.user.email ?? email,
            requiresEmailConfirmation: !data.session,
          },
          { status: 201 },
        );
      }

      if (isDuplicateEmailError(error)) {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please sign in instead.' },
          { status: 409 },
        );
      }

        if (isTransientAuthFailure(error) && attempt < 2) {
          await sleep(600 * (attempt + 1));
          continue;
        }
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          (error as { code?: string }).code === 'over_email_send_rate_limit'
        ) {
          return NextResponse.json(
            {
              error:
                'Confirmation email rate limit reached for this hour. Please try again later or sign in using the test admin account.',
            },
            { status: 429 },
          );
        }
        const message =
          error && typeof error === 'object' && 'message' in error
            ? String((error as { message: string }).message)
            : 'Unable to create account right now.';
        return NextResponse.json({ error: message }, { status: 400 });

      await sleep(600 * (attempt + 1));
    }

    return NextResponse.json(
      { error: 'Unable to register right now. Please try again shortly.' },
      { status: 503 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to register right now.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
