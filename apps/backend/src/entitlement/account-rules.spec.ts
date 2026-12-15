import { ContentStatus, SchoolStatus, UserStatus } from '../generated/prisma/client.js';
import { accountBlocker, assigneeBlocker, courseBlocker, schoolBlocker } from './account-rules.js';

const activeSchool = { status: SchoolStatus.ACTIVE };
const inactiveSchool = { status: SchoolStatus.INACTIVE };

describe('account rules', () => {
  it.each([
    ['active platform user', UserStatus.ACTIVE, null, null, null],
    ['inactive platform user', UserStatus.INACTIVE, null, null, 'USER_INACTIVE'],
    ['active school user, active school', UserStatus.ACTIVE, 'school-1', activeSchool, null],
    [
      'active school user, inactive school',
      UserStatus.ACTIVE,
      'school-1',
      inactiveSchool,
      'SCHOOL_INACTIVE',
    ],
    [
      'active school user, missing school relation',
      UserStatus.ACTIVE,
      'school-1',
      null,
      'SCHOOL_INACTIVE',
    ],
    [
      'active school user, undefined school relation',
      UserStatus.ACTIVE,
      'school-1',
      undefined,
      'SCHOOL_INACTIVE',
    ],
    [
      'inactive user wins over inactive school',
      UserStatus.INACTIVE,
      'school-1',
      inactiveSchool,
      'USER_INACTIVE',
    ],
  ] as const)('accountBlocker: %s', (_name, status, schoolId, school, expected) => {
    expect(accountBlocker({ status, schoolId, school })).toBe(expected);
  });

  it('schoolBlocker allows only ACTIVE', () => {
    expect(schoolBlocker(SchoolStatus.ACTIVE)).toBeNull();
    expect(schoolBlocker(SchoolStatus.INACTIVE)).toBe('SCHOOL_INACTIVE');
    expect(schoolBlocker(undefined)).toBe('SCHOOL_INACTIVE');
  });

  it('assigneeBlocker allows only ACTIVE', () => {
    expect(assigneeBlocker(UserStatus.ACTIVE)).toBeNull();
    expect(assigneeBlocker(UserStatus.INACTIVE)).toBe('USER_INACTIVE');
    expect(assigneeBlocker(undefined)).toBe('USER_INACTIVE');
  });

  it.each(Object.values(ContentStatus))('courseBlocker for %s', (status) => {
    expect(courseBlocker(status)).toBe(
      status === ContentStatus.ACTIVE ? null : 'COURSE_NOT_ACTIVE',
    );
  });
});
