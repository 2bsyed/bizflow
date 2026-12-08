/**
 * Format a numeric or string monetary amount in Bangladeshi Taka (BDT) using en-BD grouping.
 */
export function formatBDT(amount: number | string | null | undefined): string {
  const num = typeof amount === 'string' ? Number(amount) : (amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));

  return safe < 0 ? `-৳ ${formatted}` : `৳ ${formatted}`;
}

/**
 * Format an ISO date or Date instance as DD MMM YYYY (e.g. 08 Dec 2026).
 */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
