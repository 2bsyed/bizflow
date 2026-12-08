import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthorizationError } from '@/lib/auth/context';
import {
  getRoleByCode,
  listInvitations,
  listTeamMembers,
} from '@/repositories/organization.repository';
import type { RoleCode } from '@/types/database';

export async function createOrganization(
  supabase: SupabaseClient,
  input: {
    name: string;
    slug: string;
    phone?: string;
    address?: string;
    city?: string;
  },
): Promise<string> {
  const { data, error } = await supabase.rpc('create_organization_with_owner', {
    p_name: input.name,
    p_slug: input.slug,
    p_phone: input.phone || null,
    p_address: input.address || null,
    p_city: input.city || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create organization');
  }

  return data as string;
}

export async function updateOrganizationSettings(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: {
    name: string;
    trade_license?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    city?: string | null;
    allow_negative_stock?: boolean;
    enforce_credit_limit?: boolean;
  },
) {
  const { data, error } = await supabase
    .from('organizations')
    .update({
      name: input.name,
      trade_license: input.trade_license || null,
      phone: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      city: input.city || null,
      ...(typeof input.allow_negative_stock === 'boolean'
        ? { allow_negative_stock: input.allow_negative_stock }
        : {}),
      ...(typeof input.enforce_credit_limit === 'boolean'
        ? { enforce_credit_limit: input.enforce_credit_limit }
        : {}),
    })
    .eq('id', organizationId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update organization settings');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'organization.updated',
    entity_type: 'organization',
    entity_id: organizationId,
    metadata: { name: input.name },
  });

  return data;
}

export async function getTeamOverview(supabase: SupabaseClient, organizationId: string) {
  const [members, invitations] = await Promise.all([
    listTeamMembers(supabase, organizationId),
    listInvitations(supabase, organizationId),
  ]);
  return { members, invitations };
}

export async function inviteMember(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  input: { email: string; roleCode: Exclude<RoleCode, 'OWNER'> },
) {
  const role = await getRoleByCode(supabase, input.roleCode);
  const normalizedEmail = input.email.trim().toLowerCase();

  const { data, error } = await supabase
    .from('invitations')
    .insert({
      organization_id: organizationId,
      email: normalizedEmail,
      role_id: role.id,
      invited_by: actorUserId,
    })
    .select('id, email, token, status, expires_at')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create invitation');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'invitation.created',
    entity_type: 'invitation',
    entity_id: data.id,
    metadata: { email: normalizedEmail, roleCode: input.roleCode },
  });

  return data;
}

export async function revokeInvitation(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  invitationId: string,
) {
  const { data, error } = await supabase
    .from('invitations')
    .update({ status: 'REVOKED' })
    .eq('id', invitationId)
    .eq('organization_id', organizationId)
    .eq('status', 'PENDING')
    .select('id')
    .single();

  if (error || !data) {
    throw new Error('Pending invitation not found in this organization');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'invitation.revoked',
    entity_type: 'invitation',
    entity_id: invitationId,
    metadata: {},
  });

  return data;
}

export async function updateMembership(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  actorRole: RoleCode,
  membershipId: string,
  input: { roleCode?: RoleCode; status?: 'ACTIVE' | 'SUSPENDED' },
) {
  const { data: target, error: fetchError } = await supabase
    .from('memberships')
    .select('id, user_id, role_id, status, roles ( code )')
    .eq('id', membershipId)
    .eq('organization_id', organizationId)
    .single();

  if (fetchError || !target) {
    throw new Error('Membership not found in this organization');
  }

  const currentRole = Array.isArray(target.roles) ? target.roles[0] : target.roles;
  const currentRoleCode = currentRole?.code as RoleCode | undefined;

  if (currentRoleCode === 'OWNER' && actorRole !== 'OWNER') {
    throw new AuthorizationError('Only an Owner can modify an Owner membership', 403);
  }
  if (input.roleCode === 'OWNER' && actorRole !== 'OWNER') {
    throw new AuthorizationError('Only an Owner can assign the Owner role', 403);
  }
  if (target.user_id === actorUserId && input.status === 'SUSPENDED') {
    throw new Error('You cannot suspend your own membership');
  }

  const updates: Record<string, string> = {};
  if (input.roleCode) {
    const nextRole = await getRoleByCode(supabase, input.roleCode);
    updates.role_id = nextRole.id;
  }
  if (input.status) {
    updates.status = input.status;
  }

  const { data: updated, error: updateError } = await supabase
    .from('memberships')
    .update(updates)
    .eq('id', membershipId)
    .eq('organization_id', organizationId)
    .select('id, role_id, status')
    .single();

  if (updateError || !updated) {
    throw new Error(updateError?.message ?? 'Failed to update membership');
  }

  await supabase.from('audit_logs').insert({
    organization_id: organizationId,
    actor_user_id: actorUserId,
    action: 'membership.updated',
    entity_type: 'membership',
    entity_id: membershipId,
    metadata: input,
  });

  return updated;
}
