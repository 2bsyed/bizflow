# BizFlow Architecture

## Overview

BizFlow is built as a modular monolith using Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, and Supabase (PostgreSQL, Auth, Storage).

## Module Boundaries

```
app/            -> Next.js App Router pages, layouts, Server Actions, Route Handlers
components/     -> Reusable UI primitives (ui/), application shell (layout/), shared widgets (shared/)
features/       -> Domain UI modules (dashboard, inventory, products, customers, suppliers, purchases, sales, collections, reports, settings)
services/       -> Server-only business logic, transactional workflows, RBAC enforcement
repositories/   -> Server-only data access queries and Supabase client wrappers
lib/            -> Supabase client factories, auth helpers, permission matrices, Zod schemas, formatting utilities
types/          -> Strict TypeScript domain and database types
hooks/          -> Client React hooks
supabase/       -> Version-controlled SQL migrations and seed scripts
tests/          -> Vitest unit/integration tests and Playwright E2E suites
```

## Data Flow

1. **Request & Session**: Next.js middleware/proxy refreshes Supabase Auth session cookies and resolves the active organization context from server-validated memberships.
2. **Authorization**: Server Components, Server Actions, and Route Handlers verify user membership and role permissions (`OWNER`, `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_MANAGER`, `SALES_REPRESENTATIVE`) before calling services.
3. **Database & RLS**: PostgreSQL Row-Level Security provides defense-in-depth tenant isolation on every `organization_id`-scoped table. Transactional financial and stock ledger operations execute via atomic PostgreSQL RPC functions.
