'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Loader2 } from 'lucide-react';
import { BizFlowMark } from '@/components/shared/BizFlowMark';
import { createOrganizationSchema } from '@/lib/validations/auth';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(toSlug(value));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = createOrganizationSchema.safeParse({
      name,
      slug,
      phone,
      city,
      address,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid organization details');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to create organization');
        return;
      }
      router.push('/overview');
      router.refresh();
    } catch {
      setError('Unable to create organization right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-subtle flex flex-col justify-between px-4 py-8">
      <header className="max-w-lg w-full mx-auto flex items-center justify-between">
        <Link href="/overview" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
            <BizFlowMark size={16} />
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-on-surface">BizFlow</span>
        </Link>
        <span className="font-mono text-[11px] text-secondary-text">Organization Setup</span>
      </header>

      <main className="max-w-lg w-full mx-auto my-8">
        <div className="bg-surface border border-outline rounded-lg p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded bg-surface-subtle border border-outline flex items-center justify-center">
              <Building2 className="w-5 h-5 text-on-surface" />
            </div>
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight text-on-surface">
                Register distributor organization
              </h1>
              <p className="text-[13px] text-secondary-text">
                Creates your isolated tenant workspace, main warehouse, and cash drawer.
              </p>
            </div>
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
              <label htmlFor="org-name" className="text-[12px] font-medium text-on-surface">
                Business name
              </label>
              <input
                id="org-name"
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Rahman Distribution Ltd"
                className="h-10 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="org-slug" className="text-[12px] font-medium text-on-surface">
                Workspace identifier
              </label>
              <input
                id="org-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(toSlug(e.target.value));
                }}
                placeholder="rahman-distribution"
                className="h-10 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-city" className="text-[12px] font-medium text-on-surface">
                  City / Hub
                </label>
                <input
                  id="org-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Dhaka"
                  className="h-10 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-phone" className="text-[12px] font-medium text-on-surface">
                  Business phone
                </label>
                <input
                  id="org-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 1711-000000"
                  className="h-10 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="org-address" className="text-[12px] font-medium text-on-surface">
                Primary warehouse address
              </label>
              <input
                id="org-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House 14, Road 7, Mirpur 10, Dhaka 1216"
                className="h-10 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-10 mt-2 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Provisioning workspace...' : 'Create organization workspace'}</span>
            </button>
          </form>
        </div>
      </main>

      <footer className="max-w-lg w-full mx-auto text-center text-[12px] text-secondary-text">
        Currency: BDT (৳) · Timezone: Asia/Dhaka
      </footer>
    </div>
  );
}
