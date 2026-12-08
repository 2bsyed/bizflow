# BizFlow Roadmap

## Milestone 1: GitHub Repository, Architecture & Infrastructure
- [x] Initialize repository structure and documentation
- [ ] Create private GitHub repository (`2bsyed/bizflow`) with `main` and `development` branches
- [ ] Provision Supabase project (`bizflow-production`)
- [ ] Connect Vercel deployment pipeline

## Milestone 2: Authentication, Tenancy & Database Foundation
- [ ] Supabase PostgreSQL schema migrations & RLS policies
- [ ] Auth flows (sign up, sign in, password reset, email verification, org onboarding & switching)
- [ ] RBAC roles, permissions, team management & invitations

## Milestone 3: Master Data & Inventory
- [ ] Products, categories, brands, multi-unit conversions
- [ ] Warehouses, stock ledger, batches & expiry, transfers, adjustments, stock counts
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
