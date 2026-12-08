import { requirePageOrgContext } from '@/lib/auth/context';
import { getTeamOverview } from '@/services/organization.service';
import { TeamClient } from '@/features/settings/TeamClient';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const ctx = await requirePageOrgContext('team:manage');
  const { members, invitations } = await getTeamOverview(ctx.supabase, ctx.organization.id);

  return (
    <TeamClient
      organizationId={ctx.organization.id}
      actorUserId={ctx.user.id}
      actorRole={ctx.roleCode}
      initialMembers={members}
      initialInvitations={invitations}
    />
  );
}
