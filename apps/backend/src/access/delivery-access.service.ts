import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserType, type DeliveryStatus } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { resolveSchoolScope, schoolFilter } from './school-scope.js';
import { deliveryVisibility } from './delivery-visibility.js';

/** The delivery fields callers need to apply their own follow-up checks. */
export type AccessibleDelivery = {
  id: string;
  schoolId: string;
  courseId: string;
  status: DeliveryStatus;
};

/** Loads deliveries for staff under the shared school and active-delivery-assignment rule. */
@Injectable()
export class DeliveryAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Loads the delivery in resolved school scope; school staff also need an active delivery assignment.
   * Students reach deliveries only through enrollment-based learning reads, never through this loader.
   * @param actor Authenticated actor.
   * @param deliveryId Requested delivery ID.
   * @returns The delivery if it is visible to the actor.
   * @throws ForbiddenException when the actor is a student.
   * @throws NotFoundException when missing, outside school scope, or not assigned to the teacher.
   */
  async load(actor: AuthContext, deliveryId: string): Promise<AccessibleDelivery> {
    if (actor.userType === UserType.STUDENT) {
      throw new ForbiddenException(API_ERROR.FORBIDDEN);
    }

    const scope = resolveSchoolScope(actor);
    const delivery = await this.prisma.delivery.findFirst({
      where: { id: deliveryId, ...schoolFilter(scope), ...deliveryVisibility(actor) },
      select: { id: true, schoolId: true, courseId: true, status: true },
    });
    if (!delivery) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return delivery;
  }
}
