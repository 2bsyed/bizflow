import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { hasRolePermission } from '@/lib/permissions/rbac';
import type {
  Organization,
  OrgMembershipSummary,
  PermissionCode,
  Profile,
  RoleCode,
} from '@/types/database';

export const ACTIVE_ORG_COOKIE = 'bizflow_org_id';

export interface ActiveOrgContext {
  user: {
    id: string;
    email: string;
  };
  profile: Profile | null;
  organization: Organization;
  roleCode: RoleCode;
  memberships: OrgMembershipSummary[];
  supabase: Awaited<ReturnType<typeof createClient>>;
}

export class AuthorizationError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.name = 'AuthorizationError';
    this.status = status;
  }
}

export async function getUserMemberships(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<OrgMembershipSummary[]> {
  const { data, error } = await supabase
    .from('memberships')
    .select(
      `
      id,
      status,
      organization_id,
      organizations ( id, name, slug, city, is_active ),
      roles ( code, name )
    `,
    )
    .eq('user_id', userId)
    .eq('status', 'ACTIVE');

  if (error || !data) return [];

  return data
    .map((row) => {
      const org = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
      const role = Array.isArray(row.roles) ? row.roles[0] : row.roles;
      if (!org || !role || !org.is_active) return null;
      return {
        membershipId: row.id as string,
        organizationId: org.id as string,
        organizationName: org.name as string,
        organizationSlug: org.slug as string,
        city: (org.city as string | null) ?? null,
        roleCode: role.code as RoleCode,
        roleName: role.name as string,
        status: row.status as 'ACTIVE' | 'SUSPENDED',
      } satisfies OrgMembershipSummary;
    })
    .filter((item): item is OrgMembershipSummary => item !== null);
}

/**
 * Resolves the authenticated user and validates the active organization membership on the server.
 * Never trusts a client-supplied organization ID without verifying an ACTIVE membership row.
 */
export async function getApiOrgContext(requestedOrgId?: string | null): Promise<ActiveOrgContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new AuthorizationError('Authentication required', 401);
  }

  const [{ data: profile }, memberships] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, avatar_url, default_organization_id')
      .eq('id', user.id)
      .maybeSingle(),
    getUserMemberships(supabase, user.id),
  ]);

  if (memberships.length === 0) {
    throw new AuthorizationError('No active organization membership found', 403);
  }

  const cookieStore = await cookies();
  const cookieOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;

  if (requestedOrgId) {
    const requestedMembership = memberships.find((m) => m.organizationId === requestedOrgId);
    if (!requestedMembership) {
      throw new AuthorizationError('Cross-tenant organization access denied', 403);
    }
  }

  const candidateOrgId = requestedOrgId ?? cookieOrgId ?? profile?.default_organization_id ?? null;

  const activeMembership =
    (candidateOrgId
      ? memberships.find((m) => m.organizationId === candidateOrgId)
      : undefined) ?? memberships[0];

  if (!activeMembership) {
    throw new AuthorizationError('Access denied to requested organization', 403);
  }

  const { data: organization, error: orgError } = await supabase
    .from('organizations')
    .select(
      'id, name, slug, trade_license, phone, email, address, city, country, currency, timezone, fiscal_year_start_month, allow_negative_stock, enforce_credit_limit, is_active',
    )
    .eq('id', activeMembership.organizationId)
    .single();

  if (orgError || !organization) {
    throw new AuthorizationError('Organization not found or inaccessible', 403);
  }

  return {
    user: {
      id: user.id,
      email: user.email ?? '',
    },
    profile: (profile as Profile | null) ?? null,
    organization: organization as Organization,
    roleCode: activeMembership.roleCode,
    memberships,
    supabase,
  };
}

export async function requireApiPermission(
  permission: PermissionCode,
  requestedOrgId?: string | null,
): Promise<ActiveOrgContext> {
  const ctx = await getApiOrgContext(requestedOrgId);
  if (!hasRolePermission(ctx.roleCode, permission)) {
    throw new AuthorizationError(`Missing required permission: ${permission}`, 403);
  }
  return ctx;
}

/**
 * Page-level server guard that redirects unauthenticated users to /login
 * and users without an organization to /onboarding.
 */
export async function requirePageOrgContext(requiredPermission?: PermissionCode): Promise<ActiveOrgContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: profile }, memberships] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, avatar_url, default_organization_id')
      .eq('id', user.id)
      .maybeSingle(),
    getUserMemberships(supabase, user.id),
  ]);

  if (memberships.length === 0) {
    redirect('/onboarding');
  }

  const cookieStore = await cookies();
  const cookieOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  const candidateOrgId = cookieOrgId ?? profile?.default_organization_id ?? null;

  const activeMembership =
    (candidateOrgId
      ? memberships.find((m) => m.organizationId === candidateOrgId)
      : undefined) ?? memberships[0]!;

  const { data: organization } = await supabase
    .from('organizations')
    .select(
      'id, name, slug, trade_license, phone, email, address, city, country, currency, timezone, fiscal_year_start_month, allow_negative_stock, enforce_credit_limit, is_active',
    )
    .eq('id', activeMembership.organizationId)
    .single();

  if (!organization) {
    redirect('/onboarding');
  }

  if (requiredPermission && !hasRolePermission(activeMembership.roleCode, requiredPermission)) {
    redirect('/unauthorized');
  }

  return {
    user: {
      id: user.id,
      email: user.email ?? '',
    },
    profile: (profile as Profile | null) ?? null,
    organization: organization as Organization,
    roleCode: activeMembership.roleCode,
    memberships,
    supabase,
  };
}
