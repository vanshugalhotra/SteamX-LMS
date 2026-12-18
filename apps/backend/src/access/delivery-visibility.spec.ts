import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { UserType } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { deliveryVisibility, hasActiveStudentEnrollment } from './delivery-visibility.js';

describe('deliveryVisibility', () => {
  // Teachers must only see deliveries where they hold an active (non-removed) assignment.
  it('limits school staff to deliveries with their active delivery assignment', () => {
    expect(deliveryVisibility(auth(UserType.SCHOOL_STAFF, 'teacher-1'))).toEqual({
      teachers: { some: { teacherId: 'teacher-1', removedAt: null } },
    });
  });

  // Platform staff are limited only by school scope, which is applied separately.
  it('adds no predicate for platform staff', () => {
    expect(deliveryVisibility(auth(UserType.PLATFORM_STAFF, 'admin-1'))).toEqual({});
  });

  // Fails closed: students must never get the unrestricted platform predicate.
  it('rejects students with 403', () => {
    expect(() => deliveryVisibility(auth(UserType.STUDENT, 'student-1'))).toThrow(
      ForbiddenException,
    );
  });
});

describe('hasActiveStudentEnrollment', () => {
  // Completed and removed enrollments must grant nothing; delivery status is left to entitlement.
  it('requires an ACTIVE enrollment of the student and nothing about delivery status', () => {
    expect(hasActiveStudentEnrollment('student-1')).toEqual({
      enrollments: { some: { studentId: 'student-1', status: 'ACTIVE' } },
    });
  });
});

function auth(userType: UserType, userId: string): AuthContext {
  return {
    userId,
    steamxId: 'TST1',
    name: 'Test',
    roleKey: 'test',
    userType,
    schoolId: userType === UserType.PLATFORM_STAFF ? null : 'school-1',
    mustChangePassword: false,
  };
}
