import { todayInIndia } from '@/lib/india-date';
import type { Delivery } from './types';

/**
 * Last, this and next calendar year's academic year, as "2026-27". Whenever a school starts its
 * year, that covers the one running now and the one after it.
 */
export function getAcademicYearOptions() {
  const thisYear = Number(todayInIndia().slice(0, 4));
  return [thisYear - 1, thisYear, thisYear + 1].map(
    (year) => `${String(year)}-${String(year + 1).slice(-2)}`,
  );
}

export function getDeliveryEnrollmentBlockReason(
  delivery: Pick<Delivery, 'status' | 'subscriptionActive'>,
) {
  if (delivery.status !== 'ACTIVE') {
    return 'This delivery is inactive, so students can’t be enrolled.';
  }
  if (!delivery.subscriptionActive) {
    return 'The school’s subscription for this course has ended, so students can’t be enrolled.';
  }
  return null;
}

export function getPageAfterRemoval(page: number, total: number, limit: number) {
  const pageCount = Math.max(1, Math.ceil((total - 1) / limit));
  return Math.min(page, pageCount);
}
