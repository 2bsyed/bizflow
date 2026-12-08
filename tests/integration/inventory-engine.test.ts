import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const userEmail = process.env.BIZFLOW_INV_TEST_EMAIL;
const userPassword = process.env.BIZFLOW_INV_TEST_PASSWORD;

const hasLiveEnv = Boolean(url && anonKey && userEmail && userPassword);

describe.skipIf(!hasLiveEnv)('Live Transactional Inventory Engine Workflow', () => {
  it('executes Receive 100 CTN -> Dispatch 10 CTN -> Return 2 CTN = 92 CTN (2,208 units), plus idempotency, negative stock guard, transfer, expiry & audit logs', async () => {
    const sb = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const signIn = await sb.auth.signInWithPassword({
      email: userEmail!,
      password: userPassword!,
    });
    expect(signIn.error).toBeNull();

    const suffix = Date.now();
    const orgRes = await sb.rpc('create_organization_with_owner', {
      p_name: `Inventory Test Org ${suffix}`,
      p_slug: `inv-test-org-${suffix}`,
      p_city: 'Dhaka',
    });
    expect(orgRes.error).toBeNull();
    const orgId = orgRes.data as string;

    // Fetch default warehouse and units (PCS and CTN)
    const { data: wh1 } = await sb
      .from('warehouses')
      .select('id')
      .eq('organization_id', orgId)
      .eq('is_default', true)
      .single();
    expect(wh1).toBeTruthy();

    const { data: units } = await sb
      .from('units')
      .select('id, short_code')
      .eq('organization_id', orgId);
    const pcsUnit = units!.find((u) => u.short_code === 'PCS')!;
    const ctnUnit = units!.find((u) => u.short_code === 'CTN')!;
    expect(pcsUnit).toBeTruthy();
    expect(ctnUnit).toBeTruthy();

    // Create product: 1 Carton = 24 Units
    const { data: product, error: prodErr } = await sb
      .from('products')
      .insert({
        organization_id: orgId,
        sku: `MILK-${suffix}`,
        name: 'Fresh Milk 500ml',
        base_unit_id: pcsUnit.id,
        default_purchase_unit_id: ctnUnit.id,
        default_selling_unit_id: pcsUnit.id,
        purchase_price: 50,
        selling_price: 62,
        reorder_threshold: 120,
        track_batches: true,
        track_expiry: true,
      })
      .select('id')
      .single();
    expect(prodErr).toBeNull();

    const { error: convErr } = await sb.from('product_units').insert({
      organization_id: orgId,
      product_id: product!.id,
      unit_id: ctnUnit.id,
      conversion_factor: 24,
      is_purchase_unit: true,
      is_selling_unit: true,
    });
    expect(convErr).toBeNull();

    // STEP 1: Receive 100 cartons @ ৳1,200/carton (= ৳50/unit, 2,400 units)
    const rcvKey = `rcv-100-${suffix}`;
    const rcvRes = await sb.rpc('receive_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 100,
      p_unit_cost_per_selected_unit: 1200,
      p_batch_number: `B-GOOD-${suffix}`,
      p_expiry_date: '2028-12-31',
      p_idempotency_key: rcvKey,
    });
    expect(rcvRes.error).toBeNull();
    expect(Number(rcvRes.data.quantity_base)).toBe(2400);
    expect(Number(rcvRes.data.unit_cost_base)).toBe(50);

    // Idempotent replay check: same key must NOT add another 2,400 units
    const rcvReplay = await sb.rpc('receive_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 100,
      p_unit_cost_per_selected_unit: 1200,
      p_batch_number: `B-GOOD-${suffix}`,
      p_expiry_date: '2028-12-31',
      p_idempotency_key: rcvKey,
    });
    expect(rcvReplay.error).toBeNull();
    expect(rcvReplay.data.idempotent_replay).toBe(true);

    // STEP 2: Dispatch 10 cartons (240 units)
    const dspRes = await sb.rpc('dispatch_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 10,
      p_idempotency_key: `dsp-10-${suffix}`,
    });
    expect(dspRes.error).toBeNull();
    expect(Number(dspRes.data.quantity_base)).toBe(240);

    // STEP 3: Return 2 cartons (48 units) accepted back into saleable inventory
    const retRes = await sb.rpc('return_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 2,
      p_batch_id: rcvRes.data.batch_id,
      p_return_kind: 'SALES_RETURN',
      p_condition: 'SALEABLE',
      p_idempotency_key: `ret-2-${suffix}`,
    });
    expect(retRes.error).toBeNull();
    expect(Number(retRes.data.quantity_base)).toBe(48);

    // VERIFY RESULTING STOCK = 92 cartons = 2,208 units, valuation = 2,208 * 50 = 110,400
    const { data: balanceAfterReturn } = await sb
      .from('stock_balances')
      .select('quantity_on_hand, weighted_avg_cost')
      .eq('organization_id', orgId)
      .eq('warehouse_id', wh1!.id)
      .eq('product_id', product!.id)
      .eq('batch_id', rcvRes.data.batch_id)
      .single();

    expect(Number(balanceAfterReturn!.quantity_on_hand)).toBe(2208);
    expect(Number(balanceAfterReturn!.quantity_on_hand) / 24).toBe(92);
    expect(Number(balanceAfterReturn!.weighted_avg_cost)).toBe(50);
    expect(
      Number(balanceAfterReturn!.quantity_on_hand) * Number(balanceAfterReturn!.weighted_avg_cost),
    ).toBe(110400);

    // VERIFY MOVEMENT RECORDS & COSTS
    const { data: movements } = await sb
      .from('stock_movements')
      .select('movement_type, quantity_base, unit_cost, total_cost')
      .eq('organization_id', orgId)
      .eq('product_id', product!.id)
      .order('created_at', { ascending: true });

    expect(movements).toHaveLength(3);
    expect(movements![0]).toMatchObject({
      movement_type: 'PURCHASE_RECEIPT',
      quantity_base: 2400,
      unit_cost: 50,
      total_cost: 120000,
    });
    expect(movements![1]).toMatchObject({
      movement_type: 'SALE_DISPATCH',
      quantity_base: -240,
      unit_cost: 50,
      total_cost: 12000,
    });
    expect(movements![2]).toMatchObject({
      movement_type: 'SALES_RETURN',
      quantity_base: 48,
      unit_cost: 50,
      total_cost: 2400,
    });

    // STEP 4: Negative stock prevention check (try dispatching 100 cartons = 2,400 > 2,208)
    const overDispatch = await sb.rpc('dispatch_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 100,
      p_idempotency_key: `dsp-over-${suffix}`,
    });
    expect(overDispatch.error).not.toBeNull();
    expect(overDispatch.error!.message).toMatch(/Insufficient/i);

    // STEP 5: Warehouse Transfer (10 cartons = 240 units from WH-01 to WH-02)
    const { data: wh2 } = await sb
      .from('warehouses')
      .insert({
        organization_id: orgId,
        code: 'WH-02',
        name: 'Gazipur Hub',
      })
      .select('id')
      .single();

    const trfRes = await sb.rpc('execute_stock_transfer', {
      p_org_id: orgId,
      p_from_warehouse_id: wh1!.id,
      p_to_warehouse_id: wh2!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 10,
      p_batch_id: rcvRes.data.batch_id,
      p_idempotency_key: `trf-10-${suffix}`,
    });
    expect(trfRes.error).toBeNull();

    const { data: allBalances } = await sb
      .from('stock_balances')
      .select('warehouse_id, quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('product_id', product!.id);

    const wh1Qty = Number(allBalances!.find((b) => b.warehouse_id === wh1!.id)!.quantity_on_hand);
    const wh2Qty = Number(allBalances!.find((b) => b.warehouse_id === wh2!.id)!.quantity_on_hand);
    expect(wh1Qty).toBe(1968);
    expect(wh2Qty).toBe(240);
    expect(wh1Qty + wh2Qty).toBe(2208);

    // STEP 6: Expired batch dispatch block + Expiry Write-off + Damage Adjustment + Audit Logs
    const expRcv = await sb.rpc('receive_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: pcsUnit.id,
      p_quantity: 10,
      p_unit_cost_per_selected_unit: 50,
      p_batch_number: `B-EXP-${suffix}`,
      p_expiry_date: '2020-01-01',
      p_idempotency_key: `rcv-exp-${suffix}`,
    });
    expect(expRcv.error).toBeNull();

    const expDispatch = await sb.rpc('dispatch_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: pcsUnit.id,
      p_quantity: 5,
      p_batch_id: expRcv.data.batch_id,
      p_idempotency_key: `dsp-exp-${suffix}`,
    });
    expect(expDispatch.error).not.toBeNull();
    expect(expDispatch.error!.message).toMatch(/expired/i);

    const expWriteOff = await sb.rpc('execute_stock_adjustment', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_reason_type: 'EXPIRY_WRITEOFF',
      p_delta_quantity_base: -10,
      p_batch_id: expRcv.data.batch_id,
      p_notes: 'Write off expired batch',
      p_idempotency_key: `adj-exp-${suffix}`,
    });
    expect(expWriteOff.error).toBeNull();

    const { data: audits } = await sb
      .from('audit_logs')
      .select('action')
      .eq('organization_id', orgId)
      .eq('action', 'stock.movement_posted');
    expect((audits ?? []).length).toBeGreaterThanOrEqual(7);
  }, 30000);
});
