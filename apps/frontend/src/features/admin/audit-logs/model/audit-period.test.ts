import { expect, it } from 'vitest';
import { periodDays } from './audit-period';

it('counts today as one of the days', () => {
  const now = new Date(2027, 0, 3, 23, 30);
  expect(periodDays('TODAY', now)).toEqual({ from: '2027-01-03', to: '2027-01-03' });
  expect(periodDays('WEEK', now)).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  expect(periodDays('ANY', now)).toEqual({ from: '', to: '' });
});
