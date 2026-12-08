# BizFlow Deployment & Release Guide

## Environment Variables

Required variables (see `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL`: `https://xdtfhszwjduayaxkqoum.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only Supabase service role key (reserved strictly for server-side admin/maintenance scripts; runtime SSR/API routes enforce RLS via user JWTs and `SECURITY DEFINER` RPCs)
- `NEXT_PUBLIC_APP_URL`:
  - Production: `https://bizflow-beta-beige.vercel.app`
  - Preview: `https://bizflow-git-development-2bsyeds-projects.vercel.app`
  - Local development: `http://localhost:3000`

Never commit `.env`, `.env.local`, or any secret values to Git.

## Supabase Production Environment & Controlled Migrations

- **Project**: `bizflow-production` (`ref: xdtfhszwjduayaxkqoum`, region `ap-southeast-1`, PostgreSQL 17).
- **Version-Controlled Migrations** (`supabase/migrations/`):
  1. `202612080001_identity_and_tenancy.sql` — Organizations, profiles, memberships, roles, permissions, invitations, RLS helpers, private storage buckets
  2. `202612080002_master_data_and_inventory.sql` — Products, units, conversions, warehouses, batches, stock ledger/balances, customers, suppliers, price lists
  3. `202612080003_purchasing_sales_finance_governance.sql` — Purchasing, sales, deliveries, returns, credit notes, payments, cash accounts/sessions, audit logs
  4. `202612080004_transactional_rpcs.sql` — Organization bootstrap, invitation acceptance, document sequences, atomic stock movement core
  5. `202612080005_revoke_anon_rpc_execute.sql` — `REVOKE EXECUTE` hardening on `SECURITY DEFINER` RPCs
  6. `202612080006_inventory_engine_rpcs.sql` — Idempotency keys & canonical unit conversion resolver
  7. `202612080007_inventory_operations_rpcs.sql` — Atomic receive, FEFO dispatch, return, transfer, adjustment RPCs
  8. `202612080008_sales_and_credit_rpcs.sql` — Customer tier pricing, sales orders with credit limits, invoices, partial/multiple deliveries
  9. `202612080009_returns_and_collections_rpcs.sql` — Sales returns, credit notes, idempotent multi-invoice customer payments & allocations
  10. `202612080010_production_performance_indexes.sql` — Covering indexes on high-traffic tenant and foreign-key query paths

### Controlled Production Migration Procedure

1. Author a new forward migration file in `supabase/migrations/YYYYMMDDNNNN_<description>.sql` (never mutate already-applied migration files or manually edit production tables).
2. Review RLS policies (`TO authenticated`, `private.is_org_member` / `private.has_org_permission`) and `REVOKE EXECUTE ... FROM public, anon` on any `SECURITY DEFINER` function.
3. Apply to the target environment via Supabase CLI (`npx supabase db push`) or audited `apply_migration`.
4. Verify with `supabase_mcp:list_migrations` and `get_advisors` (`security` + `performance`).
5. Run live RLS & workflow integration tests (`tests/integration/*`) before merging `development` into `main`.

## Vercel Deployment Pipeline

- **Project**: `bizflow` (`prj_he6xRH3WAahD30XLtBtAcNgW69lT`) linked to private GitHub repo `2bsyed/bizflow`.
- **Production branch**: `main` → `https://bizflow-beta-beige.vercel.app` (also aliased on `https://bizflow-2bsyeds-projects.vercel.app`)
- **Preview branch**: `development` and pull requests → `https://bizflow-git-development-2bsyeds-projects.vercel.app`
- **Security Headers** (`next.config.ts`): `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security`, and `poweredByHeader: false`.
- **Health Endpoint**: `GET /api/health` verifies application reachability and live Supabase connectivity.

## Supabase Auth Redirect URLs

Configure in **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `https://bizflow-beta-beige.vercel.app`
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `https://bizflow-beta-beige.vercel.app/auth/callback`
  - `https://bizflow-2bsyeds-projects.vercel.app/auth/callback`
  - `https://bizflow-git-development-2bsyeds-projects.vercel.app/auth/callback`
  - `https://*-2bsyeds-projects.vercel.app/auth/callback`
