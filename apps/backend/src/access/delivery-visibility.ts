/**
 * Canonical "active delivery assignment" rule and the delivery predicate built from it.
 * dashboard.repository.ts restates this rule in raw SQL; keep both in step.
 */
import { UserType, type Prisma } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';

/** Active delivery assignment: a DeliveryTeacher row that has not been removed. */
export const activeDeliveryAssignment = {
  removedAt: null,
} satisfies Prisma.DeliveryTeacherWhereInput;

/**
 * Resolves which deliveries a caller may see, independently of school scope.
 * School staff see only deliveries where they hold an active delivery assignment.
 * Combine with schoolFilter(scope); students must be rejected before reaching delivery reads.
 */
export function deliveryVisibility(actor: AuthContext): Prisma.DeliveryWhereInput {
  if (actor.userType !== UserType.SCHOOL_STAFF) {
    return {};
  }

  return { teachers: { some: { teacherId: actor.userId, ...activeDeliveryAssignment } } };
}
