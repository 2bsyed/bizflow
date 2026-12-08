# BizFlow Roadmap

## Milestone 1: GitHub Repository, Architecture & Infrastructure
- [x] Initialize repository structure and documentation
- [x] Create private GitHub repository (`2bsyed/bizflow`) with `main` and `development` branches
- [x] Provision Supabase project (`bizflow-production`, `ap-southeast-1`)
- [x] Scaffold Next.js App Router, Tailwind CSS, TypeScript, Vitest, Playwright & `/api/health`
- [x] Connect Vercel deployment pipeline (`bizflow` linked to `2bsyed/bizflow`)

## Milestone 2: Authentication, Tenancy & Database Foundation
- [x] Supabase PostgreSQL schema migrations (55 tables, indexes, triggers, storage buckets) & RLS policies
- [x] Transactional RPC foundation (`create_organization_with_owner`, `accept_organization_invitation`, `next_document_number`, `post_stock_movement`)
- [x] Auth flows (sign up, sign in, sign out, password reset, email verification callback, org onboarding & switching)
- [x] RBAC roles, permissions, team management, invitations & live cross-tenant RLS isolation verification

## Milestone 3: Master Data & Inventory
- [x] Products, categories, brands, multi-unit conversions (`/inventory/products`, `/inventory/products/[id]`)
- [x] Warehouses, transactional stock ledger, batches & expiry, transfers, adjustments (`/inventory/stock`, `/inventory/movements`, `/inventory/batches`, `/inventory/warehouses`)
- [x] Atomic PostgreSQL inventory RPCs with idempotency, FEFO batch allocation, negative stock guard, and WAC valuation
- [ ] Excel/CSV import pipeline

## Milestone 4: Purchasing & Supplier Workflows
- [ ] Suppliers, directory & ledger
- [ ] Purchase Orders, Goods Receiving, Supplier Invoices, Returns & Payments

## Milestone 5: Sales, Invoicing & Deliveries
- [ ] Customers, directory, credit limits & ageing
- [ ] Sales Orders, Invoices, Deliveries, Sales Returns

## Milestone 6: Collections & Cash Reconciliation
- [ ] Customer collections & multi-invoice allocations
- [ ] Cash accounts, sessions, expenses, handovers & reconciliation

## Milestone 7: Dashboard, Analytics & Reporting
- [ ] Live database-backed Overview dashboard
- [ ] Financial, inventory & ageing reports with CSV/Excel export

## Milestone 8: Testing, Security & Production Deployment
- [ ] Unit, integration, RLS isolation, and Playwright E2E tests
- [ ] Production verification on Vercel & Supabase
