import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { paginate } from '../common/pagination/paginate.js';
import { DeliveryAccessService } from '../deliveries/delivery-access.service.js';
import { EnrollmentStatus } from '../generated/prisma/client.js';
import type { ProgressQueryDto } from './dto/progress-query.dto.js';
import type {
  ProgressStudentDetailDto,
  ProgressStudentListResponseDto,
} from './dto/progress-response.dto.js';
import { toProgressStudentDetail, toProgressStudentSummary } from './progress.mapper.js';
import { ProgressRepository } from './progress.repository.js';

/** Applies delivery visibility and maps read-only teacher progress aggregates. */
@Injectable()
export class ProgressService {
  constructor(
    private readonly deliveryAccess: DeliveryAccessService,
    private readonly progress: ProgressRepository,
  ) {}

  /** Returns a sorted enrollment page with lesson and assignment aggregates. */
  async findStudents(
    actor: AuthContext,
    deliveryId: string,
    query: ProgressQueryDto,
  ): Promise<ProgressStudentListResponseDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const page = await this.progress.findStudentPage(
      delivery.id,
      delivery.schoolId,
      query.status ?? EnrollmentStatus.ACTIVE,
      query,
    );
    const studentIds = page.items.map(({ id }) => id);
    const [lessons, assignments] = await Promise.all([
      this.progress.findLessonCounts(delivery.id, delivery.courseId, studentIds),
      this.progress.findAssignmentCounts(delivery.id, studentIds),
    ]);
    const lessonsByStudent = new Map(lessons.map((row) => [row.studentId, row]));
    const assignmentsByStudent = new Map(assignments.map((row) => [row.studentId, row]));

    return paginate(
      page.items.map((student) =>
        toProgressStudentSummary(
          student,
          lessonsByStudent.get(student.id),
          assignmentsByStudent.get(student.id),
        ),
      ),
      query.page,
      query.limit,
      page.total,
    );
  }

  /** Returns safe lesson and assignment state for a student enrolled in this delivery. */
  async findStudent(
    actor: AuthContext,
    deliveryId: string,
    studentId: string,
  ): Promise<ProgressStudentDetailDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const student = await this.progress.findEnrolledStudent(
      delivery.id,
      delivery.schoolId,
      studentId,
    );
    if (!student) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    const [lessons, assignments] = await Promise.all([
      this.progress.findStudentLessons(delivery.id, delivery.courseId, student.id),
      this.progress.findStudentAssignments(delivery.id, student.id),
    ]);
    return toProgressStudentDetail(student, lessons, assignments, new Date());
  }
}
