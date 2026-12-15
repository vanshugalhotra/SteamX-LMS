import { ContentStatus } from '../generated/prisma/client.js';
import {
  activeDeliverySql,
  activeEnrollmentSql,
  activeSchoolSql,
  activeUserSql,
  SERVABLE_CONTENT_STATUSES,
  servableContentSql,
} from './status-rules.js';

describe('status rules', () => {
  it('serves ACTIVE and ARCHIVED content only', () => {
    expect([...SERVABLE_CONTENT_STATUSES]).toEqual([ContentStatus.ACTIVE, ContentStatus.ARCHIVED]);
    expect(SERVABLE_CONTENT_STATUSES).not.toContain(ContentStatus.DRAFT);
  });

  it('builds the servable content SQL with one cast bind per status', () => {
    const sql = servableContentSql('visible_course');
    expect(sql.sql).toBe('visible_course.status IN (?::content_status, ?::content_status)');
    expect(sql.values).toEqual(['ACTIVE', 'ARCHIVED']);
  });

  it.each([
    ['activeEnrollmentSql', activeEnrollmentSql, 'e', 'e.status = ?::enrollment_status'],
    ['activeDeliverySql', activeDeliverySql, 'delivery', 'delivery.status = ?::delivery_status'],
    ['activeSchoolSql', activeSchoolSql, 'school', 'school.status = ?::school_status'],
    ['activeUserSql', activeUserSql, 'student', 'student.status = ?::user_status'],
  ])('builds %s as a cast ACTIVE bind', (_name, build, alias, expected) => {
    const sql = build(alias);
    expect(sql.sql).toBe(expected);
    expect(sql.values).toEqual(['ACTIVE']);
  });

  it.each(['s.x', 'S', '1s', 's; DROP TABLE schools', ''])('rejects alias %j', (alias) => {
    for (const build of [
      servableContentSql,
      activeEnrollmentSql,
      activeDeliverySql,
      activeSchoolSql,
      activeUserSql,
    ]) {
      expect(() => build(alias)).toThrow('Invalid SQL alias');
    }
  });
});
