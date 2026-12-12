'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Lock, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { loginSchema } from '@/lib/validations/auth';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/overview';
  const callbackError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(
    callbackError
      ? 'Could not auto-resume from that confirmation link (for example, if opened in a different browser). If you already opened the verification link, sign in with your email and password below.'
      : null,
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      let signInError: { message: string } | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (!authErr) {
          signInError = null;
          break;
        }
        signInError = authErr;
        const msg = authErr.message.toLowerCase();
        const isTransient = msg.includes('fetch') || msg.includes('526') || msg.includes('network');
        if (!isTransient || attempt === 1) break;
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      if (signInError) {
        setError(signInError.message);
        return;
      }

      const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/overview';
      router.push(safeNext);
      router.refresh();
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
      <div className="mb-6">
        <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">Sign in to BizFlow</h1>
        <p className="text-[13px] text-secondary-text mt-1">
          Enter your credentials to access your distributor workspace.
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
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-[12px] font-medium text-on-surface">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-[12px] font-medium text-secondary-text hover:text-on-surface"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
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
          <span>{loading ? 'Signing in...' : 'Sign in'}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-outline text-center text-[13px] text-secondary-text">
        New to BizFlow?{' '}
        <Link href="/register" className="font-medium text-on-surface hover:underline">
          Create an account
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="bg-surface border border-outline rounded-lg p-8 text-[13px] text-secondary-text">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
