import Link from 'next/link';
import { BizFlowMark } from '@/components/shared/BizFlowMark';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-subtle flex flex-col justify-between px-4 py-8">
      <header className="max-w-md w-full mx-auto flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
            <BizFlowMark size={16} />
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-on-surface">BizFlow</span>
        </Link>
        <span className="font-mono text-[11px] text-secondary-text">FMCG Distribution OS</span>
      </header>

      <main className="max-w-md w-full mx-auto my-8">{children}</main>

      <footer className="max-w-md w-full mx-auto text-center text-[12px] text-secondary-text">
        Control your stock. Control your credit. Understand your business.
      </footer>
    </div>
  );
}
