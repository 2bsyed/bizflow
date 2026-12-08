-- Milestone 2: Identity, Multi-Tenancy, RBAC, and Private Security Helpers

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Generic updated_at trigger helper
create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- Organizations (Tenants)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  trade_license text,
  phone text,
  email text,
  address text,
  city text,
  country text not null default 'Bangladesh',
  currency text not null default 'BDT',
  timezone text not null default 'Asia/Dhaka',
  fiscal_year_start_month integer not null default 7 check (fiscal_year_start_month between 1 and 12),
  allow_negative_stock boolean not null default false,
  enforce_credit_limit boolean not null default true,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  avatar_url text,
  default_organization_id uuid references public.organizations(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Global Role Definitions
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('OWNER', 'ADMIN', 'ACCOUNTANT', 'WAREHOUSE_MANAGER', 'SALES_REPRESENTATIVE')),
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

-- Granular Permissions Catalog
create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  module text not null,
  description text,
  created_at timestamptz not null default timezone('utc', now())
);

-- Role -> Permission Mapping
create table if not exists public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (role_id, permission_id)
);

-- Organization Memberships
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED')),
  joined_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, user_id)
);

create index if not exists idx_memberships_user_org on public.memberships(user_id, organization_id);
create index if not exists idx_memberships_org on public.memberships(organization_id);

-- Organization Invitations
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role_id uuid not null references public.roles(id),
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_invitations_org_email on public.invitations(organization_id, lower(email));
create index if not exists idx_invitations_token on public.invitations(token);

-- Updated-at triggers
create trigger set_organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();
create trigger set_profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_memberships_updated_at before update on public.memberships
  for each row execute function private.set_updated_at();
create trigger set_invitations_updated_at before update on public.invitations
  for each row execute function private.set_updated_at();

-- Auto-create profile when a user registers in Supabase Auth
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do update
  set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Private RLS helper functions (never exposed in public schema)
create or replace function private.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
  );
$$;

create or replace function private.has_org_permission(p_org_id uuid, p_perm_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.roles r on r.id = m.role_id
    left join public.role_permissions rp on rp.role_id = r.id
    left join public.permissions p on p.id = rp.permission_id
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
      and (r.code = 'OWNER' or p.code = p_perm_code)
  );
$$;

create or replace function private.get_org_role(p_org_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.code
  from public.memberships m
  join public.roles r on r.id = m.role_id
  where m.organization_id = p_org_id
    and m.user_id = (select auth.uid())
    and m.status = 'ACTIVE'
  limit 1;
$$;

-- Enable RLS on all identity tables
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;

-- RLS Policies: organizations
create policy "Members can view their organizations"
  on public.organizations for select to authenticated
  using (private.is_org_member(id));

create policy "Authenticated users can create organizations"
  on public.organizations for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "Admins and owners can update organization"
  on public.organizations for update to authenticated
  using (private.has_org_permission(id, 'settings:manage'))
  with check (private.has_org_permission(id, 'settings:manage'));

-- RLS Policies: profiles
create policy "Users can view own profile or org peers"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.memberships m1
      join public.memberships m2 on m1.organization_id = m2.organization_id
      where m1.user_id = (select auth.uid())
        and m2.user_id = profiles.id
        and m1.status = 'ACTIVE'
        and m2.status = 'ACTIVE'
    )
  );

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- RLS Policies: roles, permissions, role_permissions (read-only reference catalog)
create policy "Authenticated users can read roles"
  on public.roles for select to authenticated
  using (true);

create policy "Authenticated users can read permissions"
  on public.permissions for select to authenticated
  using (true);

create policy "Authenticated users can read role_permissions"
  on public.role_permissions for select to authenticated
  using (true);

-- RLS Policies: memberships
create policy "Members can view org memberships"
  on public.memberships for select to authenticated
  using (private.is_org_member(organization_id));

create policy "Team managers can insert memberships"
  on public.memberships for insert to authenticated
  with check (private.has_org_permission(organization_id, 'team:manage'));

create policy "Team managers can update memberships"
  on public.memberships for update to authenticated
  using (private.has_org_permission(organization_id, 'team:manage'))
  with check (private.has_org_permission(organization_id, 'team:manage'));

create policy "Team managers can delete memberships"
  on public.memberships for delete to authenticated
  using (private.has_org_permission(organization_id, 'team:manage'));

-- RLS Policies: invitations
create policy "Team managers can view invitations"
  on public.invitations for select to authenticated
  using (
    private.has_org_permission(organization_id, 'team:manage')
    or lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Team managers can create invitations"
  on public.invitations for insert to authenticated
  with check (private.has_org_permission(organization_id, 'team:manage'));

create policy "Team managers can update invitations"
  on public.invitations for update to authenticated
  using (private.has_org_permission(organization_id, 'team:manage'))
  with check (private.has_org_permission(organization_id, 'team:manage'));

-- Seed canonical roles
insert into public.roles (code, name, description, is_system) values
  ('OWNER', 'Owner', 'Full organization access including billing, settings, team, and all operations.', true),
  ('ADMIN', 'Admin', 'Operational administration, team management, and business configuration.', true),
  ('ACCOUNTANT', 'Accountant', 'Invoices, purchases, supplier payments, collections, cash reconciliation, and financial reports.', true),
  ('WAREHOUSE_MANAGER', 'Warehouse Manager', 'Inventory, goods receiving, delivery dispatch, and stock adjustments.', true),
  ('SALES_REPRESENTATIVE', 'Sales Representative', 'Assigned customers, sales orders, order history, and permitted collection recording.', true)
on conflict (code) do nothing;

-- Seed granular permissions
insert into public.permissions (code, module, description) values
  ('dashboard:view', 'overview', 'View dashboard KPIs and analytics'),
  ('products:view', 'inventory', 'View product catalog and units'),
  ('products:manage', 'inventory', 'Create, edit, and import products'),
  ('inventory:view', 'inventory', 'View stock balances, batches, and movements'),
  ('inventory:receive', 'inventory', 'Confirm goods receipts into warehouse'),
  ('inventory:dispatch', 'inventory', 'Dispatch sales deliveries from warehouse'),
  ('inventory:adjust', 'inventory', 'Create stock transfers, adjustments, and physical counts'),
  ('inventory:override_negative', 'inventory', 'Override negative stock protection with audit log'),
  ('customers:view', 'customers', 'View customer directory and credit balances'),
  ('customers:manage', 'customers', 'Create and edit customers'),
  ('customers:override_credit', 'customers', 'Override customer credit limit warnings'),
  ('suppliers:view', 'suppliers', 'View supplier directory and payables'),
  ('suppliers:manage', 'suppliers', 'Create and edit suppliers'),
  ('purchases:view', 'purchases', 'View purchase orders, invoices, and returns'),
  ('purchases:manage', 'purchases', 'Create and manage purchase orders, invoices, and returns'),
  ('sales:view', 'sales', 'View sales orders, invoices, deliveries, and returns'),
  ('sales:manage', 'sales', 'Create and manage sales orders, invoices, and returns'),
  ('collections:view', 'collections', 'View customer collections and payment allocations'),
  ('collections:record', 'collections', 'Record customer payments and allocations'),
  ('payments:manage', 'collections', 'Record supplier payments and allocate invoices'),
  ('cash:manage', 'collections', 'Manage cash sessions, expenses, handovers, and reconciliation'),
  ('reports:view', 'reports', 'View and export operational and financial reports'),
  ('imports:manage', 'settings', 'Run CSV/Excel data imports'),
  ('team:manage', 'settings', 'Invite members and manage roles'),
  ('settings:manage', 'settings', 'Configure organization profile and operational policies')
on conflict (code) do nothing;

-- Assign permissions to roles (OWNER implicitly bypasses in private.has_org_permission, plus explicit mapping)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on (
  r.code = 'OWNER'
  or (r.code = 'ADMIN' and p.code <> 'inventory:override_negative')
  or (r.code = 'ACCOUNTANT' and p.code in (
    'dashboard:view','products:view','inventory:view','customers:view','customers:manage',
    'suppliers:view','suppliers:manage','purchases:view','purchases:manage',
    'sales:view','sales:manage','collections:view','collections:record',
    'payments:manage','cash:manage','reports:view','imports:manage'
  ))
  or (r.code = 'WAREHOUSE_MANAGER' and p.code in (
    'dashboard:view','products:view','products:manage','inventory:view',
    'inventory:receive','inventory:dispatch','inventory:adjust','purchases:view','sales:view'
  ))
  or (r.code = 'SALES_REPRESENTATIVE' and p.code in (
    'dashboard:view','products:view','inventory:view','customers:view','customers:manage',
    'sales:view','sales:manage','collections:view','collections:record'
  ))
)
on conflict (role_id, permission_id) do nothing;
