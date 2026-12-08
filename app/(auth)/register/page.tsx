'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Lock, Mail, Phone, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { registerSchema } from '@/lib/validations/auth';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/onboarding';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({ fullName, email, phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid registration details');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/onboarding';
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            full_name: parsed.data.fullName,
            phone: parsed.data.phone || null,
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.push(safeNext);
        router.refresh();
        return;
      }

      setVerificationSent(true);
    } catch {
      setError('Unable to register right now. Please try again.');
    } finally {
      setLoading(false);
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
          Open the link to activate your account and complete organization setup.
        </p>
        <div className="mt-6 pt-5 border-t border-outline">
          <Link
            href="/login"
            className="w-full h-10 rounded border border-outline bg-surface-subtle hover:bg-surface text-[13px] font-medium text-on-surface inline-flex items-center justify-center"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
      <div className="mb-6">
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
          {error}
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
    <Suspense fallback={<div className="bg-surface border border-outline rounded-lg p-8 text-[13px] text-secondary-text">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
