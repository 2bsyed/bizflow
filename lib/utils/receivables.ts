export interface CreditCheckInput {
  enforceCreditLimit: boolean;
  creditLimit: number;
  currentOutstanding: number;
  newChargeAmount: number;
}

export interface CreditCheckResult {
  allowed: boolean;
  exceededBy: number;
  projectedBalance: number;
  utilizationPercent: number;
}

export function evaluateCreditLimit(input: CreditCheckInput): CreditCheckResult {
  const projectedBalance = roundCurrency(input.currentOutstanding + input.newChargeAmount);
  const creditLimit = roundCurrency(input.creditLimit);
  const utilizationPercent =
    creditLimit > 0 ? Math.min(999, Math.round((projectedBalance / creditLimit) * 100)) : 0;

  if (!input.enforceCreditLimit || creditLimit <= 0) {
    return {
      allowed: true,
      exceededBy: 0,
      projectedBalance,
      utilizationPercent,
    };
  }

  const exceededBy = roundCurrency(Math.max(0, projectedBalance - creditLimit));
  return {
    allowed: exceededBy <= 0,
    exceededBy,
    projectedBalance,
    utilizationPercent,
  };
}

export interface AgeingInvoiceInput {
  id: string;
  invoice_number: string;
  customer_id: string;
  customer_name?: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: number;
  paid_amount: number;
  status: string;
}

export interface AgeingBuckets {
  current: number;
  days1to30: number;
  days31to60: number;
  days61to90: number;
  days90Plus: number;
  totalOutstanding: number;
}

export interface CustomerAgeingRow extends AgeingBuckets {
  customerId: string;
  customerName: string;
  openInvoiceCount: number;
}

export function calculateReceivablesAgeing(
  invoices: AgeingInvoiceInput[],
  asOfDate: Date = new Date(),
): {
  summary: AgeingBuckets;
  byCustomer: CustomerAgeingRow[];
} {
  const asOfDayMs = Date.UTC(
    asOfDate.getUTCFullYear(),
    asOfDate.getUTCMonth(),
    asOfDate.getUTCDate(),
  );

  const summary: AgeingBuckets = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90Plus: 0,
    totalOutstanding: 0,
  };

  const customerMap = new Map<string, CustomerAgeingRow>();

  for (const inv of invoices) {
    if (inv.status === 'VOID' || inv.status === 'DRAFT') continue;
    const due = roundCurrency(Number(inv.total_amount) - Number(inv.paid_amount));
    if (due <= 0) continue;

    const refDateStr = inv.due_date || inv.invoice_date;
    const [y, m, d] = refDateStr.split('-').map((n) => Number(n));
    const dueDayMs = Date.UTC(y || 1970, (m || 1) - 1, d || 1);
    const daysOverdue = Math.floor((asOfDayMs - dueDayMs) / (1000 * 60 * 60 * 24));

    let bucket: keyof Omit<AgeingBuckets, 'totalOutstanding'> = 'current';
    if (daysOverdue >= 1 && daysOverdue <= 30) bucket = 'days1to30';
    else if (daysOverdue >= 31 && daysOverdue <= 60) bucket = 'days31to60';
    else if (daysOverdue >= 61 && daysOverdue <= 90) bucket = 'days61to90';
    else if (daysOverdue > 90) bucket = 'days90Plus';

    summary[bucket] = roundCurrency(summary[bucket] + due);
    summary.totalOutstanding = roundCurrency(summary.totalOutstanding + due);

    const existing = customerMap.get(inv.customer_id) ?? {
      customerId: inv.customer_id,
      customerName: inv.customer_name ?? 'Customer',
      current: 0,
      days1to30: 0,
      days31to60: 0,
      days61to90: 0,
      days90Plus: 0,
      totalOutstanding: 0,
      openInvoiceCount: 0,
    };

    existing[bucket] = roundCurrency(existing[bucket] + due);
    existing.totalOutstanding = roundCurrency(existing.totalOutstanding + due);
    existing.openInvoiceCount += 1;
    customerMap.set(inv.customer_id, existing);
  }

  return {
    summary,
    byCustomer: Array.from(customerMap.values()).sort(
      (a, b) => b.totalOutstanding - a.totalOutstanding,
    ),
  };
}

export interface CustomerLedgerEntry {
  id: string;
  date: string;
  createdAt: string;
  entryType: 'OPENING' | 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE';
  reference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function buildCustomerLedger(params: {
  openingBalance: number;
  customerCreatedAt: string;
  invoices: Array<{
    id: string;
    invoice_number: string;
    invoice_date: string;
    created_at: string;
    total_amount: number;
    status: string;
  }>;
  payments: Array<{
    id: string;
    payment_number: string;
    payment_date: string;
    created_at: string;
    amount: number;
    payment_method: string;
    status: string;
  }>;
  creditNotes: Array<{
    id: string;
    credit_note_number: string;
    issue_date: string;
    created_at: string;
    amount: number;
    reason: string | null;
    status: string;
  }>;
}): CustomerLedgerEntry[] {
  type RawEntry = Omit<CustomerLedgerEntry, 'runningBalance'>;
  const raw: RawEntry[] = [];

  if (Number(params.openingBalance) !== 0) {
    const ob = roundCurrency(Number(params.openingBalance));
    raw.push({
      id: 'opening-balance',
      date: params.customerCreatedAt.slice(0, 10),
      createdAt: '0000-01-01T00:00:00Z',
      entryType: 'OPENING',
      reference: 'OPEN-BAL',
      description: 'Opening Receivable Balance',
      debit: ob > 0 ? ob : 0,
      credit: ob < 0 ? Math.abs(ob) : 0,
    });
  }

  for (const inv of params.invoices) {
    if (inv.status === 'VOID' || inv.status === 'DRAFT') continue;
    raw.push({
      id: inv.id,
      date: inv.invoice_date,
      createdAt: inv.created_at,
      entryType: 'INVOICE',
      reference: inv.invoice_number,
      description: `Sales Invoice ${inv.invoice_number}`,
      debit: roundCurrency(Number(inv.total_amount)),
      credit: 0,
    });
  }

  for (const pay of params.payments) {
    if (pay.status === 'REVERSED') continue;
    raw.push({
      id: pay.id,
      date: pay.payment_date,
      createdAt: pay.created_at,
      entryType: 'PAYMENT',
      reference: pay.payment_number,
      description: `Payment (${pay.payment_method})`,
      debit: 0,
      credit: roundCurrency(Number(pay.amount)),
    });
  }

  for (const cn of params.creditNotes) {
    if (cn.status === 'VOID') continue;
    raw.push({
      id: cn.id,
      date: cn.issue_date,
      createdAt: cn.created_at,
      entryType: 'CREDIT_NOTE',
      reference: cn.credit_note_number,
      description: cn.reason ? `Credit Note (${cn.reason})` : `Credit Note ${cn.credit_note_number}`,
      debit: 0,
      credit: roundCurrency(Number(cn.amount)),
    });
  }

  raw.sort((a, b) => {
    if (a.entryType === 'OPENING') return -1;
    if (b.entryType === 'OPENING') return 1;
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let balance = 0;
  return raw.map((entry) => {
    balance = roundCurrency(balance + entry.debit - entry.credit);
    return {
      ...entry,
      runningBalance: balance,
    };
  });
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
