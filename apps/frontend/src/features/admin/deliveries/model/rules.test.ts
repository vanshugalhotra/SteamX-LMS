import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAcademicYearOptions, getDeliveryEnrollmentBlockReason } from './rules';

describe('getDeliveryEnrollmentBlockReason', () => {
  it('requires an active delivery and subscription before enrollment', () => {
    expect(
      getDeliveryEnrollmentBlockReason({ status: 'INACTIVE', subscriptionActive: false }),
    ).toContain('delivery is inactive');
    expect(
      getDeliveryEnrollmentBlockReason({ status: 'ACTIVE', subscriptionActive: false }),
    ).toContain('subscription');
    expect(
      getDeliveryEnrollmentBlockReason({ status: 'ACTIVE', subscriptionActive: true }),
    ).toBeNull();
  });
});

describe('getAcademicYearOptions', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['2026-12-26', ['2025-26', '2026-27', '2027-28']],
    ['2027-02-01', ['2026-27', '2027-28', '2028-29']],
    ['2099-06-01', ['2098-99', '2099-00', '2100-01']],
  ])('on %s offers the running year and the one after it', (today, expected) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(`${today}T12:00:00Z`);
    expect(getAcademicYearOptions()).toEqual(expected);
  });
});
