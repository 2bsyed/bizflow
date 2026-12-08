import { describe, expect, it } from 'vitest';
import {
  buildCustomerLedger,
  calculateReceivablesAgeing,
  evaluateCreditLimit,
} from '@/lib/utils/receivables';

describe('Credit Limit, Receivables Ageing & Customer Ledger', () => {
  it('enforces credit limits accurately and reports excess amount', () => {
    const blocked = evaluateCreditLimit({
      enforceCreditLimit: true,
      creditLimit: 50000,
      currentOutstanding: 30000,
      newChargeAmount: 25000,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.exceededBy).toBe(5000);
    expect(blocked.projectedBalance).toBe(55000);

    const exact = evaluateCreditLimit({
      enforceCreditLimit: true,
      creditLimit: 50000,
      currentOutstanding: 0,
      newChargeAmount: 50000,
    });
    expect(exact.allowed).toBe(true);
    expect(exact.exceededBy).toBe(0);
    expect(exact.utilizationPercent).toBe(100);
  });

  it('buckets open receivables into Current, 1-30, 31-60, 61-90, and 90+ days', () => {
    const asOf = new Date('2026-12-10T00:00:00Z');
    const result = calculateReceivablesAgeing(
      [
        {
          id: 'i1',
          invoice_number: 'INV-1',
          customer_id: 'c1',
          customer_name: 'Store A',
          invoice_date: '2026-12-01',
          due_date: '2026-12-15',
          total_amount: 10000,
          paid_amount: 0,
          status: 'POSTED',
        },
        {
          id: 'i2',
          invoice_number: 'INV-2',
          customer_id: 'c1',
          customer_name: 'Store A',
          invoice_date: '2026-11-01',
          due_date: '2026-11-20',
          total_amount: 50000,
          paid_amount: 20000,
          status: 'PARTIALLY_PAID',
        },
        {
          id: 'i3',
          invoice_number: 'INV-3',
          customer_id: 'c1',
          customer_name: 'Store A',
          invoice_date: '2026-09-25',
          due_date: '2026-10-15',
          total_amount: 15000,
          paid_amount: 0,
          status: 'POSTED',
        },
        {
          id: 'i4',
          invoice_number: 'INV-4',
          customer_id: 'c1',
          customer_name: 'Store A',
          invoice_date: '2026-07-01',
          due_date: '2026-08-01',
          total_amount: 5000,
          paid_amount: 0,
          status: 'POSTED',
        },
      ],
      asOf,
    );

    expect(result.summary.current).toBe(10000);
    expect(result.summary.days1to30).toBe(30000);
    expect(result.summary.days31to60).toBe(15000);
    expect(result.summary.days90Plus).toBe(5000);
    expect(result.summary.totalOutstanding).toBe(60000);
  });

  it('builds chronological customer ledger reflecting ৳50,000 purchase minus ৳20,000 payment = ৳30,000', () => {
    const ledger = buildCustomerLedger({
      openingBalance: 0,
      customerCreatedAt: '2026-12-01T00:00:00Z',
      invoices: [
        {
          id: 'inv-1',
          invoice_number: 'INV-00001',
          invoice_date: '2026-12-05',
          created_at: '2026-12-05T10:00:00Z',
          total_amount: 50000,
          status: 'PARTIALLY_PAID',
        },
      ],
      payments: [
        {
          id: 'pay-1',
          payment_number: 'PAY-00001',
          payment_date: '2026-12-06',
          created_at: '2026-12-06T12:00:00Z',
          amount: 20000,
          payment_method: 'CASH',
          status: 'POSTED',
        },
      ],
      creditNotes: [],
    });

    expect(ledger).toHaveLength(2);
    expect(ledger[0]!.debit).toBe(50000);
    expect(ledger[0]!.runningBalance).toBe(50000);
    expect(ledger[1]!.credit).toBe(20000);
    expect(ledger[1]!.runningBalance).toBe(30000);
  });
});
