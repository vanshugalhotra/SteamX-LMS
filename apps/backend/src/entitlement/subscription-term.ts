/**
 * The subscription date window, defined once per syntax (TS, Prisma where, raw SQL); the DB pair is has_course_access().
 * A term covers a date when start_date <= date <= end_date (both inclusive). Code outside src/entitlement must not
 * compare start_date/end_date against a date itself; the guard in entitlement-guard.spec.ts enforces this.
 */
import { Prisma } from '../generated/prisma/client.js';

export enum SubscriptionStatus {
  UPCOMING = 'UPCOMING',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
}

const SQL_ALIAS = /^[a-z_][a-z0-9_]*$/;
const BUSINESS_TODAY = Prisma.sql`business_today()`;

/** Derives status from inclusive YYYY-MM-DD dates; ISO dates compare correctly as strings. */
export function deriveSubscriptionStatus(
  startDate: string,
  endDate: string,
  today: string,
): SubscriptionStatus {
  if (startDate > today) {
    return SubscriptionStatus.UPCOMING;
  }
  if (endDate < today) {
    return SubscriptionStatus.EXPIRED;
  }
  return SubscriptionStatus.ACTIVE;
}

/** True when the term covers at least one day of the period. Dates are YYYY-MM-DD and both ends may be open. */
export function termOverlapsPeriod(
  term: { startDate: string; endDate: string },
  period: { from?: string; to?: string },
): boolean {
  return (
    (period.to === undefined || term.startDate <= period.to) &&
    (period.from === undefined || term.endDate >= period.from)
  );
}

/**
 * Prisma filter for terms in the given status on `today`.
 * @param today Business date (YYYY-MM-DD) from businessToday(); converted here so no caller passes a time of day.
 */
export function subscriptionStatusWhere(
  status: SubscriptionStatus,
  today: string,
): Prisma.SubscriptionWhereInput {
  // Date columns compare against midnight UTC of the business date.
  const date = new Date(`${today}T00:00:00.000Z`);
  switch (status) {
    case SubscriptionStatus.UPCOMING:
      return { startDate: { gt: date } };
    case SubscriptionStatus.ACTIVE:
      return { startDate: { lte: date }, endDate: { gte: date } };
    case SubscriptionStatus.EXPIRED:
      return { endDate: { lt: date } };
  }
}

/**
 * A business date (YYYY-MM-DD) read once from businessToday(), as a SQL date for the `at` argument,
 * so every query in one response uses the same day.
 */
export function businessDateSql(today: string): Prisma.Sql {
  return Prisma.sql`${today}::date`;
}

/**
 * Row-level SQL predicate: the subscriptions row at `alias` is in `status` on `at`.
 * Use it when a query needs the term row itself (its id, end_date or max_deliveries).
 * @param alias Table alias of a subscriptions row; a fixed identifier, never user input.
 * @param at Date expression; defaults to business_today().
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function subscriptionStatusSql(
  alias: string,
  status: SubscriptionStatus,
  at: Prisma.Sql = BUSINESS_TODAY,
): Prisma.Sql {
  const ref = sqlAlias(alias);
  switch (status) {
    case SubscriptionStatus.UPCOMING:
      return Prisma.sql`${ref}.start_date > ${at}`;
    case SubscriptionStatus.ACTIVE:
      return Prisma.sql`(${ref}.start_date <= ${at} AND ${at} <= ${ref}.end_date)`;
    case SubscriptionStatus.EXPIRED:
      return Prisma.sql`${ref}.end_date < ${at}`;
  }
}

/**
 * Pair-level SQL expression: has the school-course pair at `alias` (columns school_id, course_id) course access on `at`.
 * The only TS caller of has_course_access(); prefer it whenever the question is about the pair, not a term row.
 * @param alias Table alias with school_id and course_id columns; a fixed identifier, never user input.
 * @param at Date expression; defaults to business_today().
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function courseAccessSql(alias: string, at: Prisma.Sql = BUSINESS_TODAY): Prisma.Sql {
  const ref = sqlAlias(alias);
  return Prisma.sql`has_course_access(${ref}.school_id, ${ref}.course_id, ${at})`;
}

/**
 * Row-level SQL predicate: the subscriptions row at `alias` has a next term starting the day after it ends,
 * so course access continues without a gap. Renew creates exactly that row by default.
 * @param alias Table alias of a subscriptions row; a fixed identifier, never user input.
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function renewedWithoutGapSql(alias: string): Prisma.Sql {
  const ref = sqlAlias(alias);
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM subscriptions next_term
    WHERE next_term.school_id = ${ref}.school_id
      AND next_term.course_id = ${ref}.course_id
      AND next_term.start_date = ${ref}.end_date + 1
  )`;
}

/**
 * A table alias as raw SQL, for fragments built inside src/entitlement.
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function sqlAlias(alias: string): Prisma.Sql {
  if (!SQL_ALIAS.test(alias)) {
    throw new Error(`Invalid SQL alias: ${alias}`);
  }
  return Prisma.raw(alias);
}
