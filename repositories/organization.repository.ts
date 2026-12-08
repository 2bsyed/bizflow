import type { SupabaseClient } from '@supabase/supabase-js';
import type { InvitationRow, RoleCode, TeamMemberRow } from '@/types/database';

export async function listTeamMembers(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<TeamMemberRow[]> {
  const { data: memberships, error } = await supabase
    .from('memberships')
    .select(
      `
      id,
      user_id,
      role_id,
      status,
      joined_at,
      roles ( code, name )
    `,
    )
    .eq('organization_id', organizationId)
    .order('joined_at', { ascending: true });

  if (error || !memberships) {
    throw new Error(error?.message ?? 'Failed to fetch team members');
  }

  const userIds = memberships.map((m) => m.user_id as string);
  const { data: profiles } =
    userIds.length > 0
      ? await supabase
          .from('profiles')
          .select('id, full_name, email, phone')
          .in('id', userIds)
      : { data: [] };

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id as string, p]),
  );

  return memberships.map((m) => {
    const role = Array.isArray(m.roles) ? m.roles[0] : m.roles;
    const prof = profileMap.get(m.user_id as string);
    return {
      id: m.id as string,
      user_id: m.user_id as string,
      role_id: m.role_id as string,
      role_code: (role?.code ?? 'SALES_REPRESENTATIVE') as RoleCode,
      role_name: (role?.name ?? 'Sales Representative') as string,
      status: m.status as 'ACTIVE' | 'SUSPENDED',
      joined_at: m.joined_at as string,
      full_name: (prof?.full_name as string) || (prof?.email as string) || 'Unknown User',
      email: (prof?.email as string) ?? '',
      phone: (prof?.phone as string | null) ?? null,
    };
  });
}

export async function listInvitations(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<InvitationRow[]> {
  const { data, error } = await supabase
    .from('invitations')
    .select(
      `
      id,
      organization_id,
      email,
      role_id,
      token,
      status,
      expires_at,
      created_at,
      roles ( code, name )
    `,
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to fetch invitations');
  }

  return data.map((inv) => {
    const role = Array.isArray(inv.roles) ? inv.roles[0] : inv.roles;
    return {
      id: inv.id as string,
      organization_id: inv.organization_id as string,
      email: inv.email as string,
      role_id: inv.role_id as string,
      role_code: (role?.code ?? 'SALES_REPRESENTATIVE') as RoleCode,
      role_name: (role?.name ?? 'Sales Representative') as string,
      token: inv.token as string,
      status: inv.status as InvitationRow['status'],
      expires_at: inv.expires_at as string,
      created_at: inv.created_at as string,
    };
  });
}

export async function getRoleByCode(supabase: SupabaseClient, code: RoleCode) {
  const { data, error } = await supabase
    .from('roles')
    .select('id, code, name, description')
    .eq('code', code)
    .single();

  if (error || !data) {
    throw new Error(`Role ${code} not found`);
  }
  return data;
}
