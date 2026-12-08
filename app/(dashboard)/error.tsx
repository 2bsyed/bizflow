'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="bg-surface border border-outline rounded-md p-8 max-w-lg mx-auto my-12 text-center flex flex-col items-center gap-4">
      <div className="w-10 h-10 rounded-md bg-error-container border border-error/20 flex items-center justify-center text-error">
        <AlertCircle className="w-5 h-5" />
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-[16px] font-semibold text-on-surface">
          Unable to load this workspace view
        </h2>
        <p className="text-[13px] text-secondary-text">
          A temporary connection or query error interrupted rendering. Your ledger data is safe.
        </p>
      </div>
      <button
        type="button"
        onClick={reset}
        className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Try again</span>
      </button>
    </div>
  );
}
