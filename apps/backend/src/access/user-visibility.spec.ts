import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { UserType } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { managedStudents, userManageVisibility, userVisibility } from './user-visibility.js';

describe('userVisibility', () => {
  // Platform staff need no user predicate because school scope is applied separately.
  it('allows platform staff to query all visible users', () => {
    expect(userVisibility(auth(UserType.PLATFORM_STAFF, 'platform-1'))).toEqual({});
  });

  // Teachers see themselves and their managed students, never other staff or admins.
  it('limits school staff to themselves and their managed students', () => {
    expect(userVisibility(auth(UserType.SCHOOL_STAFF, 'teacher-1'))).toEqual({
      OR: [{ id: 'teacher-1' }, managedStudents('teacher-1')],
    });
  });

  // Students fail closed to their own account.
  it('limits students to themselves', () => {
    expect(userVisibility(auth(UserType.STUDENT, 'user-1'))).toEqual({ id: 'user-1' });
  });
});

describe('userManageVisibility', () => {
  // Managing uses the same rule as reading, so the two can never disagree for staff.
  it.each([UserType.PLATFORM_STAFF, UserType.SCHOOL_STAFF])(
    'matches userVisibility for %s',
    (userType) => {
      const actor = auth(userType, 'user-1');
      expect(userManageVisibility(actor)).toEqual(userVisibility(actor));
    },
  );

  it('rejects students with 403', () => {
    expect(() => userManageVisibility(auth(UserType.STUDENT, 'user-1'))).toThrow(
      ForbiddenException,
    );
  });
});

function auth(userType: UserType, userId: string): AuthContext {
  return {
    userId,
    steamxId: 'SCHOOLUSER1',
    name: 'User',
    roleKey: 'role',
    userType,
    schoolId: 'school-1',
    mustChangePassword: false,
  };
}
