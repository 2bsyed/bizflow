import { describe, expect, it } from 'vitest';
import { formatBDT, formatDate } from '@/lib/utils/format';

describe('formatBDT', () => {
  it('formats positive and negative BDT currency amounts', () => {
    expect(formatBDT(142500)).toBe('৳ 1,42,500.00');
    expect(formatBDT('48250.5')).toBe('৳ 48,250.50');
    expect(formatBDT(-500)).toBe('-৳ 500.00');
    expect(formatBDT(null)).toBe('৳ 0.00');
  });
});

describe('formatDate', () => {
  it('formats ISO dates concisely', () => {
    expect(formatDate('2026-12-08T10:00:00Z')).toBe('08 Dec 2026');
    expect(formatDate(null)).toBe('—');
  });
});
