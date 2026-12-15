/**
 * User-record visibility, separate from school tenant scope (combine with schoolFilter).
 * Managing and choosing are separate rules so widening one never widens the other.
 */
import { ForbiddenException } from '@nestjs/common';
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
 * Enrollable student: any ACTIVE student in the teacher's own school. Only for choosing whom to
 * enroll into a delivery the teacher is assigned to; never reuse it for general user queries.
 * @throws ForbiddenException for anyone but school staff.
 */
export function enrollableStudents(actor: AuthContext): Prisma.UserWhereInput {
  if (actor.userType !== UserType.SCHOOL_STAFF || actor.schoolId === null) {
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
  return { userType: UserType.STUDENT, status: UserStatus.ACTIVE, schoolId: actor.schoolId };
}

/** The only fields an enrollable-student lookup may return. */
export const enrollableStudentSelect = {
  id: true,
  name: true,
  steamxId: true,
} satisfies Prisma.UserSelect;
