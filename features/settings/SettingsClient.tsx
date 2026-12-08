'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';
import type { Organization } from '@/types/database';

export function SettingsClient({ organization }: { organization: Organization }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState(organization.name);
  const [tradeLicense, setTradeLicense] = useState(organization.trade_license ?? '');
  const [phone, setPhone] = useState(organization.phone ?? '');
  const [email, setEmail] = useState(organization.email ?? '');
  const [city, setCity] = useState(organization.city ?? '');
  const [address, setAddress] = useState(organization.address ?? '');
  const [allowNegativeStock, setAllowNegativeStock] = useState(organization.allow_negative_stock);
  const [enforceCreditLimit, setEnforceCreditLimit] = useState(organization.enforce_credit_limit);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings/organization', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          trade_license: tradeLicense || null,
          phone: phone || null,
          email: email || null,
          city: city || null,
          address: address || null,
          allow_negative_stock: allowNegativeStock,
          enforce_credit_limit: enforceCreditLimit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to save settings');
      }
      showToast('Organization settings updated', 'success');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">Settings</h1>
        <p className="text-[13px] text-secondary-text mt-1">
          Configure distributor business profile and tenant operational policies.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-surface border border-outline rounded-md overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-outline">
          <h2 className="text-[15px] font-semibold text-on-surface">Business profile</h2>
          <p className="text-[13px] text-secondary-text">
            Displayed on sales invoices, purchase orders, and customer statements.
          </p>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="org-name" className="text-[12px] font-medium text-on-surface">
              Organization name
            </label>
            <input
              id="org-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="org-license" className="text-[12px] font-medium text-on-surface">
              Trade license / BIN
            </label>
            <input
              id="org-license"
              type="text"
              value={tradeLicense}
              onChange={(e) => setTradeLicense(e.target.value)}
              placeholder="TRAD/DNCC/004821/2026"
              className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="org-phone" className="text-[12px] font-medium text-on-surface">
              Phone
            </label>
            <input
              id="org-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface font-mono text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="org-email" className="text-[12px] font-medium text-on-surface">
              Business email
            </label>
            <input
              id="org-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="org-city" className="text-[12px] font-medium text-on-surface">
              City / Hub
            </label>
            <input
              id="org-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-on-surface">Currency &amp; Timezone</label>
            <input
              type="text"
              disabled
              value={`${organization.currency} (৳) · ${organization.timezone}`}
              className="h-9 px-3 rounded border border-outline bg-surface-subtle text-[13px] text-secondary-text"
            />
          </div>

          <div className="sm:col-span-2 flex flex-col gap-1.5">
            <label htmlFor="org-address" className="text-[12px] font-medium text-on-surface">
              Business address
            </label>
            <input
              id="org-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-outline flex flex-col gap-3">
          <h3 className="text-[14px] font-semibold text-on-surface">Operational controls</h3>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={enforceCreditLimit}
              onChange={(e) => setEnforceCreditLimit(e.target.checked)}
              className="mt-0.5 rounded border-outline text-primary focus:ring-primary"
            />
            <div>
              <p className="text-[13px] font-medium text-on-surface">
                Enforce retailer credit limits
              </p>
              <p className="text-[12px] text-secondary-text">
                Require explicit permission override before confirming orders above credit limit.
              </p>
            </div>
          </label>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={allowNegativeStock}
              onChange={(e) => setAllowNegativeStock(e.target.checked)}
              className="mt-0.5 rounded border-outline text-primary focus:ring-primary"
            />
            <div>
              <p className="text-[13px] font-medium text-on-surface">
                Allow negative warehouse stock
              </p>
              <p className="text-[12px] text-secondary-text">
                Disabled by default so dispatches cannot exceed verified on-hand balances.
              </p>
            </div>
          </label>
        </div>

        <div className="px-6 py-3.5 bg-surface-subtle border-t border-outline flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
