import { Prisma } from '../generated/prisma/client.js';
import {
  courseAccessSql,
  deriveSubscriptionStatus,
  subscriptionStatusSql,
  subscriptionStatusWhere,
  SubscriptionStatus,
  businessDateSql,
} from './subscription-term.js';

describe('subscription term', () => {
  it.each([
    ['starts today', '2026-10-29', '2026-10-30', SubscriptionStatus.ACTIVE],
    ['ends today', '2026-10-28', '2026-10-29', SubscriptionStatus.ACTIVE],
    ['starts tomorrow', '2026-10-30', '2026-11-01', SubscriptionStatus.UPCOMING],
    ['ended yesterday', '2026-10-20', '2026-10-28', SubscriptionStatus.EXPIRED],
  ])('derives status when it %s', (_description, start, end, expected) => {
    expect(deriveSubscriptionStatus(start, end, '2026-10-29')).toBe(expected);
  });

  it('builds inclusive Prisma filters for each status', () => {
    // The business date string becomes midnight UTC, the value date columns compare against.
    const today = new Date('2026-10-29T00:00:00.000Z');
    expect(subscriptionStatusWhere(SubscriptionStatus.UPCOMING, '2026-10-29')).toEqual({
      startDate: { gt: today },
    });
    expect(subscriptionStatusWhere(SubscriptionStatus.ACTIVE, '2026-10-29')).toEqual({
      startDate: { lte: today },
      endDate: { gte: today },
    });
    expect(subscriptionStatusWhere(SubscriptionStatus.EXPIRED, '2026-10-29')).toEqual({
      endDate: { lt: today },
    });
  });

  it.each([
    [SubscriptionStatus.UPCOMING, 's.start_date > business_today()'],
    [
      SubscriptionStatus.ACTIVE,
      '(s.start_date <= business_today() AND business_today() <= s.end_date)',
    ],
    [SubscriptionStatus.EXPIRED, 's.end_date < business_today()'],
  ])('builds row SQL for %s against business_today()', (status, expected) => {
    const sql = subscriptionStatusSql('s', status);
    expect(sql.sql).toBe(expected);
    expect(sql.values).toEqual([]);
  });

  it('binds an overridden date as a parameter', () => {
    const sql = subscriptionStatusSql(
      'latest',
      SubscriptionStatus.ACTIVE,
      businessDateSql('2026-10-29'),
    );
    expect(sql.sql).toBe('(latest.start_date <= ?::date AND ?::date <= latest.end_date)');
    expect(sql.values).toEqual(['2026-10-29', '2026-10-29']);
  });

  it('builds the pair SQL through has_course_access', () => {
    expect(courseAccessSql('d').sql).toBe(
      'has_course_access(d.school_id, d.course_id, business_today())',
    );
    const overridden = courseAccessSql('p', Prisma.sql`${'2026-10-29'}::date`);
    expect(overridden.sql).toBe('has_course_access(p.school_id, p.course_id, ?::date)');
    expect(overridden.values).toEqual(['2026-10-29']);
  });

  it.each(['s.x', 'S', '1s', 's; DROP TABLE schools', ''])('rejects alias %j', (alias) => {
    expect(() => subscriptionStatusSql(alias, SubscriptionStatus.ACTIVE)).toThrow(
      'Invalid SQL alias',
    );
    expect(() => courseAccessSql(alias)).toThrow('Invalid SQL alias');
  });
});
