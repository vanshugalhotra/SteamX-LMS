/**
 * Usability of accounts, schools, assignees and courses, as pure functions over loaded status values.
 * No DB access, so callers can use them inside their own locked transactions. Each returns a reason, never throws:
 * callers map the reason to their documented response (see docs/entitlements.md).
 */
import { ContentStatus, SchoolStatus, UserStatus } from '../generated/prisma/client.js';

export type AccountBlocker = 'USER_INACTIVE' | 'SCHOOL_INACTIVE';

/**
 * Whether a user may use the platform: the user is ACTIVE and, for a school user, the school is ACTIVE.
 * Platform users have no school. A school user whose school relation did not load counts as SCHOOL_INACTIVE.
 */
export function accountBlocker(account: {
  status: UserStatus;
  schoolId: string | null;
  school?: { status: SchoolStatus } | null;
}): AccountBlocker | null {
  if (account.status !== UserStatus.ACTIVE) {
    return 'USER_INACTIVE';
  }
  if (account.schoolId !== null && schoolBlocker(account.school?.status) !== null) {
    return 'SCHOOL_INACTIVE';
  }
  return null;
}

/** Whether a school accepts new school-owned records and grants. A missing status counts as inactive. */
export function schoolBlocker(status: SchoolStatus | undefined): 'SCHOOL_INACTIVE' | null {
  return status === SchoolStatus.ACTIVE ? null : 'SCHOOL_INACTIVE';
}

/** Whether a teacher or student may be assigned to or enrolled in a delivery. School membership is scope, not this. */
export function assigneeBlocker(status: UserStatus | undefined): 'USER_INACTIVE' | null {
  return status === UserStatus.ACTIVE ? null : 'USER_INACTIVE';
}

/** Whether a course may get new subscriptions or ACTIVE deliveries. A missing status counts as not active. */
export function courseBlocker(status: ContentStatus | undefined): 'COURSE_NOT_ACTIVE' | null {
  return status === ContentStatus.ACTIVE ? null : 'COURSE_NOT_ACTIVE';
}
