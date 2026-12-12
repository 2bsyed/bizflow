'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Lock, Mail, Phone, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { registerSchema } from '@/lib/validations/auth';

const PLAN_LABELS: Record<string, string> = {
  starter: 'Starter · ৳2,900/mo billed annually',
  growth: 'Growth · ৳6,900/mo billed annually',
  enterprise: 'Enterprise · ৳14,900/mo billed annually',
};

async function signInWithRetry(email: string, password: string) {
  const supabase = createClient();
  let lastError: { message: string } | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return null;
    lastError = error;
    const lower = error.message.toLowerCase();
    const isTransient =
      lower.includes('fetch') || lower.includes('526') || lower.includes('network');
    if (!isTransient || attempt === 1) {
      return error;
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
  }

  return lastError;
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/onboarding';
  const planParam = (searchParams.get('plan') || '').toLowerCase();
  const selectedPlanLabel = PLAN_LABELS[planParam] ?? null;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [accountExists, setAccountExists] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAccountExists(false);

    const parsed = registerSchema.safeParse({ fullName, email, phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid registration details');
      return;
    }

    const safeNext =
      nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/onboarding';

    setLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          phone: parsed.data.phone ?? '',
          password: parsed.data.password,
          nextPath: safeNext,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        requiresEmailConfirmation?: boolean;
      } | null;

      if (!response.ok) {
        if (response.status === 409) {
          setAccountExists(true);
        }
        setError(payload?.error ?? 'Unable to create account right now. Please try again.');
        return;
      }

      if (payload?.requiresEmailConfirmation) {
        setVerificationSent(true);
        return;
      }

      const signInError = await signInWithRetry(parsed.data.email, parsed.data.password);
      if (signInError) {
        setError(
          `Account created, but automatic sign-in hit a temporary error (${signInError.message}). Please sign in below.`,
        );
        setAccountExists(true);
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to register right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setResendMessage(null);
    try {
      const supabase = createClient();
      const safeNext =
        nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/onboarding';
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: redirectTo },
      });
      if (resendErr) {
        setResendMessage(resendErr.message);
      } else {
        setResendMessage('A fresh confirmation email has been queued.');
      }
    } catch {
      setResendMessage('Unable to resend right now. Try signing in directly.');
    } finally {
      setResending(false);
    }
  };

  if (verificationSent) {
    return (
      <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
        <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">
          Verify your email address
        </h1>
        <p className="text-[13px] text-secondary-text mt-2 leading-relaxed">
          We sent a confirmation link to <span className="font-medium text-on-surface">{email}</span>.
          Open the link to activate your account and continue to organization setup.
        </p>
        <p className="text-[12px] text-secondary-text mt-3 p-3 rounded border border-outline bg-surface-subtle leading-relaxed">
          Tip: Once you click the verification link—even if it opens a different browser or blank redirect page—your email is activated. Click <span className="font-medium text-on-surface">Continue to sign in</span> below to finish setup.
        </p>

        {resendMessage && (
          <p className="mt-3 text-[12px] text-on-surface bg-surface-subtle border border-outline rounded px-3 py-2">
            {resendMessage}
          </p>
        )}

        <div className="mt-6 pt-5 border-t border-outline flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full h-10 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center justify-center transition-colors"
          >
            Continue to sign in
          </Link>
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="w-full h-10 rounded border border-outline bg-surface-subtle hover:bg-surface text-[13px] font-medium text-on-surface inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {resending && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{resending ? 'Sending link...' : 'Resend confirmation email'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
      <div className="mb-6">
        {selectedPlanLabel && (
          <div className="mb-3 inline-flex items-center px-2.5 py-1 rounded border border-outline bg-surface-subtle font-mono text-[11px] text-on-surface">
            Selected plan: {selectedPlanLabel}
          </div>
        )}
        <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">
          Create your BizFlow account
        </h1>
        <p className="text-[13px] text-secondary-text mt-1">
          Set up your account to register or join a distributor workspace.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-2.5 rounded border border-error/30 bg-error-container text-on-error-container text-[13px]"
        >
          <p>{error}</p>
          {accountExists && (
            <Link href="/login" className="mt-1.5 inline-block font-medium underline">
              Go to sign in
            </Link>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="fullName" className="text-[12px] font-medium text-on-surface">
            Full name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Arifur Rahman"
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[12px] font-medium text-on-surface">
            Work email
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="arifur@rahmandist.bd"
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="phone" className="text-[12px] font-medium text-on-surface">
            Phone (optional)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1711-000000"
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-[12px] font-medium text-on-surface">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="h-10 mt-1 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{loading ? 'Creating account...' : 'Create account'}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-outline text-center text-[13px] text-secondary-text">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-on-surface hover:underline">
          Sign in
        </Link>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-surface border border-outline rounded-lg p-8 text-[13px] text-secondary-text">
          Loading...
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
