-- Milestone 3 Part 1: Inventory Idempotency Keys, Unit Conversion Helper & Ledger RPC

alter table public.stock_movements
  add column if not exists idempotency_key text;

create unique index if not exists idx_stock_movements_idempotency
  on public.stock_movements(organization_id, idempotency_key)
  where idempotency_key is not null;

alter table public.stock_transfers
  add column if not exists idempotency_key text;

create unique index if not exists idx_stock_transfers_idempotency
  on public.stock_transfers(organization_id, idempotency_key)
  where idempotency_key is not null;

alter table public.stock_adjustments
  add column if not exists idempotency_key text;

create unique index if not exists idx_stock_adjustments_idempotency
  on public.stock_adjustments(organization_id, idempotency_key)
  where idempotency_key is not null;

create or replace function private.resolve_unit_conversion(
  p_org_id uuid,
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
  v_base_unit_id uuid;
  v_factor numeric(14, 4);
begin
  select base_unit_id into v_base_unit_id
  from public.products
  where id = p_product_id and organization_id = p_org_id;

  if not found then
    raise exception 'Product not found in organization';
  end if;

  if p_unit_id is null or p_unit_id = v_base_unit_id then
    return 1;
  end if;

  select conversion_factor into v_factor
  from public.product_units
  where organization_id = p_org_id
    and product_id = p_product_id
    and unit_id = p_unit_id;

  if not found or v_factor is null or v_factor <= 0 then
    raise exception 'Unit conversion not configured for product';
  end if;

  return v_factor;
end;
$$;

drop function if exists public.post_stock_movement(uuid, uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, text, boolean);

create or replace function public.post_stock_movement(
  p_org_id uuid,
  p_warehouse_id uuid,
  p_product_id uuid,
  p_batch_id uuid,
  p_movement_type text,
  p_quantity_base numeric,
  p_unit_cost numeric,
  p_reference_type text default null,
  p_reference_id uuid default null,
  p_reference_number text default null,
  p_notes text default null,
  p_allow_negative_override boolean default false,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing_id uuid;
  v_is_inbound boolean;
  v_signed_qty numeric(14, 4);
  v_balance_id uuid;
  v_current_qty numeric(14, 4);
  v_current_wac numeric(14, 4);
  v_new_qty numeric(14, 4);
  v_new_wac numeric(14, 4);
  v_org_allow_neg boolean;
  v_movement_id uuid;
  v_effective_unit_cost numeric(14, 4);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.is_org_member(p_org_id) then
    raise exception 'Access denied to organization';
  end if;

  if p_movement_type = 'PURCHASE_RECEIPT' and not (private.has_org_permission(p_org_id, 'inventory:receive') or private.has_org_permission(p_org_id, 'purchases:manage')) then
    raise exception 'Permission denied: inventory:receive required';
  elsif p_movement_type = 'SALE_DISPATCH' and not (private.has_org_permission(p_org_id, 'inventory:dispatch') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied: inventory:dispatch required';
  elsif p_movement_type = 'SALES_RETURN' and not (private.has_org_permission(p_org_id, 'sales:manage') or private.has_org_permission(p_org_id, 'inventory:adjust') or private.has_org_permission(p_org_id, 'inventory:receive')) then
    raise exception 'Permission denied: sales:manage or inventory:adjust required';
  elsif p_movement_type = 'PURCHASE_RETURN' and not (private.has_org_permission(p_org_id, 'purchases:manage') or private.has_org_permission(p_org_id, 'inventory:adjust')) then
    raise exception 'Permission denied: purchases:manage or inventory:adjust required';
  elsif p_movement_type in ('OPENING_STOCK', 'TRANSFER_IN', 'TRANSFER_OUT', 'DAMAGE', 'EXPIRY_WRITEOFF', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
    and not (private.has_org_permission(p_org_id, 'inventory:adjust') or private.has_org_permission(p_org_id, 'imports:manage')) then
    raise exception 'Permission denied: inventory:adjust required';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_id
    from public.stock_movements
    where organization_id = p_org_id
      and idempotency_key = p_idempotency_key;
    if found then
      return v_existing_id;
    end if;
  end if;

  if p_quantity_base <= 0 then
    raise exception 'Quantity must be positive';
  end if;

  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id) then
    raise exception 'Warehouse not found in organization';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and organization_id = p_org_id) then
    raise exception 'Product not found in organization';
  end if;

  v_is_inbound := p_movement_type in ('OPENING_STOCK', 'PURCHASE_RECEIPT', 'SALES_RETURN', 'TRANSFER_IN', 'ADJUSTMENT_IN');
  v_signed_qty := case when v_is_inbound then p_quantity_base else -p_quantity_base end;

  select id, quantity_on_hand, weighted_avg_cost
  into v_balance_id, v_current_qty, v_current_wac
  from public.stock_balances
  where organization_id = p_org_id
    and warehouse_id = p_warehouse_id
    and product_id = p_product_id
    and coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_batch_id, '00000000-0000-0000-0000-000000000000'::uuid)
  for update;

  if not found then
    v_current_qty := 0;
    v_current_wac := coalesce(p_unit_cost, 0);
    insert into public.stock_balances (organization_id, warehouse_id, product_id, batch_id, quantity_on_hand, weighted_avg_cost)
    values (p_org_id, p_warehouse_id, p_product_id, p_batch_id, 0, v_current_wac)
    returning id into v_balance_id;
  end if;

  v_new_qty := v_current_qty + v_signed_qty;

  if v_new_qty < 0 then
    select allow_negative_stock into v_org_allow_neg from public.organizations where id = p_org_id;
    if not (coalesce(v_org_allow_neg, false) or (p_allow_negative_override and private.has_org_permission(p_org_id, 'inventory:override_negative'))) then
      raise exception 'Insufficient stock: available %, requested %', v_current_qty, p_quantity_base;
    end if;
  end if;

  if v_is_inbound then
    v_effective_unit_cost := coalesce(p_unit_cost, v_current_wac, 0);
    if v_new_qty > 0 then
      v_new_wac := round(((greatest(v_current_qty, 0) * v_current_wac) + (p_quantity_base * v_effective_unit_cost)) / (greatest(v_current_qty, 0) + p_quantity_base), 4);
    else
      v_new_wac := v_effective_unit_cost;
    end if;
  else
    v_effective_unit_cost := case when v_current_wac > 0 then v_current_wac else coalesce(p_unit_cost, 0) end;
    v_new_wac := v_current_wac;
  end if;

  update public.stock_balances
  set quantity_on_hand = v_new_qty,
      weighted_avg_cost = v_new_wac,
      updated_at = timezone('utc', now())
  where id = v_balance_id;

  insert into public.stock_movements (
    organization_id, warehouse_id, product_id, batch_id,
    movement_type, quantity_base, unit_cost, total_cost,
    reference_type, reference_id, reference_number, notes, idempotency_key, created_by
  )
  values (
    p_org_id, p_warehouse_id, p_product_id, p_batch_id,
    p_movement_type, v_signed_qty, v_effective_unit_cost, round(p_quantity_base * v_effective_unit_cost, 2),
    p_reference_type, p_reference_id, p_reference_number, p_notes, p_idempotency_key, v_user_id
  )
  returning id into v_movement_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id,
    v_user_id,
    'stock.movement_posted',
    'stock_movement',
    v_movement_id,
    jsonb_build_object(
      'movement_type', p_movement_type,
      'warehouse_id', p_warehouse_id,
      'product_id', p_product_id,
      'batch_id', p_batch_id,
      'quantity_base', v_signed_qty,
      'unit_cost', v_effective_unit_cost,
      'reference_number', p_reference_number
    )
  );

  return v_movement_id;
end;
$$;

revoke execute on function public.post_stock_movement(uuid, uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, text, boolean, text) from public, anon;
grant execute on function public.post_stock_movement(uuid, uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, text, boolean, text) to authenticated, service_role;
