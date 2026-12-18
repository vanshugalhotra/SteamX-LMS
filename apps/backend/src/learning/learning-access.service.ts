import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
  UserType,
} from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { resolveSchoolScope } from '../access/school-scope.js';
import { DeliveryAccessService } from '../access/delivery-access.service.js';
import { DeliveryEntitlementService } from '../entitlement/delivery-entitlement.service.js';
import { LearningAccessRepository } from './learning-access.repository.js';

const LEARNING_ROLE = {
  STUDENT: 'STUDENT',
  TEACHER: 'TEACHER',
} as const;

type LearningRole = (typeof LEARNING_ROLE)[keyof typeof LEARNING_ROLE];

/** Trusted access data for a delivery learning read. `studentId` is set only for students. */
export type LearningAccessResult = {
  role: LearningRole;
  schoolId: string;
  deliveryId: string;
  courseId: string;
  studentId?: string;
};

/** Delivery access plus the lesson the caller may read. */
export type LearningLessonAccessResult = LearningAccessResult & {
  lesson: {
    id: string;
    moduleId: string;
    status: ContentStatus;
    audience: LessonAudience;
  };
};

type LoadedDelivery = {
  role: LearningRole;
  schoolId: string;
  delivery: { id: string; courseId: string; status: DeliveryStatus };
};

/** Applies shared student and teacher access rules to learning reads. */
@Injectable()
export class LearningAccessService {
  constructor(
    private readonly learning: LearningAccessRepository,
    private readonly deliveryEntitlement: DeliveryEntitlementService,
    private readonly deliveryAccess: DeliveryAccessService,
  ) {}

  /** Checks whether the authenticated student or teacher can read this delivery. */
  async assertDeliveryAccess(auth: AuthContext, deliveryId: string): Promise<LearningAccessResult> {
    const loaded = await this.loadDelivery(auth, deliveryId);
    return this.assertUsable(auth, loaded);
  }

  /** Checks delivery visibility and whether the authenticated user can read this lesson. */
  async assertLessonAccess(
    auth: AuthContext,
    deliveryId: string,
    lessonId: string,
  ): Promise<LearningLessonAccessResult> {
    const loaded = await this.loadDelivery(auth, deliveryId);
    // Released student lessons were ACTIVE and database triggers prevent DRAFT parents.
    const lesson = await this.learning.findLesson(
      deliveryId,
      loaded.delivery.courseId,
      lessonId,
      loaded.role,
    );
    if (!lesson) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    const access = await this.assertUsable(auth, loaded);
    return { ...access, lesson };
  }

  private async loadDelivery(auth: AuthContext, deliveryId: string): Promise<LoadedDelivery> {
    const role = this.getRole(auth);
    const schoolId = resolveSchoolScope(auth);
    if (schoolId === undefined) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    // Students require an active enrollment; teachers require an active assignment via DeliveryAccessService.
    const delivery =
      role === LEARNING_ROLE.STUDENT
        ? await this.learning.findStudentDelivery(deliveryId, schoolId, auth.userId)
        : await this.deliveryAccess.load(auth, deliveryId);
    if (!delivery) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return { role, schoolId, delivery };
  }

  private async assertUsable(
    auth: AuthContext,
    { role, schoolId, delivery }: LoadedDelivery,
  ): Promise<LearningAccessResult> {
    // Runs after the lesson lookup: an inactive delivery and a missing lesson are the same 404, so every
    // combination answers as before (pinned in learning.e2e-spec.ts). Reads hide: not ACTIVE is 404.
    const blocker = await this.deliveryEntitlement.getDeliveryBlocker({
      status: delivery.status,
      schoolId,
      courseId: delivery.courseId,
    });
    if (blocker === 'DELIVERY_NOT_ACTIVE') {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (blocker === 'COURSE_NOT_ACCESSIBLE') {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }

    const result: LearningAccessResult = {
      role,
      schoolId,
      deliveryId: delivery.id,
      courseId: delivery.courseId,
    };
    if (role === LEARNING_ROLE.STUDENT) {
      result.studentId = auth.userId;
    }
    return result;
  }

  private getRole(auth: AuthContext): LearningRole {
    if (auth.userType === UserType.STUDENT) {
      return LEARNING_ROLE.STUDENT;
    }
    if (auth.userType === UserType.SCHOOL_STAFF) {
      return LEARNING_ROLE.TEACHER;
    }
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
}
