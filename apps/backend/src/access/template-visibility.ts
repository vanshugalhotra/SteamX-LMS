/** Which assignment templates a caller may see; only Admin authors them, so this governs reads and copies. */
import { ForbiddenException } from '@nestjs/common';
import {
  ContentStatus,
  DeliveryStatus,
  UserType,
  type Prisma,
} from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { hasActiveDeliveryAssignment } from './delivery-visibility.js';

/**
 * Platform staff see all templates. Teachers see ACTIVE templates whose course matches a course of
 * an ACTIVE delivery where they have an active delivery assignment.
 * Used as a list filter and, with `{ id }`, as the 404 lookup.
 * @throws ForbiddenException for students.
 */
export function templateVisibility(actor: AuthContext): Prisma.AssignmentTemplateWhereInput {
  switch (actor.userType) {
    case UserType.PLATFORM_STAFF:
      return {};
    case UserType.SCHOOL_STAFF:
      return {
        status: ContentStatus.ACTIVE,
        course: {
          deliveries: {
            some: { status: DeliveryStatus.ACTIVE, ...hasActiveDeliveryAssignment(actor.userId) },
          },
        },
      };
    case UserType.STUDENT:
      throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
}
