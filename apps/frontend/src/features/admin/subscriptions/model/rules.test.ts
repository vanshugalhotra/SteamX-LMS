import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { oneYearTermEnd, todayInIndia } from '@/lib/india-date';
import { getDaysLeft, getRenewalStart, getTermStatus } from './rules';
import type { Subscription } from './types';

const term = (changes: Partial<Subscription>) =>
  ({ status: 'ACTIVE', endDate: '2027-01-05', nextTerm: null, ...changes }) as Subscription;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-12-26T12:00:00Z');
});
afterEach(() => vi.useRealTimers());

it('uses the India date, which is already tomorrow in the UTC evening', () => {
  vi.setSystemTime('2026-12-26T19:00:00Z');
  expect(todayInIndia()).toBe('2026-12-27');
});

it('ends a one-year term the day before the same date next year', () => {
  expect(oneYearTermEnd('2026-06-01')).toBe('2027-05-31');
  expect(oneYearTermEnd('2028-02-29')).toBe('2029-02-28');
});

describe('getDaysLeft', () => {
  it.each([
    ['2026-12-26', 0],
    ['2027-01-25', 30],
    ['2027-01-26', null],
  ])('for a term ending %s is %s', (endDate, expected) => {
    expect(getDaysLeft(term({ endDate }))).toBe(expected);
  });

  it('is null when the next term follows directly, but not when there is a gap', () => {
    const nextTerm = { startDate: '2027-01-06', endDate: '2028-01-05' };
    expect(getDaysLeft(term({ nextTerm }))).toBeNull();
    expect(getDaysLeft(term({ nextTerm: { ...nextTerm, startDate: '2027-01-07' } }))).toBe(10);
  });
});

it.each([
  ['2026-12-27', '2027-12-26', 'UPCOMING'],
  ['2026-12-26', '2026-12-26', 'ACTIVE'],
  ['2025-12-26', '2026-12-25', 'EXPIRED'],
])('a term from %s to %s is %s', (startDate, endDate, expected) => {
  expect(getTermStatus(startDate, endDate)).toBe(expected);
});

describe('getRenewalStart', () => {
  it('follows the current term, or the next one when there is one', () => {
    expect(getRenewalStart(term({}))).toBe('2027-01-06');
    const nextTerm = { startDate: '2027-01-06', endDate: '2028-01-05' };
    expect(getRenewalStart(term({ nextTerm }))).toBe('2028-01-06');
  });

  it('starts a late renewal today, so no paid day is lost', () => {
    expect(getRenewalStart(term({ status: 'EXPIRED', endDate: '2026-11-30' }))).toBe('2026-12-26');
  });
});
