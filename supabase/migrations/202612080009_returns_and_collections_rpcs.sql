-- Milestone 5 Part 2: Sales Returns, Credit Notes, Customer Payments, and Multi-Invoice Allocations

create or replace function public.create_sales_return_with_credit_note(
  p_org_id uuid,
  p_customer_id uuid,
  p_warehouse_id uuid,
  p_sales_invoice_id uuid default null,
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
  v_existing public.sales_returns%rowtype;
  v_existing_cn public.credit_notes%rowtype;
  v_customer public.customers%rowtype;
  v_invoice public.sales_invoices%rowtype;
  v_return_id uuid;
  v_return_number text;
  v_cn_id uuid;
  v_cn_number text;
  v_line jsonb;
  v_line_idx integer := 0;
  v_product_id uuid;
  v_unit_id uuid;
  v_qty numeric(14, 4);
  v_factor numeric(14, 4);
  v_qty_base numeric(14, 4);
  v_batch_id uuid;
  v_condition text;
  v_unit_price numeric(14, 2);
  v_line_total numeric(14, 2);
  v_total_amount numeric(14, 2) := 0;
  v_ret_res jsonb;
  v_mov_id uuid;
  v_unit_cost numeric(14, 4);
  v_line_idem text;
  v_new_balance numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'sales:manage') or private.has_org_permission(p_org_id, 'inventory:adjust')) then
    raise exception 'Permission denied: sales:manage required';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.sales_returns
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      select * into v_existing_cn
      from public.credit_notes
      where sales_return_id = v_existing.id and organization_id = p_org_id
      limit 1;
      return jsonb_build_object(
        'return_id', v_existing.id,
        'return_number', v_existing.return_number,
        'credit_note_id', v_existing_cn.id,
        'credit_note_number', v_existing_cn.credit_note_number,
        'total_amount', v_existing.total_amount,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one return line is required';
  end if;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Customer not found in organization';
  end if;

  if not exists (select 1 from public.warehouses where id = p_warehouse_id and organization_id = p_org_id) then
    raise exception 'Warehouse not found in organization';
  end if;

  if p_sales_invoice_id is not null then
    select * into v_invoice
    from public.sales_invoices
    where id = p_sales_invoice_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Sales invoice not found in organization';
    end if;
    if v_invoice.customer_id <> p_customer_id then
      raise exception 'Sales invoice belongs to a different customer';
    end if;
    if v_invoice.status = 'VOID' then
      raise exception 'Cannot create return for a void invoice';
    end if;
  end if;

  v_return_number := public.next_document_number(p_org_id, 'SALES_RETURN', 'SRT');

  insert into public.sales_returns (
    organization_id, return_number, customer_id, warehouse_id, sales_invoice_id,
    status, return_date, total_amount, reason, created_by, idempotency_key
  ) values (
    p_org_id, v_return_number, p_customer_id, p_warehouse_id, p_sales_invoice_id,
    'POSTED', coalesce(p_return_date, current_date), 0, p_reason, v_user_id, p_idempotency_key
  )
  returning id into v_return_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_line_idx := v_line_idx + 1;
    v_product_id := (v_line->>'product_id')::uuid;
    v_unit_id := (v_line->>'unit_id')::uuid;
    v_qty := coalesce((v_line->>'quantity')::numeric, 0);
    v_batch_id := nullif(v_line->>'batch_id', '')::uuid;
    v_condition := upper(coalesce(nullif(trim(v_line->>'condition'), ''), 'SALEABLE'));

    if v_qty <= 0 then
      raise exception 'Return line quantity must be positive';
    end if;

    v_factor := private.resolve_unit_conversion(p_org_id, v_product_id, v_unit_id);
    v_qty_base := round(v_qty * v_factor, 4);

    if v_line ? 'unit_price' and v_line->>'unit_price' is not null then
      v_unit_price := round((v_line->>'unit_price')::numeric, 2);
    elsif p_sales_invoice_id is not null then
      select sil.unit_price into v_unit_price
      from public.sales_invoice_lines sil
      where sil.sales_invoice_id = p_sales_invoice_id
        and sil.organization_id = p_org_id
        and sil.product_id = v_product_id
      limit 1;
      if v_unit_price is null then
        v_unit_price := public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id);
      end if;
    else
      v_unit_price := public.resolve_customer_unit_price(p_org_id, p_customer_id, v_product_id, v_unit_id);
    end if;

    v_line_total := round(v_qty * v_unit_price, 2);
    v_total_amount := v_total_amount + v_line_total;

    v_line_idem := case when p_idempotency_key is not null then p_idempotency_key || ':ret:' || v_line_idx::text else null end;

    v_ret_res := public.return_inventory_stock(
      p_org_id, p_warehouse_id, v_product_id, v_unit_id, v_qty, v_batch_id,
      'SALES_RETURN', v_condition, v_return_number, p_reason, v_line_idem
    );

    v_mov_id := (v_ret_res->>'movement_id')::uuid;
    select coalesce(unit_cost, 0) into v_unit_cost
    from public.stock_movements
    where id = v_mov_id;

    insert into public.sales_return_lines (
      organization_id, sales_return_id, product_id, batch_id, unit_id,
      quantity, quantity_base, unit_price, unit_cost, line_total
    ) values (
      p_org_id, v_return_id, v_product_id, v_batch_id, v_unit_id,
      v_qty, v_qty_base, v_unit_price, coalesce(v_unit_cost, 0), v_line_total
    );
  end loop;

  update public.sales_returns
  set total_amount = v_total_amount, updated_at = timezone('utc', now())
  where id = v_return_id;

  if v_total_amount > 0 then
    v_cn_number := public.next_document_number(p_org_id, 'CREDIT_NOTE', 'CN');
    insert into public.credit_notes (
      organization_id, credit_note_number, customer_id, sales_return_id, sales_invoice_id,
      amount, remaining_amount, issue_date, reason, status, created_by, idempotency_key
    ) values (
      p_org_id, v_cn_number, p_customer_id, v_return_id, p_sales_invoice_id,
      v_total_amount, v_total_amount, coalesce(p_return_date, current_date),
      coalesce(p_reason, 'Sales return ' || v_return_number), 'OPEN', v_user_id, p_idempotency_key
    )
    returning id into v_cn_id;

    v_new_balance := v_customer.outstanding_balance - v_total_amount;
    update public.customers
    set outstanding_balance = v_new_balance,
        updated_at = timezone('utc', now())
    where id = p_customer_id;
  else
    v_new_balance := v_customer.outstanding_balance;
  end if;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'sales_return.created', 'sales_return', v_return_id,
    jsonb_build_object(
      'return_number', v_return_number,
      'credit_note_id', v_cn_id,
      'credit_note_number', v_cn_number,
      'customer_id', p_customer_id,
      'total_amount', v_total_amount,
      'new_customer_outstanding', v_new_balance
    )
  );

  return jsonb_build_object(
    'return_id', v_return_id,
    'return_number', v_return_number,
    'credit_note_id', v_cn_id,
    'credit_note_number', v_cn_number,
    'total_amount', v_total_amount,
    'customer_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.record_customer_payment(
  p_org_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method text default 'CASH',
  p_payment_date date default current_date,
  p_reference_number text default null,
  p_collector_name text default null,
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
  v_existing public.payments%rowtype;
  v_customer public.customers%rowtype;
  v_payment_id uuid;
  v_payment_number text;
  v_alloc jsonb;
  v_inv_id uuid;
  v_alloc_amt numeric(14, 2);
  v_inv public.sales_invoices%rowtype;
  v_allocated_total numeric(14, 2) := 0;
  v_unallocated numeric(14, 2);
  v_new_paid numeric(14, 2);
  v_new_inv_status text;
  v_new_balance numeric(14, 2);
  v_cash_account_id uuid;
  v_cash_session_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'collections:record') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied: collections:record required';
  end if;

  if p_payment_method not in ('CASH', 'BANK_TRANSFER', 'MFS', 'CHEQUE') then
    raise exception 'Invalid payment method';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.payments
    where organization_id = p_org_id and idempotency_key = p_idempotency_key;
    if found then
      select outstanding_balance into v_new_balance
      from public.customers where id = p_customer_id;
      return jsonb_build_object(
        'payment_id', v_existing.id,
        'payment_number', v_existing.payment_number,
        'amount', v_existing.amount,
        'allocated_amount', v_existing.allocated_amount,
        'unallocated_amount', v_existing.unallocated_amount,
        'customer_outstanding_balance', v_new_balance,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_amount is null or round(p_amount, 2) <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Customer not found in organization';
  end if;

  v_payment_number := public.next_document_number(p_org_id, 'CUSTOMER_PAYMENT', 'PAY');

  insert into public.payments (
    organization_id, payment_number, customer_id, payment_method,
    amount, allocated_amount, unallocated_amount, payment_date,
    reference_number, collector_user_id, collector_name, idempotency_key,
    status, notes, created_by
  ) values (
    p_org_id, v_payment_number, p_customer_id, p_payment_method,
    round(p_amount, 2), 0, round(p_amount, 2), coalesce(p_payment_date, current_date),
    p_reference_number, v_user_id, p_collector_name, p_idempotency_key,
    'POSTED', p_notes, v_user_id
  )
  returning id into v_payment_id;

  if p_allocations is not null and jsonb_typeof(p_allocations) = 'array' then
    for v_alloc in select * from jsonb_array_elements(p_allocations)
    loop
      v_inv_id := (v_alloc->>'sales_invoice_id')::uuid;
      v_alloc_amt := round(coalesce((v_alloc->>'amount')::numeric, 0), 2);
      if v_alloc_amt <= 0 then
        raise exception 'Allocation amount must be positive';
      end if;

      select * into v_inv
      from public.sales_invoices
      where id = v_inv_id and organization_id = p_org_id
      for update;
      if not found then
        raise exception 'Sales invoice % not found in organization', v_inv_id;
      end if;
      if v_inv.customer_id <> p_customer_id then
        raise exception 'Invoice belongs to a different customer';
      end if;
      if v_inv.status = 'VOID' then
        raise exception 'Cannot allocate payment to a void invoice';
      end if;
      if v_inv.paid_amount + v_alloc_amt > v_inv.total_amount then
        raise exception 'Allocation % exceeds remaining balance % on invoice %',
          v_alloc_amt, (v_inv.total_amount - v_inv.paid_amount), v_inv.invoice_number;
      end if;

      insert into public.payment_allocations (organization_id, payment_id, sales_invoice_id, amount)
      values (p_org_id, v_payment_id, v_inv_id, v_alloc_amt);

      v_new_paid := v_inv.paid_amount + v_alloc_amt;
      v_new_inv_status := case when v_new_paid >= v_inv.total_amount then 'PAID' else 'PARTIALLY_PAID' end;

      update public.sales_invoices
      set paid_amount = v_new_paid,
          status = v_new_inv_status,
          updated_at = timezone('utc', now())
      where id = v_inv_id;

      v_allocated_total := v_allocated_total + v_alloc_amt;
    end loop;
  end if;

  if v_allocated_total > round(p_amount, 2) then
    raise exception 'Total allocations (%) exceed payment amount (%)', v_allocated_total, round(p_amount, 2);
  end if;

  v_unallocated := round(p_amount, 2) - v_allocated_total;

  update public.payments
  set allocated_amount = v_allocated_total,
      unallocated_amount = v_unallocated,
      updated_at = timezone('utc', now())
  where id = v_payment_id;

  v_new_balance := v_customer.outstanding_balance - round(p_amount, 2);
  update public.customers
  set outstanding_balance = v_new_balance,
      updated_at = timezone('utc', now())
  where id = p_customer_id;

  if p_payment_method = 'CASH' then
    select id, cash_account_id into v_cash_session_id, v_cash_account_id
    from public.cash_sessions
    where organization_id = p_org_id and status = 'OPEN'
    order by opened_at desc
    limit 1
    for update;

    if v_cash_account_id is null then
      select id into v_cash_account_id
      from public.cash_accounts
      where organization_id = p_org_id and account_type = 'CASH_DRAWER' and is_active = true
      order by is_default desc, created_at asc
      limit 1;
    end if;

    if v_cash_account_id is not null then
      insert into public.cash_movements (
        organization_id, cash_account_id, cash_session_id, movement_type,
        amount, reference_type, reference_id, description, created_by
      ) values (
        p_org_id, v_cash_account_id, v_cash_session_id, 'COLLECTION',
        round(p_amount, 2), 'PAYMENT', v_payment_id,
        'Customer collection ' || v_payment_number, v_user_id
      );

      update public.cash_accounts
      set current_balance = current_balance + round(p_amount, 2),
          updated_at = timezone('utc', now())
      where id = v_cash_account_id;

      if v_cash_session_id is not null then
        update public.cash_sessions
        set collections_total = collections_total + round(p_amount, 2),
            expected_closing_cash = expected_closing_cash + round(p_amount, 2),
            updated_at = timezone('utc', now())
        where id = v_cash_session_id;
      end if;
    end if;
  end if;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'payment.recorded', 'payment', v_payment_id,
    jsonb_build_object(
      'payment_number', v_payment_number,
      'customer_id', p_customer_id,
      'payment_method', p_payment_method,
      'amount', round(p_amount, 2),
      'allocated_amount', v_allocated_total,
      'unallocated_amount', v_unallocated,
      'new_customer_outstanding', v_new_balance
    )
  );

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'payment_number', v_payment_number,
    'amount', round(p_amount, 2),
    'allocated_amount', v_allocated_total,
    'unallocated_amount', v_unallocated,
    'customer_outstanding_balance', v_new_balance,
    'idempotent_replay', false
  );
end;
$$;

create or replace function public.allocate_unallocated_payment(
  p_org_id uuid,
  p_payment_id uuid,
  p_allocations jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_payment public.payments%rowtype;
  v_alloc jsonb;
  v_inv_id uuid;
  v_alloc_amt numeric(14, 2);
  v_inv public.sales_invoices%rowtype;
  v_added_total numeric(14, 2) := 0;
  v_new_paid numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'collections:record') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied: collections:record required';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Payment not found in organization';
  end if;
  if v_payment.status <> 'POSTED' then
    raise exception 'Only posted payments can be allocated';
  end if;

  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'At least one allocation is required';
  end if;

  for v_alloc in select * from jsonb_array_elements(p_allocations)
  loop
    v_inv_id := (v_alloc->>'sales_invoice_id')::uuid;
    v_alloc_amt := round(coalesce((v_alloc->>'amount')::numeric, 0), 2);
    if v_alloc_amt <= 0 then
      raise exception 'Allocation amount must be positive';
    end if;

    select * into v_inv
    from public.sales_invoices
    where id = v_inv_id and organization_id = p_org_id
    for update;
    if not found then
      raise exception 'Invoice not found';
    end if;
    if v_inv.customer_id <> v_payment.customer_id then
      raise exception 'Invoice customer mismatch';
    end if;
    if v_inv.status = 'VOID' then
      raise exception 'Cannot allocate to void invoice';
    end if;
    if v_inv.paid_amount + v_alloc_amt > v_inv.total_amount then
      raise exception 'Allocation exceeds remaining invoice due on %', v_inv.invoice_number;
    end if;

    insert into public.payment_allocations (organization_id, payment_id, sales_invoice_id, amount)
    values (p_org_id, p_payment_id, v_inv_id, v_alloc_amt)
    on conflict (payment_id, sales_invoice_id)
    do update set amount = public.payment_allocations.amount + excluded.amount;

    v_new_paid := v_inv.paid_amount + v_alloc_amt;
    update public.sales_invoices
    set paid_amount = v_new_paid,
        status = case when v_new_paid >= v_inv.total_amount then 'PAID' else 'PARTIALLY_PAID' end,
        updated_at = timezone('utc', now())
    where id = v_inv_id;

    v_added_total := v_added_total + v_alloc_amt;
  end loop;

  if v_added_total > v_payment.unallocated_amount then
    raise exception 'Allocation total (%) exceeds unallocated payment amount (%)', v_added_total, v_payment.unallocated_amount;
  end if;

  update public.payments
  set allocated_amount = allocated_amount + v_added_total,
      unallocated_amount = unallocated_amount - v_added_total,
      updated_at = timezone('utc', now())
  where id = p_payment_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'payment.allocated', 'payment', p_payment_id,
    jsonb_build_object(
      'payment_number', v_payment.payment_number,
      'added_allocation', v_added_total,
      'remaining_unallocated', v_payment.unallocated_amount - v_added_total
    )
  );

  return jsonb_build_object(
    'payment_id', p_payment_id,
    'allocated_amount', v_payment.allocated_amount + v_added_total,
    'unallocated_amount', v_payment.unallocated_amount - v_added_total
  );
end;
$$;

create or replace function public.apply_credit_note_to_invoice(
  p_org_id uuid,
  p_credit_note_id uuid,
  p_sales_invoice_id uuid,
  p_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_cn public.credit_notes%rowtype;
  v_inv public.sales_invoices%rowtype;
  v_apply_amt numeric(14, 2);
  v_new_paid numeric(14, 2);
  v_new_cn_rem numeric(14, 2);
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not (private.has_org_permission(p_org_id, 'collections:record') or private.has_org_permission(p_org_id, 'sales:manage')) then
    raise exception 'Permission denied';
  end if;

  select * into v_cn
  from public.credit_notes
  where id = p_credit_note_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Credit note not found';
  end if;
  if v_cn.status <> 'OPEN' or v_cn.remaining_amount <= 0 then
    raise exception 'Credit note has no remaining balance';
  end if;

  select * into v_inv
  from public.sales_invoices
  where id = p_sales_invoice_id and organization_id = p_org_id
  for update;
  if not found then
    raise exception 'Invoice not found';
  end if;
  if v_inv.customer_id <> v_cn.customer_id then
    raise exception 'Credit note and invoice belong to different customers';
  end if;
  if v_inv.status = 'VOID' then
    raise exception 'Cannot apply credit note to void invoice';
  end if;

  v_apply_amt := coalesce(round(p_amount, 2), least(v_cn.remaining_amount, v_inv.total_amount - v_inv.paid_amount));
  if v_apply_amt <= 0 then
    raise exception 'Applied amount must be positive';
  end if;
  if v_apply_amt > v_cn.remaining_amount then
    raise exception 'Applied amount exceeds credit note remaining balance';
  end if;
  if v_apply_amt > (v_inv.total_amount - v_inv.paid_amount) then
    raise exception 'Applied amount exceeds invoice remaining balance';
  end if;

  v_new_cn_rem := v_cn.remaining_amount - v_apply_amt;
  update public.credit_notes
  set remaining_amount = v_new_cn_rem,
      sales_invoice_id = coalesce(sales_invoice_id, p_sales_invoice_id),
      status = case when v_new_cn_rem = 0 then 'APPLIED' else 'OPEN' end,
      updated_at = timezone('utc', now())
  where id = p_credit_note_id;

  v_new_paid := v_inv.paid_amount + v_apply_amt;
  update public.sales_invoices
  set paid_amount = v_new_paid,
      status = case when v_new_paid >= v_inv.total_amount then 'PAID' else 'PARTIALLY_PAID' end,
      updated_at = timezone('utc', now())
  where id = p_sales_invoice_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id, v_user_id, 'credit_note.applied', 'credit_note', p_credit_note_id,
    jsonb_build_object(
      'credit_note_number', v_cn.credit_note_number,
      'sales_invoice_id', p_sales_invoice_id,
      'invoice_number', v_inv.invoice_number,
      'applied_amount', v_apply_amt,
      'remaining_credit_note', v_new_cn_rem
    )
  );

  return jsonb_build_object(
    'credit_note_id', p_credit_note_id,
    'sales_invoice_id', p_sales_invoice_id,
    'applied_amount', v_apply_amt,
    'remaining_amount', v_new_cn_rem,
    'invoice_paid_amount', v_new_paid
  );
end;
$$;

revoke execute on function public.create_sales_return_with_credit_note(uuid, uuid, uuid, uuid, date, text, jsonb, text) from public, anon;
grant execute on function public.create_sales_return_with_credit_note(uuid, uuid, uuid, uuid, date, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.record_customer_payment(uuid, uuid, numeric, text, date, text, text, text, jsonb, text) from public, anon;
grant execute on function public.record_customer_payment(uuid, uuid, numeric, text, date, text, text, text, jsonb, text) to authenticated, service_role;

revoke execute on function public.allocate_unallocated_payment(uuid, uuid, jsonb) from public, anon;
grant execute on function public.allocate_unallocated_payment(uuid, uuid, jsonb) to authenticated, service_role;

revoke execute on function public.apply_credit_note_to_invoice(uuid, uuid, uuid, numeric) from public, anon;
grant execute on function public.apply_credit_note_to_invoice(uuid, uuid, uuid, numeric) to authenticated, service_role;
