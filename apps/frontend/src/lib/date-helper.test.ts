import { describe, expect, it } from 'vitest';
import {
  describeDaysAgo,
  formatDate,
  formatDateTime,
  formatDayMonthTime,
  formatDayMonthYear,
} from './date-helper';

describe('formatDate', () => {
  it('formats dates with the provided locale and options', () => {
    expect(
      formatDate('2026-11-02T00:00:00.000Z', 'en-GB', {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }),
    ).toBe('2 Nov 2026');
  });
});

// No "Z", so these are local times and the results do not depend on the machine's time zone.
const LOCAL_TIME = '2026-12-25T15:05:00';

describe('formatDateTime', () => {
  it('formats a medium date and short time in the default locale', () => {
    expect(formatDateTime(LOCAL_TIME)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(LOCAL_TIME),
      ),
    );
  });

  it('returns invalid input unchanged', () => {
    expect(formatDateTime('not a date')).toBe('not a date');
  });
});

describe('formatDayMonthYear', () => {
  it('formats a date-only value as that calendar day', () => {
    expect(formatDayMonthYear('2026-12-25')).toBe('25 Dec 2026');
  });

  it('returns invalid input unchanged', () => {
    expect(formatDayMonthYear('not a date')).toBe('not a date');
  });
});

describe('formatDayMonthTime', () => {
  it('formats in en-IN without the year', () => {
    expect(formatDayMonthTime(LOCAL_TIME)).toBe('25 Dec, 3:05 pm');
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
