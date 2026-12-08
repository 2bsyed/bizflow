-- Milestone 5 Part 1: Sales Orders, Customer Pricing, Credit Checks, Invoices, and Partial/Multiple Deliveries

alter table public.sales_orders add column if not exists idempotency_key text;
alter table public.sales_invoices add column if not exists idempotency_key text;
alter table public.deliveries add column if not exists idempotency_key text;
alter table public.sales_returns add column if not exists idempotency_key text;
alter table public.credit_notes add column if not exists idempotency_key text;

create unique index if not exists idx_sales_orders_idempotency
  on public.sales_orders(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_sales_invoices_idempotency
  on public.sales_invoices(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_deliveries_idempotency
  on public.deliveries(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_sales_returns_idempotency
  on public.sales_returns(organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_credit_notes_idempotency
  on public.credit_notes(organization_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.resolve_customer_unit_price(
  p_org_id uuid,
  p_customer_id uuid,
  p_product_id uuid,
  p_unit_id uuid
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_price_list_id uuid;
  v_product public.products%rowtype;
  v_pli public.price_list_items%rowtype;
  v_target_factor numeric(14, 4);
  v_pli_factor numeric(14, 4);
  v_pu_price numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null or not private.is_org_member(p_org_id) then
    raise exception 'Permission denied';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and organization_id = p_org_id;
  if not found then
    raise exception 'Product not found in organization';
  end if;

  v_target_factor := private.resolve_unit_conversion(p_org_id, p_product_id, coalesce(p_unit_id, v_product.base_unit_id));

  select price_list_id into v_price_list_id
  from public.customers
  where id = p_customer_id and organization_id = p_org_id;

  if v_price_list_id is null then
    select id into v_price_list_id
    from public.price_lists
    where organization_id = p_org_id and is_default = true and is_active = true
    limit 1;
  end if;

  if v_price_list_id is not null then
    select * into v_pli
    from public.price_list_items
    where organization_id = p_org_id
      and price_list_id = v_price_list_id
      and product_id = p_product_id
    limit 1;

    if found then
      if v_pli.unit_id is null or v_pli.unit_id = coalesce(p_unit_id, v_product.base_unit_id) then
        return round(v_pli.unit_price, 2);
      else
        v_pli_factor := private.resolve_unit_conversion(p_org_id, p_product_id, v_pli.unit_id);
        return round((v_pli.unit_price / v_pli_factor) * v_target_factor, 2);
      end if;
    end if;
  end if;

  select selling_price into v_pu_price
  from public.product_units
  where organization_id = p_org_id
    and product_id = p_product_id
    and unit_id = coalesce(p_unit_id, v_product.base_unit_id)
    and selling_price is not null
  limit 1;

  if v_pu_price is not null then
    return round(v_pu_price, 2);
  end if;

  return round(v_product.selling_price * v_target_factor, 2);
end;
$$;

create or replace function public.create_sales_order(
  p_org_id uuid,
  p_customer_id uuid,
  p_warehouse_id uuid,
  p_order_date date default current_date,
  p_delivery_date date default null,
  p_sales_rep_id uuid default null,
  p_notes text default null,
  p_lines jsonb default '[]'::jsonb,
  p_status text default 'CONFIRMED',
  p_credit_override boolean default false,
  p_credit_override_reason text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.sales_orders%rowtype;
  v_customer public.customers%rowtype;
  v_enforce_credit boolean;
  v_order_id uuid;
  v_order_number text;
  v_line jsonb;
  v_product_id uuid;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_price numeric(14, 2);
  v_discount numeric(14, 2);
  v_line_total numeric(14, 2);
  v_subtotal numeric(14, 2) := 0;
  v_discount_total numeric(14, 2) := 0;
  v_total_amount numeric(14, 2) := 0;
  v_credit_override_approved boolean := false;
  v_projected_balance numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_permission(p_org_id, 'sales:manage') then
    raise exception 'Permission denied: sales:manage required';
  end if;

  if p_status not in ('DRAFT', 'CONFIRMED') then
    raise exception 'Invalid initial sales order status';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.sales_orders
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'order_id', v_existing.id,
        'order_number', v_existing.order_number,
        'status', v_existing.status,
        'total_amount', v_existing.total_amount,
        'credit_override_approved', v_existing.credit_override_approved,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one order line is required';
  end if;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organization_id = p_org_id and is_active = true
  for update;
  if not found then
    raise exception 'Active customer not found in organization';
  end if;

  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id and is_active = true) then
    raise exception 'Active warehouse not found in organization';
  end if;

  -- First pass: compute order totals
  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_product_id := (v_line->>'product_id')::uuid;
    v_unit_id := (v_line->>'unit_id')::uuid;
    v_qty := coalesce((v_line->>'quantity')::numeric, 0);
    if v_qty <= 0 then
      raise exception 'Line quantity must be positive';
    end if;

    v_unit_price := case
      when v_line ? 'unit_price' and v_line->>'unit_price' is not null then round((v_line->>'unit_price')::numeric, 2)
      else public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id)
    end;
    if v_unit_price < 0 then
      raise exception 'Unit price cannot be negative';
    end if;

    v_discount := round(coalesce((v_line->>'discount_amount')::numeric, 0), 2);
    if v_discount < 0 then
      raise exception 'Discount cannot be negative';
    end if;

    v_line_total := round((v_qty * v_unit_price) - v_discount, 2);
    if v_line_total < 0 then
      raise exception 'Line total cannot be negative';
    end if;

    v_subtotal := v_subtotal + round(v_qty * v_unit_price, 2);
    v_discount_total := v_discount_total + v_discount;
    v_total_amount := v_total_amount + v_line_total;
  end loop;

  select enforce_credit_limit into v_enforce_credit
  from public.organizations where id = p_org_id;

  if p_status = 'CONFIRMED' and coalesce(v_enforce_credit, true) and v_customer.credit_limit > 0 then
    v_projected_balance := v_customer.outstanding_balance + v_total_amount;
    if v_projected_balance > v_customer.credit_limit then
      if p_credit_override and private.has_org_permission(p_org_id, 'customers:override_credit') then
        v_credit_override_approved := true;
      else
        raise exception 'Credit limit exceeded: limit %, current outstanding %, order total %',
          v_customer.credit_limit, v_customer.outstanding_balance, v_total_amount;
      end if;
    end if;
  end if;

  v_order_number := public.next_document_number(p_org_id, 'SALES_ORDER', 'SO');

  insert into public.sales_orders (
    organization_id, order_number, customer_id, warehouse_id, sales_rep_id,
    status, order_date, delivery_date, subtotal, discount_total, total_amount,
    credit_override_approved, credit_override_by, credit_override_reason,
    notes, created_by, idempotency_key
  ) values (
    p_org_id, v_order_number, p_customer_id, p_warehouse_id, p_sales_rep_id,
    p_status, coalesce(p_order_date, current_date), p_delivery_date, v_subtotal, v_discount_total, v_total_amount,
    v_credit_override_approved,
    case when v_credit_override_approved then v_user_id else null end,
    case when v_credit_override_approved then nullif(trim(coalesce(p_credit_override_reason, '')), '') else null end,
    p_notes, v_user_id, p_idempotency_key
  )
  returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_product_id := (v_line->>'product_id')::uuid;
    v_unit_id := (v_line->>'unit_id')::uuid;
    v_qty := (v_line->>'quantity')::numeric;
    v_factor := private.resolve_unit_conversion(p_org_id, v_product_id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);
    v_unit_price := case
      when v_line ? 'unit_price' and v_line->>'unit_price' is not null then round((v_line->>'unit_price')::numeric, 2)
      else public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id)
    end;
    v_discount := round(coalesce((v_line->>'discount_amount')::numeric, 0), 2);
    v_line_total := round((v_qty * v_unit_price) - v_discount, 2);

    insert into public.sales_order_lines (
      organization_id, sales_order_id, product_id, unit_id,
      quantity, quantity_base, delivered_quantity_base, unit_price, discount_amount, line_total
    ) values (
      p_org_id, v_order_id, v_product_id, v_unit_id,
      v_qty, v_qty_base, 0, v_unit_price, v_discount, v_line_total
    );
  end loop;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id,
    case when v_credit_override_approved then 'sales_order.created_with_credit_override' else 'sales_order.created' end,
    'sales_order', v_order_id,
    jsonb_build_object(
      'order_number', v_order_number,
      'customer_id', p_customer_id,
      'status', p_status,
      'total_amount', v_total_amount,
      'credit_override_approved', v_credit_override_approved,
      'credit_override_reason', p_credit_override_reason
    )
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', p_status,
    'total_amount', v_total_amount,
    'credit_override_approved', v_credit_override_approved,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.create_sales_invoice(
  p_org_id uuid,
  p_customer_id uuid,
  p_warehouse_id uuid,
  p_sales_order_id uuid default null,
  p_invoice_date date default current_date,
  p_due_date date default null,
  p_notes text default null,
  p_lines jsonb default null,
  p_credit_override boolean default false,
  p_credit_override_reason text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.sales_invoices%rowtype;
  v_customer public.customers%rowtype;
  v_order public.sales_orders%rowtype;
  v_enforce_credit boolean;
  v_invoice_id uuid;
  v_invoice_number text;
  v_effective_due_date date;
  v_line jsonb;
  v_so_line public.sales_order_lines%rowtype;
  v_product_id uuid;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_price numeric(14, 2);
  v_discount numeric(14, 2);
  v_line_total numeric(14, 2);
  v_subtotal numeric(14, 2) := 0;
  v_discount_total numeric(14, 2) := 0;
  v_total_amount numeric(14, 2) := 0;
  v_credit_approved boolean := false;
  v_new_balance numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_permission(p_org_id, 'sales:manage') then
    raise exception 'Permission denied: sales:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.sales_invoices
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'invoice_id', v_existing.id,
        'invoice_number', v_existing.invoice_number,
        'total_amount', v_existing.total_amount,
        'due_date', v_existing.due_date,
        'status', v_existing.status,
        'idempotent_replay', true
      );
    end if;
  end if;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organization_id = p_org_id and is_active = true
  for update;
  if not found then
    raise exception 'Active customer not found in organization';
  end if;

  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id and is_active = true) then
    raise exception 'Active warehouse not found in organization';
  end if;

  if p_sales_order_id is not null then
    select * into v_order
    from public.sales_orders
    where id = p_sales_order_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Sales order not found in organization';
    end if;
    if v_order.customer_id <> p_customer_id then
      raise exception 'Sales order belongs to a different customer';
    end if;
    if v_order.status = 'CANCELLED' then
      raise exception 'Cannot create invoice for a cancelled sales order';
    end if;
    v_credit_approved := v_order.credit_override_approved;
  end if;

  if p_lines is not null and jsonb_typeof(p_lines) = 'array' and jsonb_array_length(p_lines) > 0 then
    for v_line in select * from jsonb_array_elements(p_lines)
    loop
      v_product_id := (v_line->>'product_id')::uuid;
      v_unit_id := (v_line->>'unit_id')::uuid;
      v_qty := coalesce((v_line->>'quantity')::numeric, 0);
      if v_qty <= 0 then
        raise exception 'Invoice line quantity must be positive';
      end if;
      v_unit_price := case
        when v_line ? 'unit_price' and v_line->>'unit_price' is not null then round((v_line->>'unit_price')::numeric, 2)
        else public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id)
      end;
      v_discount := round(coalesce((v_line->>'discount_amount')::numeric, 0), 2);
      v_line_total := round((v_qty * v_unit_price) - v_discount, 2);
      if v_line_total < 0 then
        raise exception 'Invoice line total cannot be negative';
      end if;
      v_subtotal := v_subtotal + round(v_qty * v_unit_price, 2);
      v_discount_total := v_discount_total + v_discount;
      v_total_amount := v_total_amount + v_line_total;
    end loop;
  elsif p_sales_order_id is not null then
    select
      coalesce(sum(round(quantity * unit_price, 2)), 0),
      coalesce(sum(discount_amount), 0),
      coalesce(sum(line_total), 0)
    into v_subtotal, v_discount_total, v_total_amount
    from public.sales_order_lines
    where sales_order_id = p_sales_order_id and organization_id = p_org_id;
    if v_total_amount <= 0 then
      raise exception 'Sales order has no billable lines';
    end if;
  else
    raise exception 'Invoice lines or sales_order_id required';
  end if;

  select enforce_credit_limit into v_enforce_credit
  from public.organizations where id = p_org_id;

  v_new_balance := v_customer.outstanding_balance + v_total_amount;

  if coalesce(v_enforce_credit, true) and v_customer.credit_limit > 0 and v_new_balance > v_customer.credit_limit then
    if v_credit_approved or (p_credit_override and private.has_org_permission(p_org_id, 'customers:override_credit')) then
      v_credit_approved := true;
    else
      raise exception 'Credit limit exceeded: limit %, current outstanding %, invoice total %',
        v_customer.credit_limit, v_customer.outstanding_balance, v_total_amount;
    end if;
  end if;

  v_invoice_number := public.next_document_number(p_org_id, 'SALES_INVOICE', 'INV');
  v_effective_due_date := coalesce(p_due_date, coalesce(p_invoice_date, current_date) + coalesce(v_customer.payment_terms_days, 0));

  insert into public.sales_invoices (
    organization_id, invoice_number, sales_order_id, customer_id, warehouse_id,
    status, invoice_date, due_date, subtotal, discount_total, total_amount,
    cogs_total, paid_amount, notes, created_by, idempotency_key
  ) values (
    p_org_id, v_invoice_number, p_sales_order_id, p_customer_id, p_warehouse_id,
    'POSTED', coalesce(p_invoice_date, current_date), v_effective_due_date,
    v_subtotal, v_discount_total, v_total_amount, 0, 0, p_notes, v_user_id, p_idempotency_key
  )
  returning id into v_invoice_id;

  if p_lines is not null and jsonb_typeof(p_lines) = 'array' and jsonb_array_length(p_lines) > 0 then
    for v_line in select * from jsonb_array_elements(p_lines)
    loop
      v_product_id := (v_line->>'product_id')::uuid;
      v_unit_id := (v_line->>'unit_id')::uuid;
      v_qty := (v_line->>'quantity')::numeric;
      v_factor := private.resolve_unit_conversion(p_org_id, v_product_id, v_unit_id);
      v_qty_base := round(v_qty * v_factor, 4);
      v_unit_price := case
        when v_line ? 'unit_price' and v_line->>'unit_price' is not null then round((v_line->>'unit_price')::numeric, 2)
        else public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id)
      end;
      v_discount := round(coalesce((v_line->>'discount_amount')::numeric, 0), 2);
      v_line_total := round((v_qty * v_unit_price) - v_discount, 2);

      insert into public.sales_invoice_lines (
        organization_id, sales_invoice_id, sales_order_line_id, product_id, unit_id,
        quantity, quantity_base, unit_price, discount_amount, unit_cost, line_total
      ) values (
        p_org_id, v_invoice_id, nullif(v_line->>'sales_order_line_id', '')::uuid, v_product_id, v_unit_id,
        v_qty, v_qty_base, v_unit_price, v_discount, 0, v_line_total
      );
    end loop;
  else
    for v_so_line in
      select * from public.sales_order_lines
      where sales_order_id = p_sales_order_id and organization_id = p_org_id
    loop
      insert into public.sales_invoice_lines (
        organization_id, sales_invoice_id, sales_order_line_id, product_id, unit_id,
        quantity, quantity_base, unit_price, discount_amount, unit_cost, line_total
      ) values (
        p_org_id, v_invoice_id, v_so_line.id, v_so_line.product_id, v_so_line.unit_id,
        v_so_line.quantity, v_so_line.quantity_base, v_so_line.unit_price, v_so_line.discount_amount, 0, v_so_line.line_total
      );
    end loop;
  end if;

  if p_sales_order_id is not null and v_order.status = 'DRAFT' then
    update public.sales_orders
    set status = 'CONFIRMED', updated_at = timezone('utc', now())
    where id = p_sales_order_id;
  end if;

  update public.customers
  set outstanding_balance = v_new_balance,
      updated_at = timezone('utc', now())
  where id = p_customer_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'sales_invoice.posted', 'sales_invoice', v_invoice_id,
    jsonb_build_object(
      'invoice_number', v_invoice_number,
      'customer_id', p_customer_id,
      'sales_order_id', p_sales_order_id,
      'total_amount', v_total_amount,
      'new_customer_outstanding', v_new_balance,
      'credit_override_approved', v_credit_approved,
      'credit_override_reason', p_credit_override_reason
    )
  );

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'total_amount', v_total_amount,
    'due_date', v_effective_due_date,
    'status', 'POSTED',
    'customer_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.dispatch_sales_delivery(
  p_org_id uuid,
  p_warehouse_id uuid default null,
  p_sales_order_id uuid default null,
  p_sales_invoice_id uuid default null,
  p_dispatch_date date default current_date,
  p_driver_name text default null,
  p_vehicle_number text default null,
  p_notes text default null,
  p_lines jsonb default '[]'::jsonb,
  p_allow_negative_override boolean default false,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.deliveries%rowtype;
  v_order public.sales_orders%rowtype;
  v_invoice public.sales_invoices%rowtype;
  v_order_id uuid;
  v_customer_id uuid;
  v_warehouse_id uuid;
  v_delivery_id uuid;
  v_delivery_number text;
  v_line jsonb;
  v_so_line public.sales_order_lines%rowtype;
  v_product_id uuid;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_batch_id uuid;
  v_dispatch_res jsonb;
  v_mov_ids uuid[];
  v_line_cogs numeric(14, 4);
  v_line_unit_cost numeric(14, 4);
  v_total_cogs numeric(14, 2) := 0;
  v_line_idx integer := 0;
  v_line_idem text;
  v_order_status text := null;
  v_effective_inv_id uuid;
  v_any_delivered boolean;
  v_any_remaining boolean;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'inventory:dispatch') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied: inventory:dispatch or sales:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.deliveries
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'delivery_id', v_existing.id,
        'delivery_number', v_existing.delivery_number,
        'status', v_existing.status,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_sales_order_id is null and p_sales_invoice_id is null then
    raise exception 'Either sales_order_id or sales_invoice_id is required';
  end if;

  if p_sales_invoice_id is not null then
    select * into v_invoice
    from public.sales_invoices
    where id = p_sales_invoice_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Sales invoice not found in organization';
    end if;
    if v_invoice.status = 'VOID' then
      raise exception 'Cannot dispatch delivery for void invoice';
    end if;
    v_customer_id := v_invoice.customer_id;
    v_warehouse_id := coalesce(p_warehouse_id, v_invoice.warehouse_id);
    v_order_id := coalesce(p_sales_order_id, v_invoice.sales_order_id);
  else
    v_order_id := p_sales_order_id;
  end if;

  if v_order_id is not null then
    select * into v_order
    from public.sales_orders
    where id = v_order_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Sales order not found in organization';
    end if;
    if v_order.status = 'CANCELLED' then
      raise exception 'Cannot dispatch cancelled sales order';
    end if;
    v_customer_id := coalesce(v_customer_id, v_order.customer_id);
    v_warehouse_id := coalesce(p_warehouse_id, v_order.warehouse_id);
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one delivery line is required';
  end if;

  v_delivery_number := public.next_document_number(p_org_id, 'DELIVERY', 'DEL');

  insert into public.deliveries (
    organization_id, delivery_number, sales_order_id, sales_invoice_id,
    customer_id, warehouse_id, status, dispatch_date,
    driver_name, vehicle_number, notes, created_by, dispatched_by, dispatched_at, idempotency_key
  ) values (
    p_org_id, v_delivery_number, v_order_id, p_sales_invoice_id,
    v_customer_id, v_warehouse_id, 'DISPATCHED', coalesce(p_dispatch_date, current_date),
    p_driver_name, p_vehicle_number, p_notes, v_user_id, v_user_id, timezone('utc', now()), p_idempotency_key
  )
  returning id into v_delivery_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_line_idx := v_line_idx + 1;
    v_product_id := (v_line->>'product_id')::uuid;
    v_unit_id := (v_line->>'unit_id')::uuid;
    v_qty := coalesce((v_line->>'quantity')::numeric, 0);
    v_batch_id := nullif(v_line->>'batch_id', '')::uuid;

    if v_qty <= 0 then
      raise exception 'Delivery line quantity must be positive';
    end if;

    v_factor := private.resolve_unit_conversion(p_org_id, v_product_id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);

    if v_line ? 'sales_order_line_id' and nullif(v_line->>'sales_order_line_id', '') is not null then
      select * into v_so_line
      from public.sales_order_lines
      where id = (v_line->>'sales_order_line_id')::uuid
        and organization_id = p_org_id
      for update;
      if not found then
        raise exception 'Sales order line not found';
      end if;
      if v_so_line.delivered_quantity_base + v_qty_base > v_so_line.quantity_base then
        raise exception 'Cannot over-deliver beyond ordered quantity for product %', v_product_id;
      end if;
      update public.sales_order_lines
      set delivered_quantity_base = delivered_quantity_base + v_qty_base
      where id = v_so_line.id;
    elsif v_order_id is not null then
      select * into v_so_line
      from public.sales_order_lines
      where sales_order_id = v_order_id
        and organization_id = p_org_id
        and product_id = v_product_id
      order by (quantity_base - delivered_quantity_base) desc
      limit 1
      for update;
      if found then
        if v_so_line.delivered_quantity_base + v_qty_base > v_so_line.quantity_base then
          raise exception 'Cannot over-deliver beyond ordered quantity for product %', v_product_id;
        end if;
        update public.sales_order_lines
        set delivered_quantity_base = delivered_quantity_base + v_qty_base
        where id = v_so_line.id;
      end if;
    end if;

    v_line_idem := case when p_idempotency_key is not null then p_idempotency_key || ':line:' || v_line_idx::text else null end;

    v_dispatch_res := public.dispatch_inventory_stock(
      p_org_id, v_warehouse_id, v_product_id, v_unit_id, v_qty, v_batch_id,
      'DELIVERY', v_delivery_id, v_delivery_number, p_notes,
      p_allow_negative_override, v_line_idem
    );

    select array(select jsonb_array_elements_text(v_dispatch_res->'movement_ids')::uuid)
    into v_mov_ids;

    select coalesce(sum(total_cost), 0)
    into v_line_cogs
    from public.stock_movements
    where organization_id = p_org_id and id = any(v_mov_ids);

    v_line_unit_cost := case when v_qty_base > 0 then round(v_line_cogs / v_qty_base, 4) else 0 end;
    v_total_cogs := v_total_cogs + round(v_line_cogs, 2);

    insert into public.delivery_lines (
      organization_id, delivery_id, sales_order_line_id, product_id, batch_id,
      unit_id, quantity, quantity_base, unit_cost
    ) values (
      p_org_id, v_delivery_id, v_so_line.id, v_product_id, v_batch_id,
      v_unit_id, v_qty, v_qty_base, v_line_unit_cost
    );

    v_so_line := null;
  end loop;

  if v_order_id is not null then
    select
      exists (select 1 from public.sales_order_lines where sales_order_id = v_order_id and delivered_quantity_base > 0),
      exists (select 1 from public.sales_order_lines where sales_order_id = v_order_id and delivered_quantity_base < quantity_base)
    into v_any_delivered, v_any_remaining;

    v_order_status := case
      when v_any_delivered and not v_any_remaining then 'DELIVERED'
      when v_any_delivered then 'PARTIALLY_DELIVERED'
      else v_order.status
    end;

    update public.sales_orders
    set status = v_order_status, updated_at = timezone('utc', now())
    where id = v_order_id;
  end if;

  v_effective_inv_id := p_sales_invoice_id;
  if v_effective_inv_id is null and v_order_id is not null then
    select id into v_effective_inv_id
    from public.sales_invoices
    where sales_order_id = v_order_id and organization_id = p_org_id and status <> 'VOID'
    order by created_at asc
    limit 1;
  end if;

  if v_effective_inv_id is not null then
    update public.sales_invoices
    set cogs_total = cogs_total + round(v_total_cogs, 2),
        updated_at = timezone('utc', now())
    where id = v_effective_inv_id;
  end if;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'delivery.dispatched', 'delivery', v_delivery_id,
    jsonb_build_object(
      'delivery_number', v_delivery_number,
      'sales_order_id', v_order_id,
      'sales_invoice_id', p_sales_invoice_id,
      'cogs_added', round(v_total_cogs, 2),
      'order_status', v_order_status
    )
  );

  return jsonb_build_object(
    'delivery_id', v_delivery_id,
    'delivery_number', v_delivery_number,
    'status', 'DISPATCHED',
    'order_status', v_order_status,
    'cogs_added', round(v_total_cogs, 2),
    'idempotent_replay', false
  );
end;
$$;

revoke execute on function public.resolve_customer_unit_price(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.resolve_customer_unit_price(uuid, uuid, uuid, uuid) to authenticated, service_role;

revoke execute on function public.create_sales_order(uuid, uuid, uuid, date, date, uuid, text, jsonb, text, boolean, text, text) from public, anon;
grant execute on function public.create_sales_order(uuid, uuid, uuid, date, date, uuid, text, jsonb, text, boolean, text, text) to authenticated, service_role;

revoke execute on function public.create_sales_invoice(uuid, uuid, uuid, uuid, date, date, text, jsonb, boolean, text, text) from public, anon;
grant execute on function public.create_sales_invoice(uuid, uuid, uuid, uuid, date, date, text, jsonb, boolean, text, text) to authenticated, service_role;

revoke execute on function public.dispatch_sales_delivery(uuid, uuid, uuid, uuid, date, text, text, text, jsonb, boolean, text) from public, anon;
grant execute on function public.dispatch_sales_delivery(uuid, uuid, uuid, uuid, date, text, text, text, jsonb, boolean, text) to authenticated, service_role;
