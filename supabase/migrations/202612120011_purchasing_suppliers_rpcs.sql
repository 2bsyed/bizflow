-- Purchasing, Suppliers, Payables & Performance Indexes Migration

alter table public.purchase_orders add column if not exists idempotency_key text;
alter table public.goods_receipts add column if not exists idempotency_key text;
alter table public.purchase_invoices add column if not exists idempotency_key text;
alter table public.purchase_returns add column if not exists idempotency_key text;

create unique index if not exists idx_purchase_orders_idempotency
  on public.purchase_orders(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_goods_receipts_idempotency
  on public.goods_receipts(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_purchase_invoices_idempotency
  on public.purchase_invoices(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_purchase_returns_idempotency
  on public.purchase_returns(organization_id, idempotency_key)
  where idempotency_key is not null;

-- Covering indexes for purchasing & payables lookups
create index if not exists idx_purchase_orders_org_supplier on public.purchase_orders(organization_id, supplier_id, order_date desc);
create index if not exists idx_purchase_order_lines_po on public.purchase_order_lines(purchase_order_id);
create index if not exists idx_goods_receipts_org_supplier on public.goods_receipts(organization_id, supplier_id, receipt_date desc);
create index if not exists idx_goods_receipt_lines_grn on public.goods_receipt_lines(goods_receipt_id);
create index if not exists idx_purchase_invoices_org_supplier on public.purchase_invoices(organization_id, supplier_id, invoice_date desc);
create index if not exists idx_purchase_invoice_lines_inv on public.purchase_invoice_lines(purchase_invoice_id);
create index if not exists idx_purchase_returns_org_supplier on public.purchase_returns(organization_id, supplier_id, return_date desc);
create index if not exists idx_purchase_return_lines_ret on public.purchase_return_lines(purchase_return_id);
create index if not exists idx_supplier_payments_org_supplier on public.supplier_payments(organization_id, supplier_id, payment_date desc);
create index if not exists idx_supplier_payment_alloc_pay on public.supplier_payment_allocations(supplier_payment_id);
create index if not exists idx_supplier_payment_alloc_inv on public.supplier_payment_allocations(purchase_invoice_id);

-- 1) Create Purchase Order (does NOT modify inventory)
create or replace function public.create_purchase_order(
  p_org_id uuid,
  p_supplier_id uuid,
  p_warehouse_id uuid,
  p_order_date date default current_date,
  p_expected_date date default null,
  p_notes text default null,
  p_status text default 'ISSUED',
  p_lines jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.purchase_orders%rowtype;
  v_supplier public.suppliers%rowtype;
  v_wh_exists boolean;
  v_po_id uuid;
  v_po_number text;
  v_status text;
  v_subtotal numeric(14, 2) := 0;
  v_line jsonb;
  v_product public.products%rowtype;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_cost numeric(14, 2);
  v_line_total numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not private.has_org_permission(p_org_id, 'purchases:manage') then
    raise exception 'Permission denied: purchases:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.purchase_orders
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'purchase_order_id', v_existing.id,
        'po_number', v_existing.po_number,
        'total_amount', v_existing.total_amount,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Purchase order requires at least one line item';
  end if;

  select * into v_supplier
  from public.suppliers
  where id = p_supplier_id and organization_id = p_org_id;
  if not found then
    raise exception 'Supplier not found in organization';
  end if;

  select exists(
    select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id and is_active = true
  ) into v_wh_exists;
  if not v_wh_exists then
    raise exception 'Active warehouse not found in organization';
  end if;

  v_status := case when p_status in ('DRAFT', 'ISSUED') then p_status else 'ISSUED' end;
  v_po_number := public.next_document_number(p_org_id, 'PURCHASE_ORDER', 'PO');

  insert into public.purchase_orders (
    organization_id, po_number, supplier_id, warehouse_id, status,
    order_date, expected_date, notes, idempotency_key, created_by
  )
  values (
    p_org_id, v_po_number, p_supplier_id, p_warehouse_id, v_status,
    coalesce(p_order_date, current_date), p_expected_date, p_notes, p_idempotency_key, v_user_id
  )
  returning id into v_po_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    select * into v_product
    from public.products
    where id = (v_line ->> 'product_id')::uuid and organization_id = p_org_id;
    if not found then
      raise exception 'Product not found in organization';
    end if;

    v_unit_id := coalesce((v_line ->> 'unit_id')::uuid, v_product.default_purchase_unit_id, v_product.base_unit_id);
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Line quantity must be positive';
    end if;

    v_factor := private.resolve_unit_conversion(p_org_id, v_product.id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);
    v_unit_cost := coalesce((v_line ->> 'unit_cost')::numeric, round(v_product.purchase_price * v_factor, 2));
    if v_unit_cost < 0 then
      raise exception 'Unit cost cannot be negative';
    end if;

    v_line_total := round(v_qty * v_unit_cost, 2);
    v_subtotal := v_subtotal + v_line_total;

    insert into public.purchase_order_lines (
      organization_id, purchase_order_id, product_id, unit_id,
      quantity, quantity_base, received_quantity_base, unit_cost, line_total
    )
    values (
      p_org_id, v_po_id, v_product.id, v_unit_id,
      v_qty, v_qty_base, 0, v_unit_cost, v_line_total
    );
  end loop;

  update public.purchase_orders
  set subtotal = v_subtotal,
      total_amount = v_subtotal,
      updated_at = timezone('utc', now())
  where id = v_po_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'purchase_order.created', 'purchase_order', v_po_id,
    jsonb_build_object('po_number', v_po_number, 'supplier_id', p_supplier_id, 'total_amount', v_subtotal)
  );

  return jsonb_build_object(
    'purchase_order_id', v_po_id,
    'po_number', v_po_number,
    'total_amount', v_subtotal,
    'status', v_status,
    'idempotent_replay', false
  );
end;
$$;

-- 2) Confirm Goods Receipt (PO-linked or direct, supports partial & damaged quantities, updates batches + stock + WAC)
create or replace function public.confirm_goods_receipt(
  p_org_id uuid,
  p_supplier_id uuid,
  p_warehouse_id uuid,
  p_purchase_order_id uuid default null,
  p_receipt_date date default current_date,
  p_notes text default null,
  p_lines jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.goods_receipts%rowtype;
  v_po public.purchase_orders%rowtype;
  v_grn_id uuid;
  v_grn_number text;
  v_line jsonb;
  v_po_line public.purchase_order_lines%rowtype;
  v_product public.products%rowtype;
  v_unit_id uuid;
  v_factor numeric(14, 4);
  v_rcv_qty numeric(14, 4);
  v_dmg_qty numeric(14, 4);
  v_rcv_base numeric(14, 4);
  v_dmg_base numeric(14, 4);
  v_unit_cost numeric(14, 2);
  v_unit_cost_base numeric(14, 4);
  v_line_total numeric(14, 2);
  v_batch_num text;
  v_expiry date;
  v_batch_id uuid;
  v_total_qty_base numeric(14, 4) := 0;
  v_total_value numeric(14, 2) := 0;
  v_total_ordered numeric(14, 4);
  v_total_received numeric(14, 4);
  v_new_po_status text;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not (
    private.has_org_permission(p_org_id, 'inventory:receive')
    or private.has_org_permission(p_org_id, 'purchases:manage')
  ) then
    raise exception 'Permission denied: inventory:receive or purchases:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.goods_receipts
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'goods_receipt_id', v_existing.id,
        'grn_number', v_existing.grn_number,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Goods receipt requires at least one item';
  end if;

  if not exists(select 1 from public.suppliers where id = p_supplier_id and organization_id = p_org_id) then
    raise exception 'Supplier not found in organization';
  end if;

  if not exists(select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id and is_active = true) then
    raise exception 'Active warehouse not found in organization';
  end if;

  if p_purchase_order_id is not null then
    select * into v_po
    from public.purchase_orders
    where id = p_purchase_order_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Purchase order not found in organization';
    end if;
    if v_po.status = 'CANCELLED' then
      raise exception 'Cannot receive goods against a cancelled purchase order';
    end if;
  end if;

  v_grn_number := public.next_document_number(p_org_id, 'GOODS_RECEIPT', 'GRN');

  insert into public.goods_receipts (
    organization_id, grn_number, purchase_order_id, supplier_id, warehouse_id,
    status, receipt_date, notes, idempotency_key, created_by, confirmed_by, confirmed_at
  )
  values (
    p_org_id, v_grn_number, p_purchase_order_id, p_supplier_id, p_warehouse_id,
    'CONFIRMED', coalesce(p_receipt_date, current_date), p_notes, p_idempotency_key,
    v_user_id, v_user_id, timezone('utc', now())
  )
  returning id into v_grn_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    select * into v_product
    from public.products
    where id = (v_line ->> 'product_id')::uuid and organization_id = p_org_id;
    if not found then
      raise exception 'Product not found in organization';
    end if;

    v_unit_id := coalesce((v_line ->> 'unit_id')::uuid, v_product.default_purchase_unit_id, v_product.base_unit_id);
    v_factor := private.resolve_unit_conversion(p_org_id, v_product.id, v_unit_id);

    v_rcv_qty := coalesce((v_line ->> 'received_quantity')::numeric, 0);
    v_dmg_qty := coalesce((v_line ->> 'damaged_quantity')::numeric, 0);
    if v_rcv_qty < 0 or v_dmg_qty < 0 or (v_rcv_qty + v_dmg_qty) <= 0 then
      raise exception 'Received and damaged quantities must be non-negative with positive total';
    end if;

    v_rcv_base := round(v_rcv_qty * v_factor, 4);
    v_dmg_base := round(v_dmg_qty * v_factor, 4);
    v_unit_cost := coalesce((v_line ->> 'unit_cost')::numeric, round(v_product.purchase_price * v_factor, 2));
    if v_unit_cost < 0 then
      raise exception 'Unit cost cannot be negative';
    end if;
    v_unit_cost_base := round(v_unit_cost / v_factor, 4);
    v_line_total := round(v_rcv_qty * v_unit_cost, 2);

    v_batch_num := nullif(trim(coalesce(v_line ->> 'batch_number', '')), '');
    if v_batch_num is null then
      v_batch_num := v_grn_number || '-' || upper(left(v_product.sku, 8));
    end if;
    v_expiry := nullif(trim(coalesce(v_line ->> 'expiry_date', '')), '')::date;

    insert into public.product_batches (
      organization_id, product_id, batch_number, expiry_date, unit_cost
    )
    values (
      p_org_id, v_product.id, v_batch_num, v_expiry, v_unit_cost_base
    )
    on conflict (organization_id, product_id, batch_number) do update
      set expiry_date = coalesce(excluded.expiry_date, public.product_batches.expiry_date),
          unit_cost = excluded.unit_cost,
          updated_at = timezone('utc', now())
    returning id into v_batch_id;

    insert into public.goods_receipt_lines (
      organization_id, goods_receipt_id, purchase_order_line_id, product_id, unit_id,
      batch_number, expiry_date, received_quantity, received_quantity_base,
      damaged_quantity_base, unit_cost, line_total
    )
    values (
      p_org_id, v_grn_id, nullif(v_line ->> 'purchase_order_line_id', '')::uuid,
      v_product.id, v_unit_id, v_batch_num, v_expiry,
      v_rcv_qty, v_rcv_base, v_dmg_base, v_unit_cost, v_line_total
    );

    -- Only saleable received units increase stock_balances
    if v_rcv_base > 0 then
      perform public.post_stock_movement(
        p_org_id,
        p_warehouse_id,
        v_product.id,
        v_batch_id,
        'PURCHASE_RECEIPT',
        v_rcv_base,
        v_unit_cost_base,
        'GOODS_RECEIPT',
        v_grn_id,
        v_grn_number,
        case when v_dmg_base > 0 then 'Damaged qty excluded: ' || v_dmg_base::text || ' base units' else p_notes end,
        false
      );
    end if;

    -- Update PO line progress if linked
    if (v_line ->> 'purchase_order_line_id') is not null and (v_line ->> 'purchase_order_line_id') <> '' then
      select * into v_po_line
      from public.purchase_order_lines
      where id = (v_line ->> 'purchase_order_line_id')::uuid
        and organization_id = p_org_id
      for update;
      if found then
        if (v_po_line.received_quantity_base + v_rcv_base + v_dmg_base) > (v_po_line.quantity_base + 0.0001) then
          raise exception 'Cannot receive more than ordered quantity for product %', v_product.name;
        end if;
        update public.purchase_order_lines
        set received_quantity_base = received_quantity_base + v_rcv_base + v_dmg_base
        where id = v_po_line.id;
      end if;
    end if;

    v_total_qty_base := v_total_qty_base + v_rcv_base;
    v_total_value := v_total_value + v_line_total;
  end loop;

  if p_purchase_order_id is not null then
    select coalesce(sum(quantity_base), 0), coalesce(sum(received_quantity_base), 0)
    into v_total_ordered, v_total_received
    from public.purchase_order_lines
    where purchase_order_id = p_purchase_order_id;

    v_new_po_status := case
      when v_total_received >= v_total_ordered and v_total_ordered > 0 then 'RECEIVED'
      when v_total_received > 0 then 'PARTIALLY_RECEIVED'
      else v_po.status
    end;

    update public.purchase_orders
    set status = v_new_po_status,
        updated_at = timezone('utc', now())
    where id = p_purchase_order_id;
  end if;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'goods_receipt.confirmed', 'goods_receipt', v_grn_id,
    jsonb_build_object(
      'grn_number', v_grn_number,
      'purchase_order_id', p_purchase_order_id,
      'quantity_base_received', v_total_qty_base,
      'total_value', v_total_value
    )
  );

  return jsonb_build_object(
    'goods_receipt_id', v_grn_id,
    'grn_number', v_grn_number,
    'quantity_base_received', v_total_qty_base,
    'total_value', v_total_value,
    'idempotent_replay', false
  );
end;
$$;

-- 3) Create Purchase Invoice (adds supplier payable liability atomically)
create or replace function public.create_purchase_invoice(
  p_org_id uuid,
  p_supplier_id uuid,
  p_purchase_order_id uuid default null,
  p_goods_receipt_id uuid default null,
  p_supplier_invoice_ref text default null,
  p_invoice_date date default current_date,
  p_due_date date default null,
  p_notes text default null,
  p_lines jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.purchase_invoices%rowtype;
  v_supplier public.suppliers%rowtype;
  v_inv_id uuid;
  v_inv_number text;
  v_due_date date;
  v_subtotal numeric(14, 2) := 0;
  v_lines jsonb := p_lines;
  v_line jsonb;
  v_product public.products%rowtype;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_cost numeric(14, 2);
  v_line_total numeric(14, 2);
  v_new_balance numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not private.has_org_permission(p_org_id, 'purchases:manage') then
    raise exception 'Permission denied: purchases:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.purchase_invoices
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'purchase_invoice_id', v_existing.id,
        'invoice_number', v_existing.invoice_number,
        'total_amount', v_existing.total_amount,
        'idempotent_replay', true
      );
    end if;
  end if;

  select * into v_supplier
  from public.suppliers
  where id = p_supplier_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Supplier not found in organization';
  end if;

  if (v_lines is null or jsonb_array_length(v_lines) = 0) and p_goods_receipt_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', grl.product_id,
      'unit_id', grl.unit_id,
      'quantity', grl.received_quantity,
      'unit_cost', grl.unit_cost
    )), '[]'::jsonb) into v_lines
    from public.goods_receipt_lines grl
    where grl.goods_receipt_id = p_goods_receipt_id
      and grl.organization_id = p_org_id
      and grl.received_quantity > 0;
  elsif (v_lines is null or jsonb_array_length(v_lines) = 0) and p_purchase_order_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', pol.product_id,
      'unit_id', pol.unit_id,
      'quantity', pol.quantity,
      'unit_cost', pol.unit_cost
    )), '[]'::jsonb) into v_lines
    from public.purchase_order_lines pol
    where pol.purchase_order_id = p_purchase_order_id
      and pol.organization_id = p_org_id;
  end if;

  if v_lines is null or jsonb_array_length(v_lines) = 0 then
    raise exception 'Purchase invoice requires at least one billable line';
  end if;

  v_inv_number := public.next_document_number(p_org_id, 'PURCHASE_INVOICE', 'PINV');
  v_due_date := coalesce(
    p_due_date,
    coalesce(p_invoice_date, current_date) + coalesce(v_supplier.payment_terms_days, 0)
  );

  insert into public.purchase_invoices (
    organization_id, invoice_number, supplier_invoice_ref, supplier_id,
    purchase_order_id, goods_receipt_id, status, invoice_date, due_date,
    notes, idempotency_key, created_by
  )
  values (
    p_org_id, v_inv_number, nullif(trim(coalesce(p_supplier_invoice_ref, '')), ''),
    p_supplier_id, p_purchase_order_id, p_goods_receipt_id,
    'POSTED', coalesce(p_invoice_date, current_date), v_due_date,
    p_notes, p_idempotency_key, v_user_id
  )
  returning id into v_inv_id;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    select * into v_product
    from public.products
    where id = (v_line ->> 'product_id')::uuid and organization_id = p_org_id;
    if not found then
      raise exception 'Product not found in organization';
    end if;

    v_unit_id := coalesce((v_line ->> 'unit_id')::uuid, v_product.default_purchase_unit_id, v_product.base_unit_id);
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Invoice line quantity must be positive';
    end if;
    v_factor := private.resolve_unit_conversion(p_org_id, v_product.id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);
    v_unit_cost := coalesce((v_line ->> 'unit_cost')::numeric, round(v_product.purchase_price * v_factor, 2));
    v_line_total := round(v_qty * v_unit_cost, 2);
    v_subtotal := v_subtotal + v_line_total;

    insert into public.purchase_invoice_lines (
      organization_id, purchase_invoice_id, product_id, unit_id,
      quantity, quantity_base, unit_cost, line_total
    )
    values (
      p_org_id, v_inv_id, v_product.id, v_unit_id,
      v_qty, v_qty_base, v_unit_cost, v_line_total
    );
  end loop;

  update public.purchase_invoices
  set subtotal = v_subtotal,
      total_amount = v_subtotal,
      updated_at = timezone('utc', now())
  where id = v_inv_id;

  v_new_balance := round(v_supplier.outstanding_balance + v_subtotal, 2);
  update public.suppliers
  set outstanding_balance = v_new_balance,
      updated_at = timezone('utc', now())
  where id = p_supplier_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'purchase_invoice.posted', 'purchase_invoice', v_inv_id,
    jsonb_build_object(
      'invoice_number', v_inv_number,
      'supplier_id', p_supplier_id,
      'total_amount', v_subtotal,
      'supplier_outstanding_balance', v_new_balance
    )
  );

  return jsonb_build_object(
    'purchase_invoice_id', v_inv_id,
    'invoice_number', v_inv_number,
    'total_amount', v_subtotal,
    'supplier_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

-- 4) Record Supplier Payment & Multi-Invoice Allocations (idempotent)
create or replace function public.record_supplier_payment(
  p_org_id uuid,
  p_supplier_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_date date default current_date,
  p_reference_number text default null,
  p_notes text default null,
  p_allocations jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.supplier_payments%rowtype;
  v_supplier public.suppliers%rowtype;
  v_payment_id uuid;
  v_payment_number text;
  v_alloc jsonb;
  v_inv public.purchase_invoices%rowtype;
  v_alloc_amt numeric(14, 2);
  v_allocated_sum numeric(14, 2) := 0;
  v_new_balance numeric(14, 2);
  v_new_paid numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not private.has_org_permission(p_org_id, 'payments:manage') then
    raise exception 'Permission denied: payments:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.supplier_payments
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      select outstanding_balance into v_new_balance from public.suppliers where id = p_supplier_id;
      return jsonb_build_object(
        'supplier_payment_id', v_existing.id,
        'payment_number', v_existing.payment_number,
        'amount', v_existing.amount,
        'allocated_amount', v_existing.allocated_amount,
        'supplier_outstanding_balance', v_new_balance,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  if p_payment_method not in ('CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE') then
    raise exception 'Invalid payment method';
  end if;

  select * into v_supplier
  from public.suppliers
  where id = p_supplier_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Supplier not found in organization';
  end if;

  v_payment_number := public.next_document_number(p_org_id, 'SUPPLIER_PAYMENT', 'SPAY');

  insert into public.supplier_payments (
    organization_id, payment_number, supplier_id, payment_method,
    amount, allocated_amount, payment_date, reference_number,
    idempotency_key, status, notes, created_by
  )
  values (
    p_org_id, v_payment_number, p_supplier_id, p_payment_method,
    round(p_amount, 2), 0, coalesce(p_payment_date, current_date), p_reference_number,
    p_idempotency_key, 'POSTED', p_notes, v_user_id
  )
  returning id into v_payment_id;

  if p_allocations is not null and jsonb_array_length(p_allocations) > 0 then
    for v_alloc in select * from jsonb_array_elements(p_allocations) loop
      v_alloc_amt := round((v_alloc ->> 'amount')::numeric, 2);
      if v_alloc_amt is null or v_alloc_amt <= 0 then
        continue;
      end if;
      v_allocated_sum := v_allocated_sum + v_alloc_amt;
      if v_allocated_sum > round(p_amount, 2) then
        raise exception 'Allocated total exceeds payment amount';
      end if;

      select * into v_inv
      from public.purchase_invoices
      where id = (v_alloc ->> 'purchase_invoice_id')::uuid
        and organization_id = p_org_id
        and supplier_id = p_supplier_id
      for update;
      if not found then
        raise exception 'Purchase invoice not found for supplier';
      end if;

      if v_alloc_amt > round(v_inv.total_amount - v_inv.paid_amount, 2) then
        raise exception 'Allocation exceeds remaining payable on bill %', v_inv.invoice_number;
      end if;

      insert into public.supplier_payment_allocations (
        organization_id, supplier_payment_id, purchase_invoice_id, amount
      )
      values (
        p_org_id, v_payment_id, v_inv.id, v_alloc_amt
      );

      v_new_paid := round(v_inv.paid_amount + v_alloc_amt, 2);
      update public.purchase_invoices
      set paid_amount = v_new_paid,
          status = case when v_new_paid >= total_amount then 'PAID' else 'PARTIALLY_PAID' end,
          updated_at = timezone('utc', now())
      where id = v_inv.id;
    end loop;
  end if;

  update public.supplier_payments
  set allocated_amount = v_allocated_sum,
      updated_at = timezone('utc', now())
  where id = v_payment_id;

  v_new_balance := greatest(round(v_supplier.outstanding_balance - round(p_amount, 2), 2), 0);
  update public.suppliers
  set outstanding_balance = v_new_balance,
      updated_at = timezone('utc', now())
  where id = p_supplier_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'supplier_payment.recorded', 'supplier_payment', v_payment_id,
    jsonb_build_object(
      'payment_number', v_payment_number,
      'supplier_id', p_supplier_id,
      'amount', round(p_amount, 2),
      'allocated_amount', v_allocated_sum,
      'supplier_outstanding_balance', v_new_balance
    )
  );

  return jsonb_build_object(
    'supplier_payment_id', v_payment_id,
    'payment_number', v_payment_number,
    'amount', round(p_amount, 2),
    'allocated_amount', v_allocated_sum,
    'supplier_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

-- 5) Create Purchase Return (deducts inventory via stock movement and reduces supplier balance)
create or replace function public.create_purchase_return(
  p_org_id uuid,
  p_supplier_id uuid,
  p_warehouse_id uuid,
  p_purchase_invoice_id uuid default null,
  p_return_date date default current_date,
  p_reason text default null,
  p_lines jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.purchase_returns%rowtype;
  v_supplier public.suppliers%rowtype;
  v_ret_id uuid;
  v_ret_number text;
  v_total_amount numeric(14, 2) := 0;
  v_line jsonb;
  v_product public.products%rowtype;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_cost numeric(14, 2);
  v_unit_cost_base numeric(14, 4);
  v_line_total numeric(14, 2);
  v_batch_id uuid;
  v_new_balance numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not private.has_org_permission(p_org_id, 'purchases:manage') then
    raise exception 'Permission denied: purchases:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.purchase_returns
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'purchase_return_id', v_existing.id,
        'return_number', v_existing.return_number,
        'total_amount', v_existing.total_amount,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Purchase return requires at least one line item';
  end if;

  select * into v_supplier
  from public.suppliers
  where id = p_supplier_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Supplier not found in organization';
  end if;

  v_ret_number := public.next_document_number(p_org_id, 'PURCHASE_RETURN', 'PRET');

  insert into public.purchase_returns (
    organization_id, return_number, supplier_id, warehouse_id,
    purchase_invoice_id, status, return_date, reason, idempotency_key, created_by
  )
  values (
    p_org_id, v_ret_number, p_supplier_id, p_warehouse_id,
    p_purchase_invoice_id, 'POSTED', coalesce(p_return_date, current_date),
    p_reason, p_idempotency_key, v_user_id
  )
  returning id into v_ret_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    select * into v_product
    from public.products
    where id = (v_line ->> 'product_id')::uuid and organization_id = p_org_id;
    if not found then
      raise exception 'Product not found in organization';
    end if;

    v_unit_id := coalesce((v_line ->> 'unit_id')::uuid, v_product.default_purchase_unit_id, v_product.base_unit_id);
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Return quantity must be positive';
    end if;

    v_factor := private.resolve_unit_conversion(p_org_id, v_product.id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);
    v_unit_cost := coalesce((v_line ->> 'unit_cost')::numeric, round(v_product.purchase_price * v_factor, 2));
    v_unit_cost_base := round(v_unit_cost / v_factor, 4);
    v_line_total := round(v_qty * v_unit_cost, 2);
    v_batch_id := nullif(v_line ->> 'batch_id', '')::uuid;

    if v_batch_id is null then
      select sb.batch_id into v_batch_id
      from public.stock_balances sb
      where sb.organization_id = p_org_id
        and sb.warehouse_id = p_warehouse_id
        and sb.product_id = v_product.id
        and sb.quantity_on_hand >= v_qty_base
      order by sb.updated_at asc
      limit 1;
    end if;

    perform public.post_stock_movement(
      p_org_id,
      p_warehouse_id,
      v_product.id,
      v_batch_id,
      'PURCHASE_RETURN',
      v_qty_base,
      v_unit_cost_base,
      'PURCHASE_RETURN',
      v_ret_id,
      v_ret_number,
      p_reason,
      false
    );

    insert into public.purchase_return_lines (
      organization_id, purchase_return_id, product_id, batch_id, unit_id,
      quantity, quantity_base, unit_cost, line_total
    )
    values (
      p_org_id, v_ret_id, v_product.id, v_batch_id, v_unit_id,
      v_qty, v_qty_base, v_unit_cost, v_line_total
    );

    v_total_amount := v_total_amount + v_line_total;
  end loop;

  update public.purchase_returns
  set total_amount = v_total_amount,
      updated_at = timezone('utc', now())
  where id = v_ret_id;

  v_new_balance := greatest(round(v_supplier.outstanding_balance - v_total_amount, 2), 0);
  update public.suppliers
  set outstanding_balance = v_new_balance,
      updated_at = timezone('utc', now())
  where id = p_supplier_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'purchase_return.posted', 'purchase_return', v_ret_id,
    jsonb_build_object(
      'return_number', v_ret_number,
      'supplier_id', p_supplier_id,
      'total_amount', v_total_amount,
      'supplier_outstanding_balance', v_new_balance
    )
  );

  return jsonb_build_object(
    'purchase_return_id', v_ret_id,
    'return_number', v_ret_number,
    'total_amount', v_total_amount,
    'supplier_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

-- Restrict direct execution from public & anon roles
revoke execute on function public.create_purchase_order(uuid, uuid, uuid, date, date, text, text, jsonb, text) from public, anon;
grant execute on function public.create_purchase_order(uuid, uuid, uuid, date, date, text, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.confirm_goods_receipt(uuid, uuid, uuid, uuid, date, text, jsonb, text) from public, anon;
grant execute on function public.confirm_goods_receipt(uuid, uuid, uuid, uuid, date, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.create_purchase_invoice(uuid, uuid, uuid, uuid, text, date, date, text, jsonb, text) from public, anon;
grant execute on function public.create_purchase_invoice(uuid, uuid, uuid, uuid, text, date, date, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.record_supplier_payment(uuid, uuid, numeric, text, date, text, text, jsonb, text) from public, anon;
grant execute on function public.record_supplier_payment(uuid, uuid, numeric, text, date, text, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.create_purchase_return(uuid, uuid, uuid, uuid, date, text, jsonb, text) from public, anon;
grant execute on function public.create_purchase_return(uuid, uuid, uuid, uuid, date, text, jsonb, text) to authenticated, service_role;
