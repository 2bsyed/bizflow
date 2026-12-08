-- Milestone 2: Purchasing, Sales, Finance Operations, Governance & Storage

-- ===================== PURCHASING =====================

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  po_number text not null,
  supplier_id uuid not null references public.suppliers(id),
  warehouse_id uuid not null references public.warehouses(id),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')),
  order_date date not null default current_date,
  expected_date date,
  subtotal numeric(14, 2) not null default 0,
  discount_total numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null default 0,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, po_number)
);

create table if not exists public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  received_quantity_base numeric(14, 4) not null default 0 check (received_quantity_base >= 0),
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  line_total numeric(14, 2) not null default 0
);

create table if not exists public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  grn_number text not null,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  supplier_id uuid not null references public.suppliers(id),
  warehouse_id uuid not null references public.warehouses(id),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'CONFIRMED', 'CANCELLED')),
  receipt_date date not null default current_date,
  notes text,
  created_by uuid references auth.users(id),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, grn_number)
);

create table if not exists public.goods_receipt_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  goods_receipt_id uuid not null references public.goods_receipts(id) on delete cascade,
  purchase_order_line_id uuid references public.purchase_order_lines(id) on delete set null,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  batch_number text not null,
  expiry_date date,
  received_quantity numeric(14, 4) not null check (received_quantity >= 0),
  received_quantity_base numeric(14, 4) not null check (received_quantity_base >= 0),
  damaged_quantity_base numeric(14, 4) not null default 0 check (damaged_quantity_base >= 0),
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  line_total numeric(14, 2) not null default 0
);

create table if not exists public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_number text not null,
  supplier_invoice_ref text,
  supplier_id uuid not null references public.suppliers(id),
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  goods_receipt_id uuid references public.goods_receipts(id) on delete set null,
  status text not null default 'POSTED' check (status in ('DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'VOID')),
  invoice_date date not null default current_date,
  due_date date,
  subtotal numeric(14, 2) not null default 0,
  discount_total numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null default 0,
  paid_amount numeric(14, 2) not null default 0,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, invoice_number)
);

create table if not exists public.purchase_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_invoice_id uuid not null references public.purchase_invoices(id) on delete cascade,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  line_total numeric(14, 2) not null default 0
);

create table if not exists public.purchase_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  return_number text not null,
  supplier_id uuid not null references public.suppliers(id),
  warehouse_id uuid not null references public.warehouses(id),
  purchase_invoice_id uuid references public.purchase_invoices(id) on delete set null,
  status text not null default 'POSTED' check (status in ('DRAFT', 'POSTED', 'CANCELLED')),
  return_date date not null default current_date,
  total_amount numeric(14, 2) not null default 0,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, return_number)
);

create table if not exists public.purchase_return_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_return_id uuid not null references public.purchase_returns(id) on delete cascade,
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  line_total numeric(14, 2) not null default 0
);

-- ===================== SALES =====================

create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_number text not null,
  customer_id uuid not null references public.customers(id),
  warehouse_id uuid not null references public.warehouses(id),
  sales_rep_id uuid references auth.users(id) on delete set null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED')),
  order_date date not null default current_date,
  delivery_date date,
  subtotal numeric(14, 2) not null default 0,
  discount_total numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null default 0,
  credit_override_approved boolean not null default false,
  credit_override_by uuid references auth.users(id),
  credit_override_reason text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, order_number)
);

create table if not exists public.sales_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sales_order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  delivered_quantity_base numeric(14, 4) not null default 0 check (delivered_quantity_base >= 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  discount_amount numeric(14, 2) not null default 0 check (discount_amount >= 0),
  line_total numeric(14, 2) not null default 0
);

create table if not exists public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_number text not null,
  sales_order_id uuid references public.sales_orders(id) on delete set null,
  customer_id uuid not null references public.customers(id),
  warehouse_id uuid not null references public.warehouses(id),
  status text not null default 'POSTED' check (status in ('DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'VOID')),
  invoice_date date not null default current_date,
  due_date date,
  subtotal numeric(14, 2) not null default 0,
  discount_total numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null default 0,
  cogs_total numeric(14, 2) not null default 0,
  paid_amount numeric(14, 2) not null default 0,
  notes text,
  created_by uuid references auth.users(id),
  voided_by uuid references auth.users(id),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, invoice_number)
);

create index if not exists idx_sales_invoices_org_customer on public.sales_invoices(organization_id, customer_id, status);
create index if not exists idx_sales_invoices_org_date on public.sales_invoices(organization_id, invoice_date desc);

create table if not exists public.sales_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sales_invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  sales_order_line_id uuid references public.sales_order_lines(id) on delete set null,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  discount_amount numeric(14, 2) not null default 0,
  unit_cost numeric(14, 4) not null default 0,
  line_total numeric(14, 2) not null default 0
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  delivery_number text not null,
  sales_order_id uuid references public.sales_orders(id) on delete set null,
  sales_invoice_id uuid references public.sales_invoices(id) on delete set null,
  customer_id uuid not null references public.customers(id),
  warehouse_id uuid not null references public.warehouses(id),
  status text not null default 'PENDING' check (status in ('PENDING', 'DISPATCHED', 'DELIVERED', 'CANCELLED')),
  dispatch_date date not null default current_date,
  driver_name text,
  vehicle_number text,
  notes text,
  created_by uuid references auth.users(id),
  dispatched_by uuid references auth.users(id),
  dispatched_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, delivery_number)
);

create table if not exists public.delivery_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  sales_order_line_id uuid references public.sales_order_lines(id) on delete set null,
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  unit_cost numeric(14, 4) not null default 0
);

create table if not exists public.sales_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  return_number text not null,
  customer_id uuid not null references public.customers(id),
  warehouse_id uuid not null references public.warehouses(id),
  sales_invoice_id uuid references public.sales_invoices(id) on delete set null,
  status text not null default 'POSTED' check (status in ('DRAFT', 'POSTED', 'CANCELLED')),
  return_date date not null default current_date,
  total_amount numeric(14, 2) not null default 0,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, return_number)
);

create table if not exists public.sales_return_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sales_return_id uuid not null references public.sales_returns(id) on delete cascade,
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  unit_cost numeric(14, 4) not null default 0,
  line_total numeric(14, 2) not null default 0
);

-- ===================== FINANCE OPERATIONS =====================

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_number text not null,
  customer_id uuid not null references public.customers(id),
  payment_method text not null check (payment_method in ('CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE')),
  amount numeric(14, 2) not null check (amount > 0),
  allocated_amount numeric(14, 2) not null default 0 check (allocated_amount >= 0),
  unallocated_amount numeric(14, 2) not null default 0 check (unallocated_amount >= 0),
  payment_date date not null default current_date,
  reference_number text,
  collector_user_id uuid references auth.users(id),
  collector_name text,
  idempotency_key text,
  status text not null default 'POSTED' check (status in ('POSTED', 'REVERSED')),
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, payment_number)
);

create unique index if not exists idx_payments_idempotency
  on public.payments(organization_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  sales_invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (payment_id, sales_invoice_id)
);

create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_number text not null,
  supplier_id uuid not null references public.suppliers(id),
  payment_method text not null check (payment_method in ('CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE')),
  amount numeric(14, 2) not null check (amount > 0),
  allocated_amount numeric(14, 2) not null default 0 check (allocated_amount >= 0),
  payment_date date not null default current_date,
  reference_number text,
  idempotency_key text,
  status text not null default 'POSTED' check (status in ('POSTED', 'REVERSED')),
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, payment_number)
);

create unique index if not exists idx_supplier_payments_idempotency
  on public.supplier_payments(organization_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.supplier_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_payment_id uuid not null references public.supplier_payments(id) on delete cascade,
  purchase_invoice_id uuid not null references public.purchase_invoices(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (supplier_payment_id, purchase_invoice_id)
);

create table if not exists public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  account_type text not null default 'CASH_DRAWER' check (account_type in ('CASH_DRAWER', 'BANK', 'MFS')),
  current_balance numeric(14, 2) not null default 0,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, name)
);

create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  cash_account_id uuid not null references public.cash_accounts(id),
  session_date date not null default current_date,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  opening_cash numeric(14, 2) not null default 0,
  collections_total numeric(14, 2) not null default 0,
  expenses_total numeric(14, 2) not null default 0,
  handovers_total numeric(14, 2) not null default 0,
  expected_closing_cash numeric(14, 2) not null default 0,
  actual_counted_cash numeric(14, 2),
  discrepancy_amount numeric(14, 2) not null default 0,
  discrepancy_reason text,
  opened_by uuid references auth.users(id),
  closed_by uuid references auth.users(id),
  opened_at timestamptz not null default timezone('utc', now()),
  closed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  cash_account_id uuid not null references public.cash_accounts(id),
  cash_session_id uuid references public.cash_sessions(id) on delete set null,
  movement_type text not null check (movement_type in ('OPENING', 'COLLECTION', 'EXPENSE', 'HANDOVER', 'SUPPLIER_PAYMENT', 'ADJUSTMENT')),
  amount numeric(14, 2) not null,
  reference_type text,
  reference_id uuid,
  description text,
  created_by uuid references auth.users(id),
  occurred_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  expense_number text not null,
  category text not null,
  amount numeric(14, 2) not null check (amount > 0),
  payment_method text not null default 'CASH' check (payment_method in ('CASH', 'BANK_TRANSFER', 'MFS')),
  cash_session_id uuid references public.cash_sessions(id) on delete set null,
  expense_date date not null default current_date,
  status text not null default 'APPROVED' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  description text,
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, expense_number)
);

create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  credit_note_number text not null,
  customer_id uuid not null references public.customers(id),
  sales_return_id uuid references public.sales_returns(id) on delete set null,
  sales_invoice_id uuid references public.sales_invoices(id) on delete set null,
  amount numeric(14, 2) not null check (amount > 0),
  remaining_amount numeric(14, 2) not null check (remaining_amount >= 0),
  issue_date date not null default current_date,
  reason text,
  status text not null default 'OPEN' check (status in ('OPEN', 'APPLIED', 'VOID')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, credit_note_number)
);

-- ===================== GOVERNANCE =====================

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_org_created on public.audit_logs(organization_id, created_at desc);

create table if not exists public.document_sequences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_type text not null,
  prefix text not null,
  last_number integer not null default 0,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, document_type)
);

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity_type text not null check (entity_type in ('PRODUCTS', 'CUSTOMERS', 'SUPPLIERS', 'WAREHOUSES', 'OPENING_STOCK', 'OPENING_RECEIVABLES', 'OPENING_PAYABLES')),
  file_name text not null,
  file_hash text,
  status text not null default 'PENDING' check (status in ('PENDING', 'VALIDATED', 'COMPLETED', 'PARTIAL', 'FAILED')),
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  imported_rows integer not null default 0,
  error_rows integer not null default 0,
  column_mapping jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.import_errors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  import_job_id uuid not null references public.import_jobs(id) on delete cascade,
  row_number integer not null,
  field_name text,
  error_message text not null,
  raw_row jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now())
);

-- Updated-at triggers
create trigger set_purchase_orders_updated_at before update on public.purchase_orders for each row execute function private.set_updated_at();
create trigger set_goods_receipts_updated_at before update on public.goods_receipts for each row execute function private.set_updated_at();
create trigger set_purchase_invoices_updated_at before update on public.purchase_invoices for each row execute function private.set_updated_at();
create trigger set_purchase_returns_updated_at before update on public.purchase_returns for each row execute function private.set_updated_at();
create trigger set_sales_orders_updated_at before update on public.sales_orders for each row execute function private.set_updated_at();
create trigger set_sales_invoices_updated_at before update on public.sales_invoices for each row execute function private.set_updated_at();
create trigger set_deliveries_updated_at before update on public.deliveries for each row execute function private.set_updated_at();
create trigger set_sales_returns_updated_at before update on public.sales_returns for each row execute function private.set_updated_at();
create trigger set_payments_updated_at before update on public.payments for each row execute function private.set_updated_at();
create trigger set_supplier_payments_updated_at before update on public.supplier_payments for each row execute function private.set_updated_at();
create trigger set_cash_accounts_updated_at before update on public.cash_accounts for each row execute function private.set_updated_at();
create trigger set_cash_sessions_updated_at before update on public.cash_sessions for each row execute function private.set_updated_at();
create trigger set_expenses_updated_at before update on public.expenses for each row execute function private.set_updated_at();
create trigger set_credit_notes_updated_at before update on public.credit_notes for each row execute function private.set_updated_at();
create trigger set_import_jobs_updated_at before update on public.import_jobs for each row execute function private.set_updated_at();

-- Enable RLS across all tables
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.goods_receipt_lines enable row level security;
alter table public.purchase_invoices enable row level security;
alter table public.purchase_invoice_lines enable row level security;
alter table public.purchase_returns enable row level security;
alter table public.purchase_return_lines enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_lines enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_lines enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_lines enable row level security;
alter table public.sales_returns enable row level security;
alter table public.sales_return_lines enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.supplier_payment_allocations enable row level security;
alter table public.cash_accounts enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
alter table public.expenses enable row level security;
alter table public.credit_notes enable row level security;
alter table public.audit_logs enable row level security;
alter table public.document_sequences enable row level security;
alter table public.import_jobs enable row level security;
alter table public.import_errors enable row level security;
alter table public.attachments enable row level security;

-- RLS Policies: Purchasing
create policy "Members read purchase_orders" on public.purchase_orders for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_orders" on public.purchase_orders for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read purchase_order_lines" on public.purchase_order_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_order_lines" on public.purchase_order_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read goods_receipts" on public.goods_receipts for select to authenticated using (private.is_org_member(organization_id));
create policy "Receivers write goods_receipts" on public.goods_receipts for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read goods_receipt_lines" on public.goods_receipt_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Receivers write goods_receipt_lines" on public.goods_receipt_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read purchase_invoices" on public.purchase_invoices for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_invoices" on public.purchase_invoices for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read purchase_invoice_lines" on public.purchase_invoice_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_invoice_lines" on public.purchase_invoice_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read purchase_returns" on public.purchase_returns for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_returns" on public.purchase_returns for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

create policy "Members read purchase_return_lines" on public.purchase_return_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Purchase managers write purchase_return_lines" on public.purchase_return_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'purchases:manage'))
  with check (private.has_org_permission(organization_id, 'purchases:manage'));

-- RLS Policies: Sales
create policy "Members read sales_orders" on public.sales_orders for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_orders" on public.sales_orders for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read sales_order_lines" on public.sales_order_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_order_lines" on public.sales_order_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read sales_invoices" on public.sales_invoices for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_invoices" on public.sales_invoices for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read sales_invoice_lines" on public.sales_invoice_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_invoice_lines" on public.sales_invoice_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read deliveries" on public.deliveries for select to authenticated using (private.is_org_member(organization_id));
create policy "Dispatchers write deliveries" on public.deliveries for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:dispatch') or private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'inventory:dispatch') or private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read delivery_lines" on public.delivery_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Dispatchers write delivery_lines" on public.delivery_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:dispatch') or private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'inventory:dispatch') or private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read sales_returns" on public.sales_returns for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_returns" on public.sales_returns for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read sales_return_lines" on public.sales_return_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales managers write sales_return_lines" on public.sales_return_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'sales:manage'));

-- RLS Policies: Finance
create policy "Members read payments" on public.payments for select to authenticated using (private.is_org_member(organization_id));
create policy "Collectors write payments" on public.payments for insert to authenticated
  with check (private.has_org_permission(organization_id, 'collections:record'));

create policy "Members read payment_allocations" on public.payment_allocations for select to authenticated using (private.is_org_member(organization_id));
create policy "Collectors insert payment_allocations" on public.payment_allocations for insert to authenticated
  with check (private.has_org_permission(organization_id, 'collections:record'));

create policy "Members read supplier_payments" on public.supplier_payments for select to authenticated using (private.is_org_member(organization_id));
create policy "Accountants write supplier_payments" on public.supplier_payments for insert to authenticated
  with check (private.has_org_permission(organization_id, 'payments:manage'));

create policy "Members read supplier_payment_allocations" on public.supplier_payment_allocations for select to authenticated using (private.is_org_member(organization_id));
create policy "Accountants insert supplier_payment_allocations" on public.supplier_payment_allocations for insert to authenticated
  with check (private.has_org_permission(organization_id, 'payments:manage'));

create policy "Members read cash_accounts" on public.cash_accounts for select to authenticated using (private.is_org_member(organization_id));
create policy "Cash managers write cash_accounts" on public.cash_accounts for all to authenticated
  using (private.has_org_permission(organization_id, 'cash:manage'))
  with check (private.has_org_permission(organization_id, 'cash:manage'));

create policy "Members read cash_sessions" on public.cash_sessions for select to authenticated using (private.is_org_member(organization_id));
create policy "Cash managers write cash_sessions" on public.cash_sessions for all to authenticated
  using (private.has_org_permission(organization_id, 'cash:manage'))
  with check (private.has_org_permission(organization_id, 'cash:manage'));

create policy "Members read cash_movements" on public.cash_movements for select to authenticated using (private.is_org_member(organization_id));

create policy "Members read expenses" on public.expenses for select to authenticated using (private.is_org_member(organization_id));
create policy "Cash managers write expenses" on public.expenses for all to authenticated
  using (private.has_org_permission(organization_id, 'cash:manage'))
  with check (private.has_org_permission(organization_id, 'cash:manage'));

create policy "Members read credit_notes" on public.credit_notes for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales or accountants write credit_notes" on public.credit_notes for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage') or private.has_org_permission(organization_id, 'collections:record'))
  with check (private.has_org_permission(organization_id, 'sales:manage') or private.has_org_permission(organization_id, 'collections:record'));

-- RLS Policies: Governance
create policy "Members read audit_logs" on public.audit_logs for select to authenticated using (private.is_org_member(organization_id));
create policy "Members insert audit_logs" on public.audit_logs for insert to authenticated with check (private.is_org_member(organization_id));

create policy "Members read document_sequences" on public.document_sequences for select to authenticated using (private.is_org_member(organization_id));

create policy "Members read import_jobs" on public.import_jobs for select to authenticated using (private.is_org_member(organization_id));
create policy "Import managers write import_jobs" on public.import_jobs for all to authenticated
  using (private.has_org_permission(organization_id, 'imports:manage'))
  with check (private.has_org_permission(organization_id, 'imports:manage'));

create policy "Members read import_errors" on public.import_errors for select to authenticated using (private.is_org_member(organization_id));
create policy "Import managers write import_errors" on public.import_errors for all to authenticated
  using (private.has_org_permission(organization_id, 'imports:manage'))
  with check (private.has_org_permission(organization_id, 'imports:manage'));

create policy "Members read attachments" on public.attachments for select to authenticated using (private.is_org_member(organization_id));
create policy "Members write attachments" on public.attachments for insert to authenticated with check (private.is_org_member(organization_id));
create policy "Members delete attachments" on public.attachments for delete to authenticated using (private.is_org_member(organization_id));

-- Storage Buckets (private buckets scoped by organization_id prefix)
insert into storage.buckets (id, name, public)
values
  ('attachments', 'attachments', false),
  ('imports', 'imports', false)
on conflict (id) do nothing;

create policy "Org members access storage attachments"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('attachments', 'imports')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and private.is_org_member(((storage.foldername(name))[1])::uuid)
  );

create policy "Org members upload storage attachments"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('attachments', 'imports')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and private.is_org_member(((storage.foldername(name))[1])::uuid)
  );

create policy "Org members update storage attachments"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('attachments', 'imports')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and private.is_org_member(((storage.foldername(name))[1])::uuid)
  );

create policy "Org members delete storage attachments"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('attachments', 'imports')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and private.is_org_member(((storage.foldername(name))[1])::uuid)
  );
