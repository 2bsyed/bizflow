# BizFlow Backup, Restoration & Incident Recovery Procedures

## 1. Automated Database Backups (Supabase PostgreSQL)

- Production database: `bizflow-production` (`ref: xdtfhszwjduayaxkqoum`, PostgreSQL 17, `ap-southeast-1`).
- Automated daily physical backups are managed at the Supabase project level.
- Before any high-risk schema migration or data backfill:
  1. Take an on-demand logical backup (`pg_dump`) against the direct database connection string (or enable Point-in-Time Recovery / PITR in Supabase Project Settings → Database → Backups for sub-daily recovery windows).
  2. Export critical schema + data locally to encrypted storage:

```bash
pg_dump --format=custom --no-owner --no-privileges \
  --schema=public --schema=private \
  "$SUPABASE_DB_URL" \
  -f "bizflow-backup-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

> Never commit `.dump`, `.sql`, or credential artifacts to Git.

## 2. Restoration Procedure

1. **Application Traffic Pause / Maintenance**: Disable mutating API routes or revert Vercel production alias (`vercel rollback` / Vercel Dashboard → Deployments → Promote previous known-good deployment) before restoring database state if schema and code are coupled.
2. **Physical / PITR Restore (Preferred on Supabase)**:
   - Restore to the verified pre-incident timestamp in **Supabase Dashboard → Database → Backups**.
3. **Logical Restore to Staging / Fresh Target**:
   - Ensure `supabase/migrations/` baseline is intact, then restore using `pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET_DB_URL" bizflow-backup-*.dump`.
4. **Post-Restore Verification Checklist**:
   - Confirm `supabase/migrations` history matches `schema_migrations`.
   - Verify RLS is enabled on all `public` tables (`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;` returns 0 rows).
   - Run `tests/integration/rls-tenant-isolation.test.ts`, `inventory-engine.test.ts`, and `sales-collections-workflow.test.ts` against staging/restored target.
   - Verify `GET /api/health` returns `HTTP 200` with `{"status":"ok","supabase":"connected"}`.

## 3. Financial & Inventory Ledger Integrity Policy

- Never issue raw `UPDATE` or `DELETE` SQL against `stock_movements`, `sales_invoices`, `payments`, or `audit_logs` in production.
- Correct operational mistakes exclusively via transactional adjustments (`execute_stock_adjustment`), sales returns (`create_sales_return_with_credit_note`), credit notes, or void/reversal workflows so the audit trail remains continuous.
