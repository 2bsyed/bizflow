-- Milestone 3 Part 2: Atomic Inventory Operations (Receive, Dispatch FEFO, Return, Transfer, Adjustment)

create or replace function public.receive_inventory_stock(
  p_org_id uuid,
  p_warehouse_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_quantity numeric,
  p_unit_cost_per_selected_unit numeric,
  p_batch_number text default 'DEFAULT',
  p_expiry_date date default null,
  p_manufactured_date date default null,
  p_reference_type text default 'DIRECT_RECEIPT',
  p_reference_id uuid default null,
  p_reference_number text default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing_mov public.stock_movements%rowtype;
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_unit_cost_base numeric(14, 4);
  v_batch_id uuid;
  v_clean_batch text;
  v_mov_id uuid;
  v_doc_number text;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'inventory:receive') or private.has_org_permission(p_org_id, 'purchases:manage')) then
    raise exception 'Permission denied: inventory:receive required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing_mov
    from public.stock_movements
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'movement_id', v_existing_mov.id,
        'batch_id', v_existing_mov.batch_id,
        'quantity_base', v_existing_mov.quantity_base,
        'unit_cost_base', v_existing_mov.unit_cost,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_quantity <= 0 then
    raise exception 'Receipt quantity must be positive';
  end if;
  if p_unit_cost_per_selected_unit < 0 then
    raise exception 'Unit cost cannot be negative';
  end if;

  v_factor := private.resolve_unit_conversion(p_org_id, p_product_id, p_unit_id);
  v_qty_base := round(p_quantity * v_factor, 4);
  v_unit_cost_base := round(p_unit_cost_per_selected_unit / v_factor, 4);

  v_clean_batch := coalesce(nullif(trim(p_batch_number), ''), 'DEFAULT');

  insert into public.product_batches (organization_id, product_id, batch_number, manufactured_date, expiry_date, unit_cost)
  values (p_org_id, p_product_id, v_clean_batch, p_manufactured_date, p_expiry_date, v_unit_cost_base)
  on conflict (organization_id, product_id, batch_number)
  do update set
    expiry_date = coalesce(excluded.expiry_date, public.product_batches.expiry_date),
    manufactured_date = coalesce(excluded.manufactured_date, public.product_batches.manufactured_date),
    unit_cost = excluded.unit_cost,
    updated_at = timezone('utc', now())
  returning id into v_batch_id;

  v_doc_number := coalesce(nullif(trim(p_reference_number), ''), public.next_document_number(p_org_id, 'STOCK_RECEIPT', 'RCV'));

  v_mov_id := public.post_stock_movement(
    p_org_id,
    p_warehouse_id,
    p_product_id,
    v_batch_id,
    'PURCHASE_RECEIPT',
    v_qty_base,
    v_unit_cost_base,
    p_reference_type,
    p_reference_id,
    v_doc_number,
    p_notes,
    false,
    p_idempotency_key
  );

  return jsonb_build_object(
    'movement_id', v_mov_id,
    'batch_id', v_batch_id,
    'quantity_base', v_qty_base,
    'unit_cost_base', v_unit_cost_base,
    'reference_number', v_doc_number,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.dispatch_inventory_stock(
  p_org_id uuid,
  p_warehouse_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_quantity numeric,
  p_batch_id uuid default null,
  p_reference_type text default 'DIRECT_DISPATCH',
  p_reference_id uuid default null,
  p_reference_number text default null,
  p_notes text default null,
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
  v_existing_ids uuid[];
  v_factor numeric(14, 4);
  v_qty_needed numeric(14, 4);
  v_remaining numeric(14, 4);
  v_doc_number text;
  v_alloc_qty numeric(14, 4);
  v_mov_id uuid;
  v_mov_ids uuid[] := '{}'::uuid[];
  v_batch_rec record;
  v_idx integer := 0;
  v_sub_key text;
  v_org_allow_neg boolean;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'inventory:dispatch') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied: inventory:dispatch required';
  end if;

  if p_idempotency_key is not null then
    select array_agg(id) into v_existing_ids
    from public.stock_movements
    where organization_id = p_org_id
      and (idempotency_key = p_idempotency_key or idempotency_key like p_idempotency_key || ':%');
    if v_existing_ids is not null and array_length(v_existing_ids, 1) > 0 then
      return jsonb_build_object(
        'movement_ids', v_existing_ids,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_quantity <= 0 then
    raise exception 'Dispatch quantity must be positive';
  end if;

  v_factor := private.resolve_unit_conversion(p_org_id, p_product_id, p_unit_id);
  v_qty_needed := round(p_quantity * v_factor, 4);
  v_remaining := v_qty_needed;
  v_doc_number := coalesce(nullif(trim(p_reference_number), ''), public.next_document_number(p_org_id, 'STOCK_DISPATCH', 'DSP'));

  if p_batch_id is not null then
    if exists (
      select 1 from public.product_batches
      where id = p_batch_id and organization_id = p_org_id
        and expiry_date is not null and expiry_date < current_date
    ) then
      raise exception 'Cannot dispatch expired batch';
    end if;

    v_mov_id := public.post_stock_movement(
      p_org_id, p_warehouse_id, p_product_id, p_batch_id,
      'SALE_DISPATCH', v_remaining, null,
      p_reference_type, p_reference_id, v_doc_number, p_notes,
      p_allow_negative_override, p_idempotency_key
    );
    v_mov_ids := array_append(v_mov_ids, v_mov_id);
    v_remaining := 0;
  else
    for v_batch_rec in
      select sb.batch_id, sb.quantity_on_hand, sb.weighted_avg_cost, pb.expiry_date
      from public.stock_balances sb
      left join public.product_batches pb on pb.id = sb.batch_id
      where sb.organization_id = p_org_id
        and sb.warehouse_id = p_warehouse_id
        and sb.product_id = p_product_id
        and sb.quantity_on_hand > 0
        and (pb.expiry_date is null or pb.expiry_date >= current_date)
      order by pb.expiry_date asc nulls last, sb.updated_at asc
      for update of sb
    loop
      exit when v_remaining <= 0;
      v_idx := v_idx + 1;
      v_alloc_qty := least(v_remaining, v_batch_rec.quantity_on_hand);
      v_sub_key := case when p_idempotency_key is not null then p_idempotency_key || ':' || v_idx::text else null end;

      v_mov_id := public.post_stock_movement(
        p_org_id, p_warehouse_id, p_product_id, v_batch_rec.batch_id,
        'SALE_DISPATCH', v_alloc_qty, v_batch_rec.weighted_avg_cost,
        p_reference_type, p_reference_id, v_doc_number, p_notes,
        false, v_sub_key
      );
      v_mov_ids := array_append(v_mov_ids, v_mov_id);
      v_remaining := v_remaining - v_alloc_qty;
    end loop;

    if v_remaining > 0 then
      select allow_negative_stock into v_org_allow_neg from public.organizations where id = p_org_id;
      if coalesce(v_org_allow_neg, false) or (p_allow_negative_override and private.has_org_permission(p_org_id, 'inventory:override_negative')) then
        v_sub_key := case when p_idempotency_key is not null then p_idempotency_key || ':override' else null end;
        v_mov_id := public.post_stock_movement(
          p_org_id, p_warehouse_id, p_product_id, null,
          'SALE_DISPATCH', v_remaining, null,
          p_reference_type, p_reference_id, v_doc_number, p_notes,
          p_allow_negative_override, v_sub_key
        );
        v_mov_ids := array_append(v_mov_ids, v_mov_id);
      else
        raise exception 'Insufficient non-expired stock: requested % base units, short by %', v_qty_needed, v_remaining;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'movement_ids', v_mov_ids,
    'quantity_base', v_qty_needed,
    'reference_number', v_doc_number,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.return_inventory_stock(
  p_org_id uuid,
  p_warehouse_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_quantity numeric,
  p_batch_id uuid default null,
  p_return_kind text default 'SALES_RETURN',
  p_condition text default 'SALEABLE',
  p_reference_number text default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing_mov public.stock_movements%rowtype;
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_target_batch_id uuid;
  v_unit_cost_base numeric(14, 4);
  v_doc_number text;
  v_mov_id uuid;
  v_dmg_mov_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_return_kind not in ('SALES_RETURN', 'PURCHASE_RETURN') then
    raise exception 'Invalid return kind';
  end if;

  if p_return_kind = 'SALES_RETURN' and not (private.has_org_permission(p_org_id, 'sales:manage') or private.has_org_permission(p_org_id, 'inventory:adjust') or private.has_org_permission(p_org_id, 'inventory:receive')) then
    raise exception 'Permission denied';
  end if;
  if p_return_kind = 'PURCHASE_RETURN' and not (private.has_org_permission(p_org_id, 'purchases:manage') or private.has_org_permission(p_org_id, 'inventory:adjust')) then
    raise exception 'Permission denied';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing_mov
    from public.stock_movements
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'movement_id', v_existing_mov.id,
        'quantity_base', v_existing_mov.quantity_base,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_quantity <= 0 then
    raise exception 'Return quantity must be positive';
  end if;

  v_factor := private.resolve_unit_conversion(p_org_id, p_product_id, p_unit_id);
  v_qty_base := round(p_quantity * v_factor, 4);

  if p_batch_id is not null then
    v_target_batch_id := p_batch_id;
  else
    select sb.batch_id, sb.weighted_avg_cost
    into v_target_batch_id, v_unit_cost_base
    from public.stock_balances sb
    where sb.organization_id = p_org_id
      and sb.warehouse_id = p_warehouse_id
      and sb.product_id = p_product_id
    order by sb.updated_at desc
    limit 1;
  end if;

  if v_unit_cost_base is null or v_unit_cost_base = 0 then
    select coalesce(
      (select sb.weighted_avg_cost from public.stock_balances sb where sb.organization_id = p_org_id and sb.product_id = p_product_id and coalesce(sb.batch_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(v_target_batch_id, '00000000-0000-0000-0000-000000000000'::uuid) limit 1),
      (select purchase_price from public.products where id = p_product_id),
      0
    ) into v_unit_cost_base;
  end if;

  v_doc_number := coalesce(nullif(trim(p_reference_number), ''), public.next_document_number(p_org_id, p_return_kind, case when p_return_kind = 'SALES_RETURN' then 'SRN' else 'PRN' end));

  v_mov_id := public.post_stock_movement(
    p_org_id, p_warehouse_id, p_product_id, v_target_batch_id,
    p_return_kind, v_qty_base, v_unit_cost_base,
    p_return_kind, null, v_doc_number, p_notes,
    false, p_idempotency_key
  );

  if p_return_kind = 'SALES_RETURN' and p_condition = 'DAMAGED' then
    v_dmg_mov_id := public.post_stock_movement(
      p_org_id, p_warehouse_id, p_product_id, v_target_batch_id,
      'DAMAGE', v_qty_base, v_unit_cost_base,
      'DAMAGED_RETURN', null, v_doc_number, coalesce(p_notes, 'Returned in damaged condition'),
      false, case when p_idempotency_key is not null then p_idempotency_key || ':damage' else null end
    );
  end if;

  return jsonb_build_object(
    'movement_id', v_mov_id,
    'damage_movement_id', v_dmg_mov_id,
    'quantity_base', v_qty_base,
    'unit_cost_base', v_unit_cost_base,
    'reference_number', v_doc_number,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.execute_stock_transfer(
  p_org_id uuid,
  p_from_warehouse_id uuid,
  p_to_warehouse_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_quantity numeric,
  p_batch_id uuid default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing public.stock_transfers%rowtype;
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_transfer_num text;
  v_transfer_id uuid;
  v_wac numeric(14, 4);
  v_target_batch_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_permission(p_org_id, 'inventory:adjust') then
    raise exception 'Permission denied: inventory:adjust required';
  end if;

  if p_from_warehouse_id = p_to_warehouse_id then
    raise exception 'Source and destination warehouses must be different';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.stock_transfers
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'transfer_id', v_existing.id,
        'transfer_number', v_existing.transfer_number,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_quantity <= 0 then
    raise exception 'Transfer quantity must be positive';
  end if;

  v_factor := private.resolve_unit_conversion(p_org_id, p_product_id, p_unit_id);
  v_qty_base := round(p_quantity * v_factor, 4);

  if p_batch_id is not null then
    v_target_batch_id := p_batch_id;
    select weighted_avg_cost into v_wac
    from public.stock_balances
    where organization_id = p_org_id
      and warehouse_id = p_from_warehouse_id
      and product_id = p_product_id
      and batch_id = p_batch_id;
  else
    select sb.batch_id, sb.weighted_avg_cost
    into v_target_batch_id, v_wac
    from public.stock_balances sb
    left join public.product_batches pb on pb.id = sb.batch_id
    where sb.organization_id = p_org_id
      and sb.warehouse_id = p_from_warehouse_id
      and sb.product_id = p_product_id
      and sb.quantity_on_hand >= v_qty_base
    order by pb.expiry_date asc nulls last
    limit 1;
  end if;

  v_transfer_num := public.next_document_number(p_org_id, 'STOCK_TRANSFER', 'TRF');

  insert into public.stock_transfers (
    organization_id, transfer_number, from_warehouse_id, to_warehouse_id,
    status, notes, idempotency_key, created_by, completed_by, completed_at
  )
  values (
    p_org_id, v_transfer_num, p_from_warehouse_id, p_to_warehouse_id,
    'COMPLETED', p_notes, p_idempotency_key, v_user_id, v_user_id, timezone('utc', now())
  )
  returning id into v_transfer_id;

  insert into public.stock_transfer_lines (
    organization_id, transfer_id, product_id, batch_id, unit_id, quantity, quantity_base
  )
  values (
    p_org_id, v_transfer_id, p_product_id, v_target_batch_id, p_unit_id, p_quantity, v_qty_base
  );

  perform public.post_stock_movement(
    p_org_id, p_from_warehouse_id, p_product_id, v_target_batch_id,
    'TRANSFER_OUT', v_qty_base, v_wac,
    'STOCK_TRANSFER', v_transfer_id, v_transfer_num, p_notes, false,
    case when p_idempotency_key is not null then p_idempotency_key || ':out' else null end
  );

  perform public.post_stock_movement(
    p_org_id, p_to_warehouse_id, p_product_id, v_target_batch_id,
    'TRANSFER_IN', v_qty_base, v_wac,
    'STOCK_TRANSFER', v_transfer_id, v_transfer_num, p_notes, false,
    case when p_idempotency_key is not null then p_idempotency_key || ':in' else null end
  );

  return jsonb_build_object(
    'transfer_id', v_transfer_id,
    'transfer_number', v_transfer_num,
    'quantity_base', v_qty_base,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.execute_stock_adjustment(
  p_org_id uuid,
  p_warehouse_id uuid,
  p_product_id uuid,
  p_reason_type text,
  p_delta_quantity_base numeric,
  p_batch_id uuid default null,
  p_unit_cost numeric default null,
  p_notes text default null,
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
  v_existing public.stock_adjustments%rowtype;
  v_adj_num text;
  v_adj_id uuid;
  v_mov_type text;
  v_mov_id uuid;
  v_current_qty numeric(14, 4);
  v_effective_cost numeric(14, 4);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_permission(p_org_id, 'inventory:adjust') then
    raise exception 'Permission denied: inventory:adjust required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.stock_adjustments
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object(
        'adjustment_id', v_existing.id,
        'adjustment_number', v_existing.adjustment_number,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_delta_quantity_base = 0 then
    raise exception 'Adjustment delta cannot be zero';
  end if;

  if p_reason_type in ('DAMAGE', 'EXPIRY_WRITEOFF') and p_delta_quantity_base > 0 then
    raise exception 'Damage and expiry write-offs must be negative quantities';
  end if;

  select coalesce(sum(quantity_on_hand), 0), coalesce(max(weighted_avg_cost), 0)
  into v_current_qty, v_effective_cost
  from public.stock_balances
  where organization_id = p_org_id
    and warehouse_id = p_warehouse_id
    and product_id = p_product_id
    and (p_batch_id is null or batch_id = p_batch_id);

  if v_effective_cost = 0 then
    select coalesce(p_unit_cost, purchase_price, 0) into v_effective_cost
    from public.products where id = p_product_id;
  else
    v_effective_cost := coalesce(p_unit_cost, v_effective_cost);
  end if;

  v_mov_type := case
    when p_reason_type = 'DAMAGE' then 'DAMAGE'
    when p_reason_type = 'EXPIRY_WRITEOFF' then 'EXPIRY_WRITEOFF'
    when p_reason_type = 'OPENING_STOCK' and p_delta_quantity_base > 0 then 'OPENING_STOCK'
    when p_delta_quantity_base > 0 then 'ADJUSTMENT_IN'
    else 'ADJUSTMENT_OUT'
  end;

  v_adj_num := public.next_document_number(p_org_id, 'STOCK_ADJUSTMENT', 'ADJ');

  insert into public.stock_adjustments (
    organization_id, adjustment_number, warehouse_id, reason_type, status,
    notes, idempotency_key, created_by, posted_by, posted_at
  )
  values (
    p_org_id, v_adj_num, p_warehouse_id, p_reason_type, 'POSTED',
    p_notes, p_idempotency_key, v_user_id, v_user_id, timezone('utc', now())
  )
  returning id into v_adj_id;

  insert into public.stock_adjustment_lines (
    organization_id, adjustment_id, product_id, batch_id,
    expected_quantity_base, counted_quantity_base, delta_quantity_base, unit_cost, notes
  )
  values (
    p_org_id, v_adj_id, p_product_id, p_batch_id,
    v_current_qty, v_current_qty + p_delta_quantity_base, p_delta_quantity_base, v_effective_cost, p_notes
  );

  v_mov_id := public.post_stock_movement(
    p_org_id, p_warehouse_id, p_product_id, p_batch_id,
    v_mov_type, abs(p_delta_quantity_base), v_effective_cost,
    'STOCK_ADJUSTMENT', v_adj_id, v_adj_num, p_notes,
    p_allow_negative_override,
    case when p_idempotency_key is not null then p_idempotency_key || ':mov' else null end
  );

  return jsonb_build_object(
    'adjustment_id', v_adj_id,
    'adjustment_number', v_adj_num,
    'movement_id', v_mov_id,
    'idempotent_replay', false
  );
end;
$$;

revoke execute on function public.receive_inventory_stock(uuid, uuid, uuid, uuid, numeric, numeric, text, date, date, text, uuid, text, text, text) from public, anon;
grant execute on function public.receive_inventory_stock(uuid, uuid, uuid, uuid, numeric, numeric, text, date, date, text, uuid, text, text, text) to authenticated, service_role;

revoke execute on function public.dispatch_inventory_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, uuid, text, text, boolean, text) from public, anon;
grant execute on function public.dispatch_inventory_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, uuid, text, text, boolean, text) to authenticated, service_role;

revoke execute on function public.return_inventory_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.return_inventory_stock(uuid, uuid, uuid, uuid, numeric, uuid, text, text, text, text, text) to authenticated, service_role;

revoke execute on function public.execute_stock_transfer(uuid, uuid, uuid, uuid, uuid, numeric, uuid, text, text) from public, anon;
grant execute on function public.execute_stock_transfer(uuid, uuid, uuid, uuid, uuid, numeric, uuid, text, text) to authenticated, service_role;

revoke execute on function public.execute_stock_adjustment(uuid, uuid, uuid, text, numeric, uuid, numeric, text, boolean, text) from public, anon;
grant execute on function public.execute_stock_adjustment(uuid, uuid, uuid, text, numeric, uuid, numeric, text, boolean, text) to authenticated, service_role;
