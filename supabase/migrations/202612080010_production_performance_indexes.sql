-- Milestone 8 Hardening: Covering Indexes on Core Query & Foreign Key Paths

create index if not exists idx_customers_org_pricelist on public.customers(organization_id, price_list_id);
create index if not exists idx_price_list_items_product on public.price_list_items(organization_id, product_id);
create index if not exists idx_product_units_product_unit on public.product_units(organization_id, product_id, unit_id);
create index if not exists idx_product_batches_product on public.product_batches(organization_id, product_id);

create index if not exists idx_stock_balances_product on public.stock_balances(organization_id, product_id);
create index if not exists idx_stock_balances_batch on public.stock_balances(batch_id);
create index if not exists idx_stock_movements_warehouse on public.stock_movements(organization_id, warehouse_id);
create index if not exists idx_stock_movements_product on public.stock_movements(organization_id, product_id);
create index if not exists idx_stock_movements_batch on public.stock_movements(batch_id);

create index if not exists idx_sales_orders_org_customer on public.sales_orders(organization_id, customer_id, status);
create index if not exists idx_sales_order_lines_order on public.sales_order_lines(sales_order_id);
create index if not exists idx_sales_order_lines_product on public.sales_order_lines(organization_id, product_id);

create index if not exists idx_sales_invoices_order on public.sales_invoices(sales_order_id);
create index if not exists idx_sales_invoice_lines_invoice on public.sales_invoice_lines(sales_invoice_id);
create index if not exists idx_sales_invoice_lines_order_line on public.sales_invoice_lines(sales_order_line_id);

create index if not exists idx_deliveries_org_order on public.deliveries(organization_id, sales_order_id);
create index if not exists idx_deliveries_org_invoice on public.deliveries(organization_id, sales_invoice_id);
create index if not exists idx_deliveries_customer on public.deliveries(organization_id, customer_id);
create index if not exists idx_delivery_lines_delivery on public.delivery_lines(delivery_id);
create index if not exists idx_delivery_lines_order_line on public.delivery_lines(sales_order_line_id);

create index if not exists idx_sales_returns_customer on public.sales_returns(organization_id, customer_id);
create index if not exists idx_sales_returns_invoice on public.sales_returns(sales_invoice_id);
create index if not exists idx_sales_return_lines_return on public.sales_return_lines(sales_return_id);

create index if not exists idx_credit_notes_customer on public.credit_notes(organization_id, customer_id, status);
create index if not exists idx_credit_notes_return on public.credit_notes(sales_return_id);
create index if not exists idx_credit_notes_invoice on public.credit_notes(sales_invoice_id);

create index if not exists idx_payments_customer on public.payments(organization_id, customer_id, payment_date desc);
create index if not exists idx_payment_allocations_payment on public.payment_allocations(payment_id);
create index if not exists idx_payment_allocations_invoice on public.payment_allocations(sales_invoice_id);

create index if not exists idx_cash_movements_account on public.cash_movements(organization_id, cash_account_id, occurred_at desc);
create index if not exists idx_cash_movements_session on public.cash_movements(cash_session_id);
create index if not exists idx_cash_sessions_account on public.cash_sessions(organization_id, cash_account_id, status);

create index if not exists idx_invitations_role on public.invitations(role_id);
create index if not exists idx_memberships_role on public.memberships(role_id);
