/**
 * Canonical "active delivery assignment" rule and the delivery predicate built from it.
 * dashboard/admin and dashboard/teacher repositories restate this rule in raw SQL; keep them in step.
 */
import { ForbiddenException } from '@nestjs/common';
import { UserType, type Prisma } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';

/** Active delivery assignment: a DeliveryTeacher row that has not been removed. */
export const activeDeliveryAssignment = {
  removedAt: null,
} satisfies Prisma.DeliveryTeacherWhereInput;

/** Deliveries where the teacher holds an active delivery assignment; rules about students and templates build on this. */
export function hasActiveDeliveryAssignment(teacherId: string): Prisma.DeliveryWhereInput {
  return { teachers: { some: { teacherId, ...activeDeliveryAssignment } } };
}

/**
 * Resolves which deliveries a caller may see, independently of school scope.
 * Platform staff are limited only by school scope; school staff need an active delivery assignment.
 * Fails closed: students reach deliveries only through enrollment-based learning reads, and a new
 * user type will not compile until it is given an explicit rule here.
 * @throws ForbiddenException for students.
 */
export function deliveryVisibility(actor: AuthContext): Prisma.DeliveryWhereInput {
  switch (actor.userType) {
    case UserType.PLATFORM_STAFF:
      return {};
    case UserType.SCHOOL_STAFF:
      return hasActiveDeliveryAssignment(actor.userId);
    case UserType.STUDENT:
      throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
}
