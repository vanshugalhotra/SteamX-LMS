/**
 * Implements date-only subscription revocation and retention calculations; status derivation lives in entitlement/subscription-term.ts.
 * ISO date strings are compared lexically because they use YYYY-MM-DD ordering.
 */
import { deriveSubscriptionStatus, SubscriptionStatus } from '../entitlement/subscription-term.js';

export type RevokeDecision =
  { action: 'DELETE' } | { action: 'END'; endDate: string } | { action: 'REJECT' };

/** Chooses whether revoke deletes a term starting today or later, ends a current term, or rejects an expired one. */
export function decideSubscriptionRevoke(
  startDate: string,
  endDate: string,
  today: string,
): RevokeDecision {
  // "Has any day of the term been used?" is a revoke-policy question, not the validity window.
  if (startDate >= today) {
    return { action: 'DELETE' };
  }
  if (deriveSubscriptionStatus(startDate, endDate, today) === SubscriptionStatus.ACTIVE) {
    return { action: 'END', endDate: addDateDays(today, -1) };
  }
  return { action: 'REJECT' };
}

/** Returns the informational retention date, or null when the pair has no term. */
export function calculateRetainedUntil(latestEndDate: string | null): string | null {
  return latestEndDate === null ? null : addDateYears(latestEndDate, 2);
}

/** Formats a stored DATE column (read back as UTC midnight) as YYYY-MM-DD. */
export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Adds calendar days to a YYYY-MM-DD date without local-time conversion. */
export function addDateDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(Date.UTC(year!, month! - 1, day! + days));
  return toDateOnly(result);
}

function addDateYears(date: string, years: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const targetYear = year! + years;
  // Keep the result valid when the source date is a leap day and the target year is not.
  const targetDay = Math.min(day!, new Date(Date.UTC(targetYear, month!, 0)).getUTCDate());
  return `${targetYear.toString().padStart(4, '0')}-${month!.toString().padStart(2, '0')}-${targetDay.toString().padStart(2, '0')}`;
}
