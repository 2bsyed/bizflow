-- Milestone 2: Atomic Transactional RPC Functions

create or replace function public.create_organization_with_owner(
  p_name text,
  p_slug text,
  p_phone text default null,
  p_address text default null,
  p_city text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_org_id uuid;
  v_owner_role_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_owner_role_id from public.roles where code = 'OWNER' limit 1;
  if v_owner_role_id is null then
    raise exception 'System role OWNER not found';
  end if;

  insert into public.organizations (name, slug, phone, address, city, created_by)
  values (trim(p_name), lower(trim(p_slug)), p_phone, p_address, p_city, v_user_id)
  returning id into v_org_id;

  insert into public.memberships (organization_id, user_id, role_id, status)
  values (v_org_id, v_user_id, v_owner_role_id, 'ACTIVE');

  update public.profiles
  set default_organization_id = coalesce(default_organization_id, v_org_id)
  where id = v_user_id;

  -- Default Main Warehouse
  insert into public.warehouses (organization_id, code, name, address, city, is_default, is_active)
  values (v_org_id, 'WH-01', 'Main Warehouse', p_address, p_city, true, true);

  -- Default Cash Drawer
  insert into public.cash_accounts (organization_id, name, account_type, current_balance, is_default, is_active)
  values (v_org_id, 'Main Cash Drawer', 'CASH_DRAWER', 0, true, true);

  -- Default FMCG Base & Packaging Units
  insert into public.units (organization_id, name, short_code, is_base) values
    (v_org_id, 'Piece', 'PCS', true),
    (v_org_id, 'Packet', 'PKT', true),
    (v_org_id, 'Carton', 'CTN', false),
    (v_org_id, 'Kilogram', 'KG', true),
    (v_org_id, 'Liter', 'LTR', true)
  on conflict (organization_id, short_code) do nothing;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (v_org_id, v_user_id, 'organization.created', 'organization', v_org_id, jsonb_build_object('name', p_name, 'slug', p_slug));

  return v_org_id;
end;
$$;

create or replace function public.accept_organization_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_inv public.invitations%rowtype;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select email into v_user_email from auth.users where id = v_user_id;

  select * into v_inv
  from public.invitations
  where token = p_token
    and status = 'PENDING'
  for update;

  if not found then
    raise exception 'Invitation not found or already processed';
  end if;

  if v_inv.expires_at < timezone('utc', now()) then
    update public.invitations set status = 'EXPIRED' where id = v_inv.id;
    raise exception 'Invitation has expired';
  end if;

  if lower(v_inv.email) <> lower(coalesce(v_user_email, '')) then
    raise exception 'Invitation email does not match signed-in account';
  end if;

  insert into public.memberships (organization_id, user_id, role_id, status)
  values (v_inv.organization_id, v_user_id, v_inv.role_id, 'ACTIVE')
  on conflict (organization_id, user_id) do update
    set role_id = excluded.role_id, status = 'ACTIVE';

  update public.invitations
  set status = 'ACCEPTED', accepted_at = timezone('utc', now())
  where id = v_inv.id;

  update public.profiles
  set default_organization_id = v_inv.organization_id
  where id = v_user_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (v_inv.organization_id, v_user_id, 'invitation.accepted', 'invitation', v_inv.id, jsonb_build_object('email', v_inv.email));

  return v_inv.organization_id;
end;
$$;

create or replace function public.next_document_number(
  p_org_id uuid,
  p_doc_type text,
  p_prefix text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next integer;
  v_year text;
begin
  if not private.is_org_member(p_org_id) then
    raise exception 'Access denied to organization';
  end if;

  v_year := to_char(timezone('Asia/Dhaka', now()), 'YYYY');

  insert into public.document_sequences (organization_id, document_type, prefix, last_number)
  values (p_org_id, p_doc_type, p_prefix, 1)
  on conflict (organization_id, document_type)
  do update set last_number = public.document_sequences.last_number + 1,
                updated_at = timezone('utc', now())
  returning last_number into v_next;

  return p_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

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
  p_allow_negative_override boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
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
  elsif p_movement_type in ('SALES_RETURN') and not (private.has_org_permission(p_org_id, 'sales:manage') or private.has_org_permission(p_org_id, 'inventory:adjust')) then
    raise exception 'Permission denied: sales:manage or inventory:adjust required';
  elsif p_movement_type in ('PURCHASE_RETURN') and not (private.has_org_permission(p_org_id, 'purchases:manage') or private.has_org_permission(p_org_id, 'inventory:adjust')) then
    raise exception 'Permission denied: purchases:manage or inventory:adjust required';
  elsif p_movement_type in ('OPENING_STOCK', 'TRANSFER_IN', 'TRANSFER_OUT', 'DAMAGE', 'EXPIRY_WRITEOFF', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
    and not (private.has_org_permission(p_org_id, 'inventory:adjust') or private.has_org_permission(p_org_id, 'imports:manage')) then
    raise exception 'Permission denied: inventory:adjust required';
  end if;

  if p_quantity_base <= 0 then
    raise exception 'Quantity must be positive';
  end if;

  v_is_inbound := p_movement_type in ('OPENING_STOCK', 'PURCHASE_RECEIPT', 'SALES_RETURN', 'TRANSFER_IN', 'ADJUSTMENT_IN');
  v_signed_qty := case when v_is_inbound then p_quantity_base else -p_quantity_base end;

  -- Lock or create stock balance row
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
    reference_type, reference_id, reference_number, notes, created_by
  )
  values (
    p_org_id, p_warehouse_id, p_product_id, p_batch_id,
    p_movement_type, v_signed_qty, v_effective_unit_cost, round(p_quantity_base * v_effective_unit_cost, 2),
    p_reference_type, p_reference_id, p_reference_number, p_notes, v_user_id
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;
