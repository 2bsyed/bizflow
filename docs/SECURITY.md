# BizFlow Security Model

## Authentication & Session Handling

- Powered by Supabase Auth with server-side SSR cookie management (`@supabase/ssr`).
- `middleware.ts` refreshes auth cookies on every request and enforces authentication for protected routes (`/overview`, `/sales`, `/purchases`, `/inventory`, `/customers`, `/suppliers`, `/collections`, `/reports`, `/team`, `/settings`, `/onboarding`).
- Active organization selection is stored in the HTTP-only `bizflow_org_id` cookie and verified against `public.memberships` (`status = 'ACTIVE'`) in `lib/auth/context.ts` on every server render and API request. Client-supplied organization IDs without an active membership row are rejected with `403`.
- Password recovery (`/forgot-password` → `/auth/callback?next=/reset-password` → `/reset-password`) and email verification use Supabase PKCE code exchange.

## Authorization (RBAC + PostgreSQL RLS)

- **Roles**: `OWNER`, `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_MANAGER`, `SALES_REPRESENTATIVE`.
- **Server-Side RBAC**: `requireApiPermission` and `requirePageOrgContext` evaluate the user's role in the active organization via `lib/permissions/rbac.ts`. Non-Owners cannot assign or modify `OWNER` memberships, and actors cannot suspend themselves.
- **PostgreSQL RLS**: Every tenant table in `public` enables Row-Level Security using `private.is_org_member(organization_id)`, `private.has_org_permission(organization_id, permission_code)`, and `private.get_org_role(organization_id)` defined in the non-exposed `private` schema with `search_path = ''`.
- **RPC Hardening**: `SECURITY DEFINER` RPCs revoke `EXECUTE` from `public` and `anon`, granting execution only to `authenticated` and `service_role`, and explicitly validate `auth.uid()` and organization membership/permissions inside the function body.

## Tenant Isolation Verification

- Verified by `tests/integration/rls-tenant-isolation.test.ts` against live Supabase PostgreSQL:
  - Cross-tenant `SELECT`, `INSERT`, `UPDATE`, `DELETE`, and RPC calls across two separate organizations are denied.
  - Cross-tenant invitation hijacking is denied.
  - Intra-organization role restrictions (e.g., `SALES_REPRESENTATIVE` attempting settings/supplier/invitation writes) are denied at both RLS and server layers.

## Secret Management

- `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only and never prefixed with `NEXT_PUBLIC_`.
- `.env*` files are excluded from Git via `.gitignore`; only `.env.example` with placeholders is committed.
