'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { BizFlowMark } from '@/components/shared/BizFlowMark';
import { createClient } from '@/lib/supabase/client';

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [checkingSession, setCheckingSession] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
      setCheckingSession(false);
    });
  }, []);

  const handleAccept = async () => {
    setError(null);
    setAccepting(true);
    try {
      const res = await fetch('/api/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to accept invitation');
        return;
      }
      setAccepted(true);
      setTimeout(() => {
        router.push('/overview');
        router.refresh();
      }, 900);
    } catch {
      setError('Unable to accept invitation right now.');
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-subtle flex flex-col justify-between px-4 py-8">
      <header className="max-w-md w-full mx-auto flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
            <BizFlowMark size={16} />
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-on-surface">BizFlow</span>
        </Link>
        <span className="font-mono text-[11px] text-secondary-text">Workspace Invitation</span>
      </header>

      <main className="max-w-md w-full mx-auto my-8">
        <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
          <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">
            Accept organization invitation
          </h1>

          {checkingSession ? (
            <div className="py-6 flex items-center gap-2 text-[13px] text-secondary-text">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking session...</span>
            </div>
          ) : accepted ? (
            <div className="mt-4 p-4 rounded border border-success/30 bg-success-container text-on-success-container flex items-center gap-2.5 text-[13px]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Invitation accepted. Redirecting to workspace...</span>
            </div>
          ) : !userEmail ? (
            <div className="mt-3 flex flex-col gap-4">
              <p className="text-[13px] text-secondary-text leading-relaxed">
                Sign in or create an account with the invited email address to join this
                organization.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="flex-1 h-10 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center justify-center"
                >
                  Sign in
                </Link>
                <Link
                  href={`/register?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="flex-1 h-10 rounded border border-outline bg-surface hover:bg-surface-subtle text-on-surface text-[13px] font-medium inline-flex items-center justify-center"
                >
                  Create account
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              <p className="text-[13px] text-secondary-text leading-relaxed">
                Signed in as <span className="font-medium text-on-surface">{userEmail}</span>.
                Confirm below to join the organization workspace.
              </p>

              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded border border-error/30 bg-error-container text-on-error-container text-[13px] flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={accepting}
                onClick={handleAccept}
                className="h-10 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {accepting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{accepting ? 'Accepting...' : 'Join organization'}</span>
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-[12px] text-secondary-text">
        BizFlow Multi-Tenant Access Control
      </footer>
    </div>
  );
}
