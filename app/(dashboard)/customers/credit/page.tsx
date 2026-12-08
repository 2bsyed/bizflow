import { requirePageOrgContext } from '@/lib/auth/context';
import { getReceivablesAgeingSummary } from '@/repositories/customers.repository';
import { CreditAgeingClient } from '@/features/customers/CreditAgeingClient';

export const dynamic = 'force-dynamic';

export default async function CreditAgeingPage() {
  const ctx = await requirePageOrgContext('customers:view');
  const data = await getReceivablesAgeingSummary(ctx.supabase, ctx.organization.id);

  return (
    <CreditAgeingClient
      summary={data.summary}
      byCustomer={data.byCustomer}
      customers={data.customers as never}
    />
  );
}
