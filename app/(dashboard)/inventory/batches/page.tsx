import { requirePageOrgContext } from '@/lib/auth/context';
import { listBatchesWithStock } from '@/repositories/inventory.repository';
import { BatchesClient } from '@/features/inventory/BatchesClient';

export const dynamic = 'force-dynamic';

export default async function BatchesPage() {
  const ctx = await requirePageOrgContext('inventory:view');
  const rows = await listBatchesWithStock(ctx.supabase, ctx.organization.id);

  return <BatchesClient rows={rows as never} />;
}
