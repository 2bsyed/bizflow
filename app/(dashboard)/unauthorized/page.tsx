import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export default function UnauthorizedPage() {
  return (
    <div className="bg-surface border border-outline rounded-lg p-8 max-w-lg mx-auto mt-10">
      <div className="w-10 h-10 rounded bg-error-container text-on-error-container flex items-center justify-center mb-4">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <h1 className="text-[20px] font-semibold text-on-surface">Permission denied</h1>
      <p className="text-[13px] text-secondary-text mt-2 leading-relaxed">
        Your current role in this organization does not include permission to access this module.
        Contact your organization Owner or Admin if you need access.
      </p>
      <Link
        href="/overview"
        className="mt-6 inline-flex items-center gap-2 h-9 px-4 rounded border border-outline bg-surface hover:bg-surface-subtle text-[13px] font-medium text-on-surface"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Return to overview</span>
      </Link>
    </div>
  );
}
