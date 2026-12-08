# BizFlow

**Control your stock. Control your credit. Understand your business.**

BizFlow is a modern multi-tenant FMCG distribution management SaaS built for independent distributors in Bangladesh. It unifies inventory and warehouses, product catalogs, purchasing and supplier payables, sales orders, invoicing and deliveries, customer credit and collections, cash reconciliation, and financial reporting in one platform.

## Core Capabilities

- **Multi-Tenant Organizations & RBAC**: Independent distributor workspaces with role-based access control (`OWNER`, `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_MANAGER`, `SALES_REPRESENTATIVE`) enforced by server-side checks and PostgreSQL Row-Level Security.
- **Inventory & Batch Ledger**: Immutable stock movement ledger with multi-unit conversions (e.g., Carton → Packet → Unit), batch/expiry tracking, weighted average costing, multi-warehouse stock balances, transfers, adjustments, and physical stock counts.
- **Purchasing & Suppliers**: Purchase Orders → Goods Receiving (with partial receiving, damaged quantities, batch & expiry) → Supplier Invoices → Supplier Payments & Returns.
- **Sales, Invoicing & Deliveries**: Customer-specific pricing, credit limit checks, Sales Orders, Invoices, partial/multiple Deliveries, and Sales Returns.
- **Collections & Cash Reconciliation**: Multi-invoice payment allocation (Cash, Bank, MFS, Cheque), unallocated credits, daily cash sessions with expected vs. counted cash reconciliation.
- **Excel / CSV Import & Reporting**: Column mapping, validation preview, idempotent import jobs, and CSV/Excel exports across sales, purchases, inventory valuation, ageing, collections, and gross profit.

## Tech Stack

- **Framework**: Next.js (App Router, TypeScript, React)
- **Styling & UI**: Tailwind CSS, shadcn/ui, Lucide icons, Inter & JetBrains Mono
- **Backend & Database**: Supabase (PostgreSQL, Row-Level Security, Auth, Storage)
- **Hosting & CI/CD**: Vercel & GitHub
- **Testing**: Vitest & Playwright

## Getting Started

1. Copy `.env.example` to `.env.local` and populate your Supabase and app URL variables:

```bash
cp .env.example .env.local
```

2. Install dependencies:

```bash
npm install
```

3. Run the development server:

```bash
npm run dev
```

## Development Commands

- `npm run dev` — Start the Next.js development server
- `npm run build` — Create a production build
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run TypeScript compiler checks
- `npm run test` — Run Vitest unit and integration tests
- `npm run test:e2e` — Run Playwright end-to-end tests

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE.md)
- [Security](docs/SECURITY.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md)
- [User Guide](docs/USER_GUIDE.md)
- [Roadmap](docs/ROADMAP.md)
