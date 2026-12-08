# BizFlow Deployment Guide

## Environment Variables

Required variables (see `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`

## Supabase Setup

- Production project: `bizflow-production` (nearest region to Bangladesh).
- All schema changes are managed as versioned SQL migrations in `supabase/migrations/`.

## Vercel Setup

- Connected to private GitHub repository `2bsyed/bizflow`.
- `main` branch deploys to Production.
- `development` and pull request branches deploy to Preview environments.
