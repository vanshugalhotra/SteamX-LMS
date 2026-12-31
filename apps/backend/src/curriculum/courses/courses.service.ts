/** Applies course rules and maps global curriculum persistence to API responses. */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ContentStatus, type Course } from '../../generated/prisma/client.js';
import { isForeignKeyViolation, throwNotFoundOnMissing } from '../../common/errors/prisma-error.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { paginate } from '../../common/pagination/paginate.js';
import { auditChanges, type AuditSnapshot } from '../../audit/audit-changes.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import type { PaginationResponseDto } from '../../common/pagination/pagination-response.dto.js';
import { assertPlatformStaff } from '../../auth/assert-platform-staff.js';
import { changeContentStatus } from '../content-status.js';
import type { CourseListQueryDto } from './dto/course-list-query.dto.js';
import type { CourseListItemDto } from './dto/course-list-response.dto.js';
import type { CourseResponseDto } from './dto/course-response.dto.js';
import type { CreateCourseDto } from './dto/create-course.dto.js';
import type { UpdateCourseDto } from './dto/update-course.dto.js';
import { toCourseListItem, toCourseResponse } from './courses.mapper.js';
import { CoursesRepository } from './courses.repository.js';

function courseSnapshot(course: Course): AuditSnapshot {
  return {
    title: course.title,
    description: course.description,
    thumbnailKey: course.thumbnailKey,
    status: course.status,
  };
}

@Injectable()
export class CoursesService {
  /** Injects course persistence and the structured logger. */
  constructor(
    private readonly courses: CoursesRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CoursesService.name);
  }

  // ─────────────────────────────────────────
  // POST /courses — Create a course
  // ─────────────────────────────────────────

  /** Creates global curriculum content in DRAFT status for platform staff. */
  async create(actor: AuthContext, body: CreateCourseDto): Promise<CourseResponseDto> {
    assertPlatformStaff(actor);
    const course = await this.courses.create(body);
    this.logger.info({ actorId: actor.userId, courseId: course.id }, 'Course created');
    await this.audit.record(actor, {
      action: 'course.created',
      target: { id: course.id, name: course.title },
      schoolId: null,
      changes: auditChanges(null, courseSnapshot(course)),
    });
    return toCourseResponse(course);
  }

  // ─────────────────────────────────────────
  // GET /courses — List courses
  // ─────────────────────────────────────────

  /** Lists global courses, with their module and lesson counts, using the filters and pagination. */
  async findMany(
    actor: AuthContext,
    query: CourseListQueryDto,
  ): Promise<PaginationResponseDto<CourseListItemDto>> {
    assertPlatformStaff(actor);
    const { items, total } = await this.courses.findMany(query);
    const counts = await this.courses.findContentCounts(items.map(({ id }) => id));
    return paginate(
      items.map((course) => toCourseListItem(course, counts.get(course.id))),
      query.page,
      query.limit,
      total,
    );
  }

  // ─────────────────────────────────────────
  // GET /courses/:id — Get a course
  // ─────────────────────────────────────────

  /** Returns a global course or throws 404 when it does not exist. */
  async findById(actor: AuthContext, id: string): Promise<CourseResponseDto> {
    assertPlatformStaff(actor);
    const course = await this.courses.findById(id);
    if (!course) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toCourseResponse(course);
  }

  // ─────────────────────────────────────────
  // PATCH /courses/:id — Update a course
  // ─────────────────────────────────────────

  /** Updates a non-empty course patch and logs the actor and target. */
  async update(actor: AuthContext, id: string, body: UpdateCourseDto): Promise<CourseResponseDto> {
    assertPlatformStaff(actor);
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }

    const current = await this.courses.findById(id);
    const course = await this.courses.update(id, body);
    if (!current || !course) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info({ actorId: actor.userId, courseId: course.id }, 'Course updated');
    await this.audit.record(actor, {
      action: 'course.updated',
      target: { id: course.id, name: course.title },
      schoolId: null,
      changes: auditChanges(courseSnapshot(current), courseSnapshot(course)),
    });
    return toCourseResponse(course);
  }

  // ─────────────────────────────────────────
  // PATCH /courses/:id/status — Update status
  // ─────────────────────────────────────────

  /** Changes course status, preserving concurrent transitions and database status constraints. */
  async updateStatus(
    actor: AuthContext,
    id: string,
    status: ContentStatus,
  ): Promise<CourseResponseDto> {
    assertPlatformStaff(actor);
    const { record, previous } = await changeContentStatus({
      next: status,
      load: () => this.courses.findById(id),
      write: (current) => this.courses.updateStatus(id, current, status),
    });
    if (previous) {
      this.logger.info(
        {
          actorId: actor.userId,
          courseId: record.id,
          oldStatus: previous,
          newStatus: record.status,
        },
        'Course status changed',
      );
      await this.audit.record(actor, {
        action: 'course.status_changed',
        target: { id: record.id, name: record.title },
        schoolId: null,
        changes: auditChanges({ status: previous }, { status: record.status }),
      });
    }
    return toCourseResponse(record);
  }

  // ─────────────────────────────────────────
  // DELETE /courses/:id — Delete an unused course
  // ─────────────────────────────────────────

  /** Deletes a course or throws 409 when database records still reference it. */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    try {
      const course = await this.courses.delete(id);
      this.logger.info({ actorId: actor.userId, courseId: course.id }, 'Course deleted');
      await this.audit.record(actor, {
        action: 'course.deleted',
        target: { id: course.id, name: course.title },
        schoolId: null,
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException(API_ERROR.RESOURCE_IN_USE);
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }
}
