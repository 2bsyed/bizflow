# BizFlow Deployment Guide

## Environment Variables

Required variables (see `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL`: `https://xdtfhszwjduayaxkqoum.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only Supabase service role key
- `NEXT_PUBLIC_APP_URL`: `http://localhost:3000` (local) / `https://bizflow-2bsyeds-projects.vercel.app` (production)

## Supabase Setup

- Production project: `bizflow-production` (`ref: xdtfhszwjduayaxkqoum`, region `ap-southeast-1`, Postgres 17).
- Versioned SQL migrations live in `supabase/migrations/`:
  - `202612080001_identity_and_tenancy.sql`
  - `202612080002_master_data_and_inventory.sql`
  - `202612080003_purchasing_sales_finance_governance.sql`
  - `202612080004_transactional_rpcs.sql`
  - `202612080005_revoke_anon_rpc_execute.sql`
- Private storage buckets: `attachments`, `imports` (RLS-scoped by `organization_id` prefix).

## Vercel Setup

- Project: `bizflow` (`prj_he6xRH3WAahD30XLtBtAcNgW69lT`) connected to private GitHub repo `2bsyed/bizflow`.
- **Production branch**: `main` → `https://bizflow-beta-beige.vercel.app` (alias `https://bizflow-2bsyeds-projects.vercel.app`)
- **Preview branch**: `development` and pull requests → `https://bizflow-git-development-2bsyeds-projects.vercel.app`

## Supabase Auth Redirect URLs

Configure in **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `https://bizflow-beta-beige.vercel.app`
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `https://bizflow-beta-beige.vercel.app/auth/callback`
  - `https://bizflow-2bsyeds-projects.vercel.app/auth/callback`
  - `https://bizflow-git-development-2bsyeds-projects.vercel.app/auth/callback`
  - `https://*-2bsyeds-projects.vercel.app/auth/callback`
