# BizFlow Database Design

## Core Principles

1. **Tenant Isolation**: Every organization-owned table carries `organization_id UUID NOT NULL REFERENCES organizations(id)` with RLS policies enforced at the database layer.
2. **Financial Precision**: All monetary amounts use `NUMERIC(14, 2)` (never floating-point). Quantities support decimal precision (`NUMERIC(14, 4)`).
3. **Immutable Ledgers**: Stock movements (`stock_movements`) and posted financial documents are append-only; corrections use explicit reversals or adjustments with audit history.
4. **Canonical Base Units**: Products define a canonical base unit and conversion factors (`product_units`), ensuring stock balances remain accurate across purchase cartons and retail packets.
5. **Weighted Average Costing**: Inventory valuation tracks weighted average cost alongside batch-level metadata (`product_batches`).

## Domain Groups

- **Identity**: `organizations`, `profiles`, `memberships`, `roles`, `permissions`, `role_permissions`, `invitations`
- **Master Data**: `products`, `product_categories`, `brands`, `units`, `product_units`, `customers`, `suppliers`, `warehouses`, `price_lists`
- **Inventory**: `product_batches`, `stock_movements`, `stock_balances`, `stock_reservations`, `stock_transfers`, `stock_adjustments`
- **Purchasing**: `purchase_orders`, `purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`, `purchase_invoices`, `purchase_invoice_lines`, `purchase_returns`, `purchase_return_lines`
- **Sales**: `sales_orders`, `sales_order_lines`, `sales_invoices`, `sales_invoice_lines`, `deliveries`, `delivery_lines`, `sales_returns`, `sales_return_lines`
- **Finance Operations**: `payments`, `payment_allocations`, `supplier_payments`, `supplier_payment_allocations`, `cash_accounts`, `cash_sessions`, `cash_movements`, `expenses`, `credit_notes`
- **Governance**: `audit_logs`, `document_sequences`, `import_jobs`, `import_errors`, `attachments`
