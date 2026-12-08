'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { forgotPasswordSchema } from '@/lib/validations/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid email address');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo },
      );

      if (resetError) {
        setError(resetError.message);
        return;
      }

      setSent(true);
    } catch {
      setError('Unable to send password recovery email right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
      <div className="mb-6">
        <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">
          Reset your password
        </h1>
        <p className="text-[13px] text-secondary-text mt-1">
          Enter your account email and we will send a password recovery link.
        </p>
      </div>

      {sent ? (
        <div className="flex flex-col gap-4">
          <div className="px-3.5 py-3 rounded border border-success/30 bg-success-container text-on-success-container text-[13px]">
            If an account exists for <span className="font-medium">{email}</span>, a recovery link
            has been dispatched.
          </div>
          <Link
            href="/login"
            className="h-10 rounded border border-outline bg-surface-subtle hover:bg-surface text-[13px] font-medium text-on-surface inline-flex items-center justify-center"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded border border-error/30 bg-error-container text-on-error-container text-[13px]"
            >
              {error}
            </div>
          )}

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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="arifur@rahmandist.bd"
                className="w-full h-10 pl-9 pr-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-10 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Sending link...' : 'Send recovery link'}</span>
          </button>

          <Link
            href="/login"
            className="text-center text-[13px] text-secondary-text hover:text-on-surface mt-2"
          >
            Back to sign in
          </Link>
        </form>
      )}
    </div>
  );
}
