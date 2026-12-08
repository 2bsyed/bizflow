import { requirePageOrgContext } from '@/lib/auth/context';
import { SettingsClient } from '@/features/settings/SettingsClient';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const ctx = await requirePageOrgContext('settings:manage');
  return <SettingsClient organization={ctx.organization} />;
}
