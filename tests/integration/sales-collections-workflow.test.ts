import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const userEmail = process.env.BIZFLOW_SALES_TEST_EMAIL;
const userPassword = process.env.BIZFLOW_SALES_TEST_PASSWORD;

const hasLiveEnv = Boolean(url && anonKey && userEmail && userPassword);

describe.skipIf(!hasLiveEnv)('Live Transactional Sales, Delivery, Pricing & Collections Workflow', () => {
  it('verifies ৳50,000 purchase -> partial & split delivery -> ৳20,000 payment = ৳30,000 liability without duplicate revenue, plus pricing, credit limit, returns & audit logs', async () => {
    const sb = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const signIn = await sb.auth.signInWithPassword({
      email: userEmail!,
      password: userPassword!,
    });
    expect(signIn.error).toBeNull();

    const suffix = Date.now();
    const orgRes = await sb.rpc('create_organization_with_owner', {
      p_name: `Sales Test Org ${suffix}`,
      p_slug: `sales-test-org-${suffix}`,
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
    expect(wh1).toBeTruthy();

    const { data: units } = await sb.from('units').select('id, short_code').eq('organization_id', orgId);
    const pcsUnit = units!.find((u) => u.short_code === 'PCS')!;
    const ctnUnit = units!.find((u) => u.short_code === 'CTN')!;

    // Create product: 1 Carton = 20 PCS; standard selling price 60/PCS (1,200/CTN)
    const { data: product, error: prodErr } = await sb
      .from('products')
      .insert({
        organization_id: orgId,
        sku: `OIL-${suffix}`,
        name: 'Soyabean Oil 1L',
        base_unit_id: pcsUnit.id,
        default_purchase_unit_id: ctnUnit.id,
        default_selling_unit_id: ctnUnit.id,
        purchase_price: 40,
        selling_price: 60,
        track_batches: true,
        track_expiry: true,
      })
      .select('id')
      .single();
    expect(prodErr).toBeNull();

    await sb.from('product_units').insert({
      organization_id: orgId,
      product_id: product!.id,
      unit_id: ctnUnit.id,
      conversion_factor: 20,
      is_purchase_unit: true,
      is_selling_unit: true,
    });

    // Receive 100 CTN (= 2,000 PCS) @ ৳800/CTN (৳40/PCS) into WH-01
    const rcvRes = await sb.rpc('receive_inventory_stock', {
      p_org_id: orgId,
      p_warehouse_id: wh1!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
      p_quantity: 100,
      p_unit_cost_per_selected_unit: 800,
      p_batch_number: `OIL-B1-${suffix}`,
      p_expiry_date: '2028-12-31',
      p_idempotency_key: `sales-rcv-${suffix}`,
    });
    expect(rcvRes.error).toBeNull();

    // Custom price list: Wholesale Tier = ৳1,000 / CTN (৳50/PCS vs standard ৳1,200/CTN)
    const { data: priceList, error: plErr } = await sb
      .from('price_lists')
      .insert({
        organization_id: orgId,
        name: `Wholesale Tier ${suffix}`,
        is_active: true,
      })
      .select('id')
      .single();
    expect(plErr).toBeNull();

    await sb.from('price_list_items').insert({
      organization_id: orgId,
      price_list_id: priceList!.id,
      product_id: product!.id,
      unit_id: ctnUnit.id,
      unit_price: 1000,
    });

    // Create customer with credit limit = ৳50,000 and Wholesale Tier price list
    const { data: customer, error: custErr } = await sb
      .from('customers')
      .insert({
        organization_id: orgId,
        code: `CUST-${suffix}`,
        name: 'Dhaka Super Mart',
        price_list_id: priceList!.id,
        credit_limit: 50000,
        payment_terms_days: 15,
        opening_balance: 0,
        outstanding_balance: 0,
      })
      .select('id')
      .single();
    expect(custErr).toBeNull();

    // Verify customer-specific unit price resolves to ৳1,000 per CTN
    const priceCheck = await sb.rpc('resolve_customer_unit_price', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_product_id: product!.id,
      p_unit_id: ctnUnit.id,
    });
    expect(priceCheck.error).toBeNull();
    expect(Number(priceCheck.data)).toBe(1000);

    // 1) Create Sales Order for 50 CTN @ customer price ৳1,000/CTN = ৳50,000
    const orderRes = await sb.rpc('create_sales_order', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_warehouse_id: wh1!.id,
      p_status: 'CONFIRMED',
      p_idempotency_key: `so-${suffix}`,
      p_lines: [
        {
          product_id: product!.id,
          unit_id: ctnUnit.id,
          quantity: 50,
        },
      ],
    });
    expect(orderRes.error).toBeNull();
    expect(Number(orderRes.data.total_amount)).toBe(50000);
    const orderId = orderRes.data.order_id as string;

    // 2) Generate Sales Invoice from SO => ৳50,000 posted AR, outstanding_balance = 50,000
    const invRes = await sb.rpc('create_sales_invoice', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_warehouse_id: wh1!.id,
      p_sales_order_id: orderId,
      p_idempotency_key: `inv-${suffix}`,
    });
    expect(invRes.error).toBeNull();
    expect(Number(invRes.data.total_amount)).toBe(50000);
    expect(Number(invRes.data.customer_outstanding_balance)).toBe(50000);
    const invoiceId = invRes.data.invoice_id as string;

    // 3) Verify Credit Limit Enforcement: new ৳5,000 order without override is REJECTED
    const blockedOrder = await sb.rpc('create_sales_order', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_warehouse_id: wh1!.id,
      p_status: 'CONFIRMED',
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 5 }],
    });
    expect(blockedOrder.error).toBeTruthy();
    expect(blockedOrder.error!.message).toContain('Credit limit exceeded');

    // 4) Partial Delivery #1: dispatch 30 CTN (= 600 PCS) of 50 CTN
    const del1 = await sb.rpc('dispatch_sales_delivery', {
      p_org_id: orgId,
      p_sales_order_id: orderId,
      p_sales_invoice_id: invoiceId,
      p_driver_name: 'Karim Driver',
      p_idempotency_key: `del1-${suffix}`,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 30 }],
    });
    expect(del1.error).toBeNull();
    expect(del1.data.order_status).toBe('PARTIALLY_DELIVERED');
    expect(Number(del1.data.cogs_added)).toBe(24000); // 600 PCS * ৳40 = 24,000

    // Verify stock balance reduced by 600 PCS (2,000 -> 1,400 PCS)
    const { data: sbMid } = await sb
      .from('stock_balances')
      .select('quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('warehouse_id', wh1!.id)
      .eq('product_id', product!.id);
    const midOnHand = (sbMid ?? []).reduce((s, r) => s + Number(r.quantity_on_hand), 0);
    expect(midOnHand).toBe(1400);

    // 5) Partial/Final Delivery #2: dispatch remaining 20 CTN (= 400 PCS)
    const del2 = await sb.rpc('dispatch_sales_delivery', {
      p_org_id: orgId,
      p_sales_order_id: orderId,
      p_sales_invoice_id: invoiceId,
      p_idempotency_key: `del2-${suffix}`,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 20 }],
    });
    expect(del2.error).toBeNull();
    expect(del2.data.order_status).toBe('DELIVERED');

    // Verify over-delivery is rejected
    const overDel = await sb.rpc('dispatch_sales_delivery', {
      p_org_id: orgId,
      p_sales_order_id: orderId,
      p_sales_invoice_id: invoiceId,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 1 }],
    });
    expect(overDel.error).toBeTruthy();

    // 6) Record Payment of ৳20,000 allocated to the ৳50,000 invoice
    const payKey = `pay-20k-${suffix}`;
    const pay1 = await sb.rpc('record_customer_payment', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_amount: 20000,
      p_payment_method: 'CASH',
      p_reference_number: `CASH-${suffix}`,
      p_idempotency_key: payKey,
      p_allocations: [{ sales_invoice_id: invoiceId, amount: 20000 }],
    });
    expect(pay1.error).toBeNull();
    expect(Number(pay1.data.amount)).toBe(20000);
    expect(Number(pay1.data.allocated_amount)).toBe(20000);
    expect(Number(pay1.data.unallocated_amount)).toBe(0);
    expect(Number(pay1.data.customer_outstanding_balance)).toBe(30000);

    // Idempotent replay of same payment key does NOT double-credit customer or invoice
    const payReplay = await sb.rpc('record_customer_payment', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_amount: 20000,
      p_payment_method: 'CASH',
      p_idempotency_key: payKey,
      p_allocations: [{ sales_invoice_id: invoiceId, amount: 20000 }],
    });
    expect(payReplay.error).toBeNull();
    expect(payReplay.data.idempotent_replay).toBe(true);
    expect(Number(payReplay.data.customer_outstanding_balance)).toBe(30000);

    // Verify invoice state and total sales revenue (NO duplicate revenue!)
    const { data: invList } = await sb
      .from('sales_invoices')
      .select('id, total_amount, paid_amount, cogs_total, status')
      .eq('organization_id', orgId);
    expect(invList).toHaveLength(1);
    const invRow = invList![0]!;
    expect(Number(invRow.total_amount)).toBe(50000);
    expect(Number(invRow.paid_amount)).toBe(20000);
    expect(Number(invRow.cogs_total)).toBe(40000); // 1,000 PCS * ৳40
    expect(invRow.status).toBe('PARTIALLY_PAID');

    // Verify remaining customer liability = ৳30,000
    const { data: custAfterPay } = await sb
      .from('customers')
      .select('outstanding_balance')
      .eq('id', customer!.id)
      .single();
    expect(Number(custAfterPay!.outstanding_balance)).toBe(30000);

    // Verify cash movement was created for cash payment
    const { data: cashMovs } = await sb
      .from('cash_movements')
      .select('movement_type, amount')
      .eq('organization_id', orgId)
      .eq('reference_type', 'PAYMENT');
    expect(cashMovs).toHaveLength(1);
    expect(Number(cashMovs![0]!.amount)).toBe(20000);

    // 7) Unallocated payment + later allocation
    const unallocPay = await sb.rpc('record_customer_payment', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_amount: 5000,
      p_payment_method: 'MFS',
      p_idempotency_key: `pay-unalloc-${suffix}`,
      p_allocations: [],
    });
    expect(unallocPay.error).toBeNull();
    expect(Number(unallocPay.data.unallocated_amount)).toBe(5000);
    expect(Number(unallocPay.data.customer_outstanding_balance)).toBe(25000);

    const lateAlloc = await sb.rpc('allocate_unallocated_payment', {
      p_org_id: orgId,
      p_payment_id: unallocPay.data.payment_id,
      p_allocations: [{ sales_invoice_id: invoiceId, amount: 5000 }],
    });
    expect(lateAlloc.error).toBeNull();
    expect(Number(lateAlloc.data.unallocated_amount)).toBe(0);

    // Verify customer balance stayed 25,000 (not subtracted twice!)
    const { data: custAfterAlloc } = await sb
      .from('customers')
      .select('outstanding_balance')
      .eq('id', customer!.id)
      .single();
    expect(Number(custAfterAlloc!.outstanding_balance)).toBe(25000);

    // 8) Sales Return (2 CTN = 40 PCS @ ৳1,000 = ৳2,000) + Credit Note + Apply to Invoice
    const retRes = await sb.rpc('create_sales_return_with_credit_note', {
      p_org_id: orgId,
      p_customer_id: customer!.id,
      p_warehouse_id: wh1!.id,
      p_sales_invoice_id: invoiceId,
      p_reason: 'Customer excess return',
      p_idempotency_key: `sret-${suffix}`,
      p_lines: [{ product_id: product!.id, unit_id: ctnUnit.id, quantity: 2, condition: 'SALEABLE' }],
    });
    expect(retRes.error).toBeNull();
    expect(Number(retRes.data.total_amount)).toBe(2000);
    expect(Number(retRes.data.customer_outstanding_balance)).toBe(23000);

    const cnApply = await sb.rpc('apply_credit_note_to_invoice', {
      p_org_id: orgId,
      p_credit_note_id: retRes.data.credit_note_id,
      p_sales_invoice_id: invoiceId,
    });
    expect(cnApply.error).toBeNull();
    expect(Number(cnApply.data.applied_amount)).toBe(2000);
    expect(Number(cnApply.data.invoice_paid_amount)).toBe(27000); // 20k + 5k + 2k

    // Final stock: 2,000 received - 1,000 dispatched + 40 returned = 1,040 PCS
    const { data: sbFinal } = await sb
      .from('stock_balances')
      .select('quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('warehouse_id', wh1!.id)
      .eq('product_id', product!.id);
    const finalOnHand = (sbFinal ?? []).reduce((s, r) => s + Number(r.quantity_on_hand), 0);
    expect(finalOnHand).toBe(1040);

    // 9) Verify audit logs recorded for order, invoice, deliveries, payments, return, credit note
    const { data: audits } = await sb
      .from('audit_logs')
      .select('action')
      .eq('organization_id', orgId);
    const actions = new Set((audits ?? []).map((a) => a.action));
    expect(actions.has('sales_order.created')).toBe(true);
    expect(actions.has('sales_invoice.posted')).toBe(true);
    expect(actions.has('delivery.dispatched')).toBe(true);
    expect(actions.has('payment.recorded')).toBe(true);
    expect(actions.has('payment.allocated')).toBe(true);
    expect(actions.has('sales_return.created')).toBe(true);
    expect(actions.has('credit_note.applied')).toBe(true);
  }, 45000);
});
