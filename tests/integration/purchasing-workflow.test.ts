import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const userEmail = process.env.BIZFLOW_PURCH_TEST_EMAIL || process.env.BIZFLOW_SALES_TEST_EMAIL;
const userPassword =
  process.env.BIZFLOW_PURCH_TEST_PASSWORD || process.env.BIZFLOW_SALES_TEST_PASSWORD;

const hasLiveEnv = Boolean(url && anonKey && userEmail && userPassword);

describe.skipIf(!hasLiveEnv)('Live Transactional Purchasing & Supplier Payables Workflow', () => {
  it('enforces PO (no stock impact) -> Partial GRN (saleable + damaged split) -> Purchase Bill -> Idempotent Supplier Payment -> Purchase Return', async () => {
    const sb = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const signIn = await sb.auth.signInWithPassword({
      email: userEmail!,
      password: userPassword!,
    });
    expect(signIn.error).toBeNull();

    const suffix = Date.now();
    const orgRes = await sb.rpc('create_organization_with_owner', {
      p_name: `Purch Test Org ${suffix}`,
      p_slug: `purch-test-org-${suffix}`,
      p_city: 'Dhaka',
    });
    expect(orgRes.error).toBeNull();
    const orgId = orgRes.data as string;

    const { data: wh1 } = await sb
      .from('warehouses')
      .select('id')
      .eq('organization_id', orgId)
      .eq('is_default', true)
      .single();
    const { data: units } = await sb
      .from('units')
      .select('id, short_code')
      .eq('organization_id', orgId);
    const pcsUnit = units!.find((u) => u.short_code === 'PCS')!;
    const ctnUnit = units!.find((u) => u.short_code === 'CTN')!;

    const { data: supplier, error: supErr } = await sb
      .from('suppliers')
      .insert({
        organization_id: orgId,
        code: `SUP-${suffix}`,
        name: 'Bengal Beverage Factory',
        payment_terms_days: 15,
      })
      .select('id')
      .single();
    expect(supErr).toBeNull();

    const { data: product } = await sb
      .from('products')
      .insert({
        organization_id: orgId,
        sku: `JUICE-${suffix}`,
        name: 'Mango Juice 250ml',
        base_unit_id: pcsUnit.id,
        default_purchase_unit_id: ctnUnit.id,
        default_selling_unit_id: ctnUnit.id,
        purchase_price: 20,
        selling_price: 30,
        track_batches: true,
        track_expiry: true,
      })
      .select('id')
      .single();

    await sb.from('product_units').insert({
      organization_id: orgId,
      product_id: product!.id,
      unit_id: ctnUnit.id,
      conversion_factor: 24,
      is_purchase_unit: true,
      is_selling_unit: true,
    });

    // 1) Create PO for 10 CTN (= 240 PCS @ ৳480/CTN = ৳4,800) — must NOT add stock!
    const poRes = await sb.rpc('create_purchase_order', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_warehouse_id: wh1!.id,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 10, unit_cost: 480 }],
      p_idempotency_key: `po-${suffix}`,
    });
    expect(poRes.error).toBeNull();
    const poId = poRes.data.purchase_order_id as string;

    const { data: balAfterPo } = await sb
      .from('stock_balances')
      .select('quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('product_id', product!.id);
    expect(balAfterPo).toEqual([]);

    const { data: poLines } = await sb
      .from('purchase_order_lines')
      .select('id')
      .eq('purchase_order_id', poId);

    // 2) Confirm GRN: 7 CTN good (168 PCS), 1 CTN damaged (excluded from stock)
    const grnRes = await sb.rpc('confirm_goods_receipt', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_warehouse_id: wh1!.id,
      p_purchase_order_id: poId,
      p_idempotency_key: `grn-${suffix}`,
      p_lines: [
        {
          purchase_order_line_id: poLines![0]!.id,
          product_id: product!.id,
          unit_id: ctnUnit.id,
          batch_number: `J-${suffix}`,
          expiry_date: '2028-06-30',
          received_quantity: 7,
          damaged_quantity: 1,
          unit_cost: 480,
        },
      ],
    });
    expect(grnRes.error).toBeNull();
    expect(Number(grnRes.data.quantity_base_received)).toBe(168);

    const { data: poAfterGrn } = await sb
      .from('purchase_orders')
      .select('status')
      .eq('id', poId)
      .single();
    expect(poAfterGrn!.status).toBe('PARTIALLY_RECEIVED');

    // 3) Post Purchase Invoice from GRN => 7 CTN * 480 = ৳3,360 supplier payable
    const pinvRes = await sb.rpc('create_purchase_invoice', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_purchase_order_id: poId,
      p_goods_receipt_id: grnRes.data.goods_receipt_id,
      p_idempotency_key: `pinv-${suffix}`,
    });
    expect(pinvRes.error).toBeNull();
    expect(Number(pinvRes.data.total_amount)).toBe(3360);
    expect(Number(pinvRes.data.supplier_outstanding_balance)).toBe(3360);

    // 4) Idempotent Supplier Payment of ৳1,500 => remaining payable = ৳1,860
    const spayKey = `spay-${suffix}`;
    const spayRes = await sb.rpc('record_supplier_payment', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_amount: 1500,
      p_payment_method: 'BANK_TRANSFER',
      p_allocations: [
        { purchase_invoice_id: pinvRes.data.purchase_invoice_id, amount: 1500 },
      ],
      p_idempotency_key: spayKey,
    });
    expect(spayRes.error).toBeNull();
    expect(Number(spayRes.data.supplier_outstanding_balance)).toBe(1860);

    const spayReplay = await sb.rpc('record_supplier_payment', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_amount: 1500,
      p_payment_method: 'BANK_TRANSFER',
      p_idempotency_key: spayKey,
    });
    expect(spayReplay.data.idempotent_replay).toBe(true);
    expect(Number(spayReplay.data.supplier_outstanding_balance)).toBe(1860);

    // 5) Purchase Return of 2 CTN (48 PCS @ 480 = ৳960) => stock = 120 PCS, payable = ৳900
    const pretRes = await sb.rpc('create_purchase_return', {
      p_org_id: orgId,
      p_supplier_id: supplier!.id,
      p_warehouse_id: wh1!.id,
      p_purchase_invoice_id: pinvRes.data.purchase_invoice_id,
      p_reason: 'Leaking seals',
      p_idempotency_key: `pret-${suffix}`,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 2, unit_cost: 480 }],
    });
    expect(pretRes.error).toBeNull();
    expect(Number(pretRes.data.total_amount)).toBe(960);
    expect(Number(pretRes.data.supplier_outstanding_balance)).toBe(900);

    const { data: finalBal } = await sb
      .from('stock_balances')
      .select('quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('product_id', product!.id)
      .single();
    expect(Number(finalBal!.quantity_on_hand)).toBe(120);
  });
});
