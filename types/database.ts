export type RoleCode =
  | 'OWNER'
  | 'ADMIN'
  | 'ACCOUNTANT'
  | 'WAREHOUSE_MANAGER'
  | 'SALES_REPRESENTATIVE';

export type PermissionCode =
  | 'dashboard:view'
  | 'products:view'
  | 'products:manage'
  | 'inventory:view'
  | 'inventory:receive'
  | 'inventory:dispatch'
  | 'inventory:adjust'
  | 'inventory:override_negative'
  | 'customers:view'
  | 'customers:manage'
  | 'customers:override_credit'
  | 'suppliers:view'
  | 'suppliers:manage'
  | 'purchases:view'
  | 'purchases:manage'
  | 'sales:view'
  | 'sales:manage'
  | 'collections:view'
  | 'collections:record'
  | 'payments:manage'
  | 'cash:manage'
  | 'reports:view'
  | 'imports:manage'
  | 'team:manage'
  | 'settings:manage';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  default_organization_id: string | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  trade_license: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string;
  currency: string;
  timezone: string;
  fiscal_year_start_month: number;
  allow_negative_stock: boolean;
  enforce_credit_limit: boolean;
  is_active: boolean;
}

export interface OrgMembershipSummary {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  city: string | null;
  roleCode: RoleCode;
  roleName: string;
  status: 'ACTIVE' | 'SUSPENDED';
}

export interface TeamMemberRow {
  id: string;
  user_id: string;
  role_id: string;
  role_code: RoleCode;
  role_name: string;
  status: 'ACTIVE' | 'SUSPENDED';
  joined_at: string;
  full_name: string;
  email: string;
  phone: string | null;
}

export interface InvitationRow {
  id: string;
  organization_id: string;
  email: string;
  role_id: string;
  role_code: RoleCode;
  role_name: string;
  token: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expires_at: string;
  created_at: string;
}
