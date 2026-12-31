/** Applies lesson rules and maps global curriculum persistence to API responses. */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ContentStatus, type Lesson } from '../../generated/prisma/client.js';
import {
  getPostgresCode,
  getPrismaReason,
  isForeignKeyViolation,
  isPrismaKnownError,
  throwNotFoundOnMissing,
} from '../../common/errors/prisma-error.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { auditChanges, type AuditSnapshot } from '../../audit/audit-changes.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { assertPlatformStaff } from '../../auth/assert-platform-staff.js';
import { changeContentStatus } from '../content-status.js';
import { LessonContentRepository } from '../lesson-content/lesson-content.repository.js';
import { buildBlockTree } from '../lesson-content/tree/build-block-tree.js';
import { withNewBlockIds } from '../lesson-content/tree/walk-blocks.js';
import type { CreateLessonDto } from './dto/create-lesson.dto.js';
import type { LessonResponseDto } from './dto/lesson-response.dto.js';
import type { ReorderLessonsDto } from './dto/reorder-lessons.dto.js';
import type { UpdateLessonDto } from './dto/update-lesson.dto.js';
import { toLessonResponse } from './lessons.mapper.js';
import { LessonsRepository } from './lessons.repository.js';

function lessonSnapshot(lesson: Lesson): AuditSnapshot {
  return { title: lesson.title, audience: lesson.audience, status: lesson.status };
}

@Injectable()
export class LessonsService {
  /** Injects lesson persistence, lesson content reads and the structured logger. */
  constructor(
    private readonly lessons: LessonsRepository,
    private readonly content: LessonContentRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LessonsService.name);
  }

  // ─────────────────────────────────────────
  // POST /modules/:moduleId/lessons — Create a lesson
  // ─────────────────────────────────────────

  /** Appends a new draft lesson to a module. */
  async create(
    actor: AuthContext,
    moduleId: string,
    body: CreateLessonDto,
  ): Promise<LessonResponseDto> {
    assertPlatformStaff(actor);
    const lesson = await this.lessons.create(moduleId, body);
    if (!lesson) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info(
      { actorId: actor.userId, lessonId: lesson.id, moduleId: lesson.moduleId },
      'Lesson created',
    );
    await this.audit.record(actor, {
      action: 'lesson.created',
      target: { id: lesson.id, name: lesson.title },
      schoolId: null,
      changes: auditChanges(null, lessonSnapshot(lesson)),
      details: { courseId: lesson.courseId, moduleId: lesson.moduleId },
    });
    return toLessonResponse(lesson);
  }

  // ─────────────────────────────────────────
  // GET /modules/:moduleId/lessons — List lessons
  // ─────────────────────────────────────────

  /** Lists every lesson in position order without pagination. */
  async findMany(actor: AuthContext, moduleId: string): Promise<LessonResponseDto[]> {
    assertPlatformStaff(actor);
    const lessons = await this.lessons.findManyForModule(moduleId);
    if (!lessons) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return lessons.map((lesson) => toLessonResponse(lesson));
  }

  // ─────────────────────────────────────────
  // PUT /modules/:moduleId/lessons/order — Reorder lessons
  // ─────────────────────────────────────────

  /** Replaces a module's full lesson order. */
  async reorder(
    actor: AuthContext,
    moduleId: string,
    body: ReorderLessonsDto,
  ): Promise<LessonResponseDto[]> {
    assertPlatformStaff(actor);
    const result = await this.lessons.reorder(moduleId, body.lessonIds);
    if (result.kind === 'not-found') {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (result.kind === 'invalid-order') {
      throw new BadRequestException(API_ERROR.INVALID_ORDER);
    }
    return result.lessons.map((lesson) => toLessonResponse(lesson));
  }

  // ─────────────────────────────────────────
  // POST /lessons/:id/copy — Copy a lesson
  // ─────────────────────────────────────────

  /**
   * Copies a lesson and its content into a module as a draft.
   * Archived assets stay in the copy, because the source lesson still shows them too.
   */
  async copy(actor: AuthContext, id: string, moduleId: string): Promise<LessonResponseDto> {
    assertPlatformStaff(actor);
    // One snapshot, so a save running at the same time is copied fully or not at all.
    const { lessonVersion: source, blocks } = await this.content.findSnapshot(id);
    if (!source) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    const lesson = await this.lessons.createWithBlocks(
      moduleId,
      { title: source.title, audience: source.audience },
      withNewBlockIds(buildBlockTree(blocks)),
    );
    if (!lesson) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info(
      {
        actorId: actor.userId,
        sourceLessonId: id,
        lessonId: lesson.id,
        moduleId: lesson.moduleId,
      },
      'Lesson copied',
    );
    await this.audit.record(actor, {
      action: 'lesson.copied',
      target: { id: lesson.id, name: lesson.title },
      schoolId: null,
      changes: auditChanges(null, lessonSnapshot(lesson)),
      details: { courseId: lesson.courseId, moduleId: lesson.moduleId, sourceLessonId: id },
    });
    return toLessonResponse(lesson);
  }

  // ─────────────────────────────────────────
  // GET /lessons/:id — Get a lesson
  // ─────────────────────────────────────────

  /** Returns a lesson; malformed IDs are rejected by the controller's UUID pipe. */
  async findById(actor: AuthContext, id: string): Promise<LessonResponseDto> {
    assertPlatformStaff(actor);
    const lesson = await this.lessons.findById(id);
    if (!lesson) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toLessonResponse(lesson);
  }

  /** Finds the narrow course-scoped lesson fields needed by assignment validation. */
  findAssignmentAnchor(courseId: string, lessonId: string) {
    return this.lessons.findAssignmentAnchor(courseId, lessonId);
  }

  // ─────────────────────────────────────────
  // PATCH /lessons/:id — Update a lesson
  // ─────────────────────────────────────────

  /** Updates title and/or audience on a lesson. */
  async update(actor: AuthContext, id: string, body: UpdateLessonDto): Promise<LessonResponseDto> {
    assertPlatformStaff(actor);
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }
    const current = await this.lessons.findById(id);
    const lesson = await this.updateOrExplain(id, body);
    if (!current || !lesson) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info({ actorId: actor.userId, lessonId: lesson.id }, 'Lesson updated');
    await this.audit.record(actor, {
      action: 'lesson.updated',
      target: { id: lesson.id, name: lesson.title },
      schoolId: null,
      changes: auditChanges(lessonSnapshot(current), lessonSnapshot(lesson)),
    });
    return toLessonResponse(lesson);
  }

  /** Maps the DB guard that keeps a published assignment's anchor lesson STUDENT to a 409. */
  private async updateOrExplain(id: string, body: UpdateLessonDto) {
    try {
      return await this.lessons.update(id, body);
    } catch (error) {
      if (
        isPrismaKnownError(error) &&
        (error.code === 'P2004' || getPostgresCode(error) === '23000') &&
        getPrismaReason(error).toLowerCase().includes('anchoring a published assignment')
      ) {
        throw new ConflictException(API_ERROR.LESSON_ANCHORS_PUBLISHED_ASSIGNMENT);
      }
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // PATCH /lessons/:id/status — Update status
  // ─────────────────────────────────────────

  /** Changes lesson status; database triggers enforce parent and cascade rules. */
  async updateStatus(
    actor: AuthContext,
    id: string,
    status: ContentStatus,
  ): Promise<LessonResponseDto> {
    assertPlatformStaff(actor);
    const { record, previous } = await changeContentStatus({
      next: status,
      load: () => this.lessons.findById(id),
      write: (current) => this.lessons.updateStatus(id, current, status),
      parentStatus: (lesson) => lesson.module.status,
    });
    if (previous) {
      this.logger.info(
        {
          actorId: actor.userId,
          lessonId: record.id,
          oldStatus: previous,
          newStatus: record.status,
        },
        'Lesson status changed',
      );
      await this.audit.record(actor, {
        action: 'lesson.status_changed',
        target: { id: record.id, name: record.title },
        schoolId: null,
        changes: auditChanges({ status: previous }, { status: record.status }),
      });
    }
    return toLessonResponse(record);
  }

  // ─────────────────────────────────────────
  // DELETE /lessons/:id — Delete a lesson
  // ─────────────────────────────────────────

  /** Deletes a lesson only when database foreign keys allow it. */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    try {
      const lesson = await this.lessons.delete(id);
      this.logger.info(
        { actorId: actor.userId, lessonId: lesson.id, title: lesson.title },
        'Lesson deleted',
      );
      await this.audit.record(actor, {
        action: 'lesson.deleted',
        target: { id: lesson.id, name: lesson.title },
        schoolId: null,
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        // Blocks, releases, completions, assignments and templates all block deletion; the FK
        // error does not say which, so the message must not name one.
        throw new ConflictException(API_ERROR.RESOURCE_IN_USE);
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }
}
