-- Milestone 2: Master Data & Inventory Tables with RLS

-- Brands
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  code text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, name)
);

-- Product Categories
create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  parent_id uuid references public.product_categories(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, name)
);

-- Canonical & Packaging Units
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  short_code text not null,
  is_base boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, short_code)
);

-- Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sku text not null,
  barcode text,
  name text not null,
  description text,
  brand_id uuid references public.brands(id) on delete set null,
  category_id uuid references public.product_categories(id) on delete set null,
  base_unit_id uuid not null references public.units(id),
  default_purchase_unit_id uuid references public.units(id),
  default_selling_unit_id uuid references public.units(id),
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(14, 2) not null default 0 check (selling_price >= 0),
  reorder_threshold numeric(14, 4) not null default 0 check (reorder_threshold >= 0),
  track_batches boolean not null default true,
  track_expiry boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, sku)
);

create index if not exists idx_products_org_name on public.products(organization_id, name);
create index if not exists idx_products_org_barcode on public.products(organization_id, barcode) where barcode is not null;

-- Product Unit Conversions (e.g. 1 Carton = 24 Packets, 1 Packet = 1 Base Unit)
create table if not exists public.product_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  unit_id uuid not null references public.units(id),
  conversion_factor numeric(14, 4) not null check (conversion_factor > 0),
  is_purchase_unit boolean not null default true,
  is_selling_unit boolean not null default true,
  purchase_price numeric(14, 2),
  selling_price numeric(14, 2),
  barcode text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (product_id, unit_id)
);

-- Warehouses
create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  address text,
  city text,
  manager_name text,
  phone text,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, code)
);

-- Price Lists
create table if not exists public.price_lists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, name)
);

create table if not exists public.price_list_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  price_list_id uuid not null references public.price_lists(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  unit_id uuid references public.units(id),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (price_list_id, product_id)
);

-- Customers (Retailers)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  owner_name text,
  phone text,
  email text,
  address text,
  territory text,
  price_list_id uuid references public.price_lists(id) on delete set null,
  assigned_sales_rep_id uuid references auth.users(id) on delete set null,
  credit_limit numeric(14, 2) not null default 0 check (credit_limit >= 0),
  payment_terms_days integer not null default 0 check (payment_terms_days >= 0),
  opening_balance numeric(14, 2) not null default 0,
  outstanding_balance numeric(14, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, code)
);

create index if not exists idx_customers_org_name on public.customers(organization_id, name);
create index if not exists idx_customers_org_territory on public.customers(organization_id, territory);

-- Suppliers (Manufacturers / Principal Distributors)
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  payment_terms_days integer not null default 0 check (payment_terms_days >= 0),
  opening_balance numeric(14, 2) not null default 0,
  outstanding_balance numeric(14, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, code)
);

create index if not exists idx_suppliers_org_name on public.suppliers(organization_id, name);

-- Product Batches (Batch & Expiry Tracking)
create table if not exists public.product_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  batch_number text not null,
  manufactured_date date,
  expiry_date date,
  unit_cost numeric(14, 4) not null default 0 check (unit_cost >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, product_id, batch_number)
);

create index if not exists idx_product_batches_expiry on public.product_batches(organization_id, expiry_date) where expiry_date is not null;

-- Immutable Stock Movement Ledger
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  warehouse_id uuid not null references public.warehouses(id),
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  movement_type text not null check (movement_type in (
    'OPENING_STOCK',
    'PURCHASE_RECEIPT',
    'SALE_DISPATCH',
    'SALES_RETURN',
    'PURCHASE_RETURN',
    'TRANSFER_IN',
    'TRANSFER_OUT',
    'DAMAGE',
    'EXPIRY_WRITEOFF',
    'ADJUSTMENT_IN',
    'ADJUSTMENT_OUT'
  )),
  quantity_base numeric(14, 4) not null,
  unit_cost numeric(14, 4) not null default 0,
  total_cost numeric(14, 2) not null default 0,
  reference_type text,
  reference_id uuid,
  reference_number text,
  notes text,
  created_by uuid references auth.users(id),
  occurred_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_stock_movements_org_prod_wh on public.stock_movements(organization_id, product_id, warehouse_id, occurred_at desc);
create index if not exists idx_stock_movements_ref on public.stock_movements(organization_id, reference_type, reference_id);

-- Transactional Stock Balances Projection
create table if not exists public.stock_balances (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  warehouse_id uuid not null references public.warehouses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  batch_id uuid references public.product_batches(id) on delete cascade,
  quantity_on_hand numeric(14, 4) not null default 0,
  quantity_reserved numeric(14, 4) not null default 0,
  weighted_avg_cost numeric(14, 4) not null default 0,
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_stock_balances_unique_key
  on public.stock_balances(organization_id, warehouse_id, product_id, coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists idx_stock_balances_org_prod on public.stock_balances(organization_id, product_id);

-- Stock Reservations
create table if not exists public.stock_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  warehouse_id uuid not null references public.warehouses(id),
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  sales_order_id uuid,
  quantity_base numeric(14, 4) not null check (quantity_base > 0),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'FULFILLED', 'RELEASED')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Stock Transfers
create table if not exists public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transfer_number text not null,
  from_warehouse_id uuid not null references public.warehouses(id),
  to_warehouse_id uuid not null references public.warehouses(id),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'COMPLETED', 'CANCELLED')),
  transfer_date date not null default current_date,
  notes text,
  created_by uuid references auth.users(id),
  completed_by uuid references auth.users(id),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, transfer_number),
  check (from_warehouse_id <> to_warehouse_id)
);

create table if not exists public.stock_transfer_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transfer_id uuid not null references public.stock_transfers(id) on delete cascade,
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  unit_id uuid not null references public.units(id),
  quantity numeric(14, 4) not null check (quantity > 0),
  quantity_base numeric(14, 4) not null check (quantity_base > 0)
);

-- Stock Adjustments & Physical Stock Counts
create table if not exists public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  adjustment_number text not null,
  warehouse_id uuid not null references public.warehouses(id),
  reason_type text not null check (reason_type in ('PHYSICAL_COUNT', 'DAMAGE', 'EXPIRY_WRITEOFF', 'OPENING_STOCK', 'CORRECTION')),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'POSTED', 'CANCELLED')),
  adjustment_date date not null default current_date,
  notes text,
  created_by uuid references auth.users(id),
  posted_by uuid references auth.users(id),
  posted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, adjustment_number)
);

create table if not exists public.stock_adjustment_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  adjustment_id uuid not null references public.stock_adjustments(id) on delete cascade,
  product_id uuid not null references public.products(id),
  batch_id uuid references public.product_batches(id),
  expected_quantity_base numeric(14, 4),
  counted_quantity_base numeric(14, 4),
  delta_quantity_base numeric(14, 4) not null,
  unit_cost numeric(14, 4) not null default 0,
  notes text
);

-- Updated-at triggers
create trigger set_brands_updated_at before update on public.brands for each row execute function private.set_updated_at();
create trigger set_product_categories_updated_at before update on public.product_categories for each row execute function private.set_updated_at();
create trigger set_units_updated_at before update on public.units for each row execute function private.set_updated_at();
create trigger set_products_updated_at before update on public.products for each row execute function private.set_updated_at();
create trigger set_product_units_updated_at before update on public.product_units for each row execute function private.set_updated_at();
create trigger set_warehouses_updated_at before update on public.warehouses for each row execute function private.set_updated_at();
create trigger set_price_lists_updated_at before update on public.price_lists for each row execute function private.set_updated_at();
create trigger set_price_list_items_updated_at before update on public.price_list_items for each row execute function private.set_updated_at();
create trigger set_customers_updated_at before update on public.customers for each row execute function private.set_updated_at();
create trigger set_suppliers_updated_at before update on public.suppliers for each row execute function private.set_updated_at();
create trigger set_product_batches_updated_at before update on public.product_batches for each row execute function private.set_updated_at();
create trigger set_stock_balances_updated_at before update on public.stock_balances for each row execute function private.set_updated_at();
create trigger set_stock_reservations_updated_at before update on public.stock_reservations for each row execute function private.set_updated_at();
create trigger set_stock_transfers_updated_at before update on public.stock_transfers for each row execute function private.set_updated_at();
create trigger set_stock_adjustments_updated_at before update on public.stock_adjustments for each row execute function private.set_updated_at();

-- Enable RLS
alter table public.brands enable row level security;
alter table public.product_categories enable row level security;
alter table public.units enable row level security;
alter table public.products enable row level security;
alter table public.product_units enable row level security;
alter table public.warehouses enable row level security;
alter table public.price_lists enable row level security;
alter table public.price_list_items enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.product_batches enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_balances enable row level security;
alter table public.stock_reservations enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_lines enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.stock_adjustment_lines enable row level security;

-- RLS Policies (tenant-scoped + permission-checked)
create policy "Members read brands" on public.brands for select to authenticated using (private.is_org_member(organization_id));
create policy "Product managers write brands" on public.brands for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage'));

create policy "Members read categories" on public.product_categories for select to authenticated using (private.is_org_member(organization_id));
create policy "Product managers write categories" on public.product_categories for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage'));

create policy "Members read units" on public.units for select to authenticated using (private.is_org_member(organization_id));
create policy "Product managers write units" on public.units for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage'));

create policy "Members read products" on public.products for select to authenticated using (private.is_org_member(organization_id));
create policy "Product managers write products" on public.products for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage'));

create policy "Members read product_units" on public.product_units for select to authenticated using (private.is_org_member(organization_id));
create policy "Product managers write product_units" on public.product_units for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage'));

create policy "Members read warehouses" on public.warehouses for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory or settings managers write warehouses" on public.warehouses for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:adjust') or private.has_org_permission(organization_id, 'settings:manage'))
  with check (private.has_org_permission(organization_id, 'inventory:adjust') or private.has_org_permission(organization_id, 'settings:manage'));

create policy "Members read price_lists" on public.price_lists for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales or product managers write price_lists" on public.price_lists for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage') or private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage') or private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read price_list_items" on public.price_list_items for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales or product managers write price_list_items" on public.price_list_items for all to authenticated
  using (private.has_org_permission(organization_id, 'products:manage') or private.has_org_permission(organization_id, 'sales:manage'))
  with check (private.has_org_permission(organization_id, 'products:manage') or private.has_org_permission(organization_id, 'sales:manage'));

create policy "Members read customers" on public.customers for select to authenticated
  using (
    private.is_org_member(organization_id)
    and (
      private.get_org_role(organization_id) <> 'SALES_REPRESENTATIVE'
      or assigned_sales_rep_id is null
      or assigned_sales_rep_id = (select auth.uid())
    )
  );
create policy "Customer managers write customers" on public.customers for all to authenticated
  using (private.has_org_permission(organization_id, 'customers:manage'))
  with check (private.has_org_permission(organization_id, 'customers:manage'));

create policy "Members read suppliers" on public.suppliers for select to authenticated using (private.is_org_member(organization_id));
create policy "Supplier managers write suppliers" on public.suppliers for all to authenticated
  using (private.has_org_permission(organization_id, 'suppliers:manage'))
  with check (private.has_org_permission(organization_id, 'suppliers:manage'));

create policy "Members read product_batches" on public.product_batches for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory managers write product_batches" on public.product_batches for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'inventory:adjust'))
  with check (private.has_org_permission(organization_id, 'inventory:receive') or private.has_org_permission(organization_id, 'inventory:adjust'));

-- Stock movements are append-only: SELECT only for members (writes happen via SECURITY DEFINER ledger RPCs or authorized insert)
create policy "Members read stock_movements" on public.stock_movements for select to authenticated using (private.is_org_member(organization_id));

create policy "Members read stock_balances" on public.stock_balances for select to authenticated using (private.is_org_member(organization_id));

create policy "Members read stock_reservations" on public.stock_reservations for select to authenticated using (private.is_org_member(organization_id));
create policy "Sales or inventory managers write stock_reservations" on public.stock_reservations for all to authenticated
  using (private.has_org_permission(organization_id, 'sales:manage') or private.has_org_permission(organization_id, 'inventory:dispatch'))
  with check (private.has_org_permission(organization_id, 'sales:manage') or private.has_org_permission(organization_id, 'inventory:dispatch'));

create policy "Members read stock_transfers" on public.stock_transfers for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory managers write stock_transfers" on public.stock_transfers for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:adjust'))
  with check (private.has_org_permission(organization_id, 'inventory:adjust'));

create policy "Members read stock_transfer_lines" on public.stock_transfer_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory managers write stock_transfer_lines" on public.stock_transfer_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:adjust'))
  with check (private.has_org_permission(organization_id, 'inventory:adjust'));

create policy "Members read stock_adjustments" on public.stock_adjustments for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory managers write stock_adjustments" on public.stock_adjustments for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:adjust'))
  with check (private.has_org_permission(organization_id, 'inventory:adjust'));

create policy "Members read stock_adjustment_lines" on public.stock_adjustment_lines for select to authenticated using (private.is_org_member(organization_id));
create policy "Inventory managers write stock_adjustment_lines" on public.stock_adjustment_lines for all to authenticated
  using (private.has_org_permission(organization_id, 'inventory:adjust'))
  with check (private.has_org_permission(organization_id, 'inventory:adjust'));
