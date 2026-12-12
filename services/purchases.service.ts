import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import {
  confirmGoodsReceiptSchema,
  createPurchaseInvoiceSchema,
  createPurchaseOrderSchema,
  createPurchaseReturnSchema,
} from '@/lib/validations/purchases';

export async function createPurchaseOrderRecord(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createPurchaseOrderSchema>,
) {
  const { data, error } = await supabase.rpc('create_purchase_order', {
    p_org_id: organizationId,
    p_supplier_id: input.supplierId,
    p_warehouse_id: input.warehouseId,
    p_order_date: input.orderDate || null,
    p_expected_date: input.expectedDate || null,
    p_notes: input.notes || null,
    p_status: input.status,
    p_lines: input.lines.map((line) => ({
      product_id: line.productId,
      unit_id: line.unitId ?? null,
      quantity: line.quantity,
      unit_cost: line.unitCost ?? null,
    })),
    p_idempotency_key: input.idempotencyKey || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create purchase order');
  }
  return data;
}

export async function confirmGoodsReceiptRecord(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof confirmGoodsReceiptSchema>,
) {
  const { data, error } = await supabase.rpc('confirm_goods_receipt', {
    p_org_id: organizationId,
    p_supplier_id: input.supplierId,
    p_warehouse_id: input.warehouseId,
    p_purchase_order_id: input.purchaseOrderId || null,
    p_receipt_date: input.receiptDate || null,
    p_notes: input.notes || null,
    p_lines: input.lines.map((line) => ({
      purchase_order_line_id: line.purchaseOrderLineId || null,
      product_id: line.productId,
      unit_id: line.unitId ?? null,
      batch_number: line.batchNumber || null,
      expiry_date: line.expiryDate || null,
      received_quantity: line.receivedQuantity,
      damaged_quantity: line.damagedQuantity,
      unit_cost: line.unitCost ?? null,
    })),
    p_idempotency_key: input.idempotencyKey || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to confirm goods receipt');
  }
  return data;
}

export async function createPurchaseInvoiceRecord(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createPurchaseInvoiceSchema>,
) {
  const { data, error } = await supabase.rpc('create_purchase_invoice', {
    p_org_id: organizationId,
    p_supplier_id: input.supplierId,
    p_purchase_order_id: input.purchaseOrderId || null,
    p_goods_receipt_id: input.goodsReceiptId || null,
    p_supplier_invoice_ref: input.supplierInvoiceRef || null,
    p_invoice_date: input.invoiceDate || null,
    p_due_date: input.dueDate || null,
    p_notes: input.notes || null,
    p_lines: (input.lines ?? []).map((line) => ({
      product_id: line.productId,
      unit_id: line.unitId ?? null,
      quantity: line.quantity,
      unit_cost: line.unitCost ?? null,
    })),
    p_idempotency_key: input.idempotencyKey || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create purchase invoice');
  }
  return data;
}

export async function createPurchaseReturnRecord(
  supabase: SupabaseClient,
  organizationId: string,
  input: z.infer<typeof createPurchaseReturnSchema>,
) {
  const { data, error } = await supabase.rpc('create_purchase_return', {
    p_org_id: organizationId,
    p_supplier_id: input.supplierId,
    p_warehouse_id: input.warehouseId,
    p_purchase_invoice_id: input.purchaseInvoiceId || null,
    p_return_date: input.returnDate || null,
    p_reason: input.reason || null,
    p_lines: input.lines.map((line) => ({
      product_id: line.productId,
      unit_id: line.unitId ?? null,
      batch_id: line.batchId || null,
      quantity: line.quantity,
      unit_cost: line.unitCost ?? null,
    })),
    p_idempotency_key: input.idempotencyKey || null,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to post purchase return');
  }
  return data;
}
