# BizFlow Security Model

## Authentication & Session Handling

- Powered by Supabase Auth with server-side SSR cookie management (`@supabase/ssr`).
- Active organization selection is stored in an HTTP-only cookie and validated against `memberships` on every request; client-supplied `organization_id` values are never trusted blindly.

## Authorization (RBAC + RLS)

- **Application RBAC**: Fine-grained permission checks in `services/` and server routes evaluate the user's assigned role (`OWNER`, `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_MANAGER`, `SALES_REPRESENTATIVE`) within the current organization.
- **PostgreSQL RLS**: Every tenant table enforces `organization_id` membership and role checks via `SECURITY DEFINER` helper functions kept in a private schema or scoped carefully with `auth.uid()` checks.

## Secret Management

- `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only and never prefixed with `NEXT_PUBLIC_`.
- `.env*` files are excluded from Git via `.gitignore`; only `.env.example` with placeholders is committed.
