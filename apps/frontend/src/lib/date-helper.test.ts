import { describe, expect, it } from 'vitest';
import { describeDaysAgo, formatDateTime, formatDayMonthYear } from './date-helper';

// No "Z", so these are local times and the results do not depend on the machine's time zone.

describe('formatDayMonthYear', () => {
  it('formats a date-only value as that calendar day', () => {
    expect(formatDayMonthYear('2026-12-25')).toBe('25 Dec 2026');
  });
});

describe('formatDateTime', () => {
  it('uses the 12-hour clock', () => {
    expect(formatDateTime('2026-12-25T15:05:00')).toBe('25 Dec 2026, 3:05 PM');
    expect(formatDateTime('2026-12-25T00:05:00')).toBe('25 Dec 2026, 12:05 AM');
  });
});

describe('describeDaysAgo', () => {
  it('counts calendar days, not 24-hour periods', () => {
    const now = new Date('2026-12-25T01:00:00');
    expect(describeDaysAgo('2026-12-25T00:30:00', now)).toBe('today');
    expect(describeDaysAgo('2026-12-24T23:00:00', now)).toBe('yesterday');
    expect(describeDaysAgo('2026-12-18T23:00:00', now)).toBe('7 days ago');
  });
});
