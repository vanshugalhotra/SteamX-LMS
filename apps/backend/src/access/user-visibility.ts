/**
 * User-record visibility, separate from school tenant scope (combine with schoolFilter).
 * Managing and choosing are separate rules so widening one never widens the other.
 */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  DeliveryStatus,
  EnrollmentStatus,
  UserStatus,
  UserType,
  type Prisma,
} from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { hasActiveDeliveryAssignment } from './delivery-visibility.js';
import { resolveSchoolScope } from './school-scope.js';

/**
 * Managed student: a student with an ACTIVE enrollment in an ACTIVE delivery where the teacher
 * has an active delivery assignment. Enrolling grants this status; removing the enrollment ends it.
 */
export function managedStudents(teacherId: string): Prisma.UserWhereInput {
  return {
    userType: UserType.STUDENT,
    studentProfile: {
      is: {
        enrollments: {
          some: {
            status: EnrollmentStatus.ACTIVE,
            delivery: { status: DeliveryStatus.ACTIVE, ...hasActiveDeliveryAssignment(teacherId) },
          },
        },
      },
    },
  };
}

/**
 * Users a caller may read. Platform staff see all users, teachers see themselves and their
 * managed students, students see only themselves. Used as a list filter and, with `{ id }`, as the
 * 404 lookup. Callers must combine it with AND: a spread would let a later `OR` overwrite it.
 */
export function userVisibility(actor: AuthContext): Prisma.UserWhereInput {
  switch (actor.userType) {
    case UserType.PLATFORM_STAFF:
      return {};
    case UserType.SCHOOL_STAFF:
      return { OR: [{ id: actor.userId }, managedStudents(actor.userId)] };
    case UserType.STUDENT:
      return { id: actor.userId };
  }
}

/**
 * Users a caller may act on (update, status, SteamX ID, password reset, delete).
 * Same as userVisibility except that students may not manage any account.
 * @throws ForbiddenException for students.
 */
export function userManageVisibility(actor: AuthContext): Prisma.UserWhereInput {
  if (actor.userType === UserType.STUDENT) {
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
  return userVisibility(actor);
}

/**
 * Enrollable student: any ACTIVE student in the delivery's school. Only for choosing whom to
 * enroll into a delivery the caller already loaded through DeliveryAccessService; never reuse it
 * for general user queries. Platform staff get the delivery's school; school staff stay pinned to
 * their own school through resolveSchoolScope.
 * @throws ForbiddenException for students.
 * @throws NotFoundException when school staff pass a school other than their own.
 */
export function enrollableStudents(
  actor: AuthContext,
  deliverySchoolId: string,
): Prisma.UserWhereInput {
  if (actor.userType === UserType.STUDENT) {
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
  const schoolId = resolveSchoolScope(actor, deliverySchoolId);
  // Fail closed: an undefined scope would drop the school filter entirely.
  if (schoolId === undefined) {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }
  return { userType: UserType.STUDENT, status: UserStatus.ACTIVE, schoolId };
}

/** The only fields an enrollable-student lookup may return. */
export const enrollableStudentSelect = {
  id: true,
  name: true,
  steamxId: true,
  studentProfile: {
    select: { classSection: { select: { id: true, className: true, sectionName: true } } },
  },
} satisfies Prisma.UserSelect;
