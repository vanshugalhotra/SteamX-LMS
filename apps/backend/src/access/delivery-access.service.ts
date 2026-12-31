import { Injectable, NotFoundException } from '@nestjs/common';
import type { DeliveryStatus } from '../generated/prisma/client.js';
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
  /** Display name, for the audit log. */
  name: string;
};

/** The name admins and teachers see for a delivery, which has no title of its own. */
export function deliveryDisplayName(delivery: {
  course: { title: string };
  label: string;
  academicYear: string;
}): string {
  return `${delivery.course.title} - ${delivery.label} - ${delivery.academicYear}`;
}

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
    // Visibility first: a wrong role is 403 before school scope can answer 404.
    const visibility = deliveryVisibility(actor);
    const scope = resolveSchoolScope(actor);
    const delivery = await this.prisma.delivery.findFirst({
      where: { id: deliveryId, ...schoolFilter(scope), ...visibility },
      select: {
        id: true,
        schoolId: true,
        courseId: true,
        status: true,
        label: true,
        academicYear: true,
        course: { select: { title: true } },
      },
    });
    if (!delivery) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return {
      id: delivery.id,
      schoolId: delivery.schoolId,
      courseId: delivery.courseId,
      status: delivery.status,
      name: deliveryDisplayName(delivery),
    };
  }
}
