/** Runs global lesson queries and transactional position writes through Prisma. */
import { Injectable } from '@nestjs/common';
import { ContentStatus, LessonAudience, Prisma } from '../../generated/prisma/client.js';
import type { Lesson } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { flattenBlocks } from '../lesson-content/tree/walk-blocks.js';
import type { NormalizedBlock } from '../lesson-content/validation/types.js';
import { isValidReorder, PARK_OFFSET } from '../reorder.js';
import type { CreateLessonDto } from './dto/create-lesson.dto.js';
import type { UpdateLessonDto } from './dto/update-lesson.dto.js';

type LessonWithModule = Prisma.LessonGetPayload<{
  include: { module: { select: { status: true } } };
}>;

export type ReorderLessonsResult =
  { kind: 'not-found' } | { kind: 'invalid-order' } | { kind: 'ok'; lessons: Lesson[] };

@Injectable()
export class LessonsRepository {
  /** Injects Prisma for global lesson queries and writes. */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Appends a draft lesson using a parent-row lock to serialize position assignment.
   * Returns null when the module does not exist.
   */
  create(moduleId: string, data: CreateLessonDto): Promise<Lesson | null> {
    return this.prisma.$transaction((tx) => appendDraft(tx, moduleId, data));
  }

  /**
   * Appends a draft lesson together with its blocks; a failed block insert removes the lesson too.
   * Block IDs must be new. Returns null when the module does not exist.
   */
  createWithBlocks(
    moduleId: string,
    data: CreateLessonDto,
    blocks: NormalizedBlock[],
  ): Promise<Lesson | null> {
    return this.prisma.$transaction(async (tx) => {
      const lesson = await appendDraft(tx, moduleId, data);
      if (!lesson) {
        return null;
      }
      const { topLevel, children } = flattenBlocks(blocks, lesson.id);
      // Parents first: a trigger checks that each child's parent is a two-column block.
      await tx.lessonBlock.createMany({ data: topLevel });
      await tx.lessonBlock.createMany({ data: children });
      return lesson;
    });
  }

  /** Finds lessons for an existing module in position order, or returns null for a missing module. */
  async findManyForModule(moduleId: string): Promise<Lesson[] | null> {
    const module = await this.prisma.module.findUnique({
      where: { id: moduleId },
      select: { id: true },
    });
    if (!module) {
      return null;
    }
    return this.prisma.lesson.findMany({
      where: { moduleId },
      orderBy: { position: 'asc' },
    });
  }

  /**
   * Applies a complete position permutation under a module-row lock and one transaction.
   * Returns not-found or invalid-order without changing any positions.
   */
  reorder(moduleId: string, lessonIds: readonly string[]): Promise<ReorderLessonsResult> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await lockModule(tx, moduleId))) {
        return { kind: 'not-found' };
      }

      const currentLessons = await tx.lesson.findMany({
        where: { moduleId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      const currentIds = currentLessons.map((lesson) => lesson.id);
      if (!isValidReorder(lessonIds, currentIds)) {
        return { kind: 'invalid-order' };
      }

      // Positions are unique immediately; park the rows before assigning a permutation.
      await tx.lesson.updateMany({
        where: { moduleId },
        data: { position: { increment: PARK_OFFSET } },
      });
      for (const [index, id] of lessonIds.entries()) {
        await tx.lesson.update({
          where: { id },
          data: { position: index + 1 },
        });
      }
      return {
        kind: 'ok',
        lessons: await tx.lesson.findMany({
          where: { moduleId },
          orderBy: { position: 'asc' },
        }),
      };
    });
  }

  /** Finds a lesson and its parent module status, or returns null when it is missing. */
  findById(id: string): Promise<LessonWithModule | null> {
    return this.prisma.lesson.findUnique({
      where: { id },
      include: { module: { select: { status: true } } },
    });
  }

  /** Finds assignment lesson anchor fields only when the lesson belongs to the supplied course. */
  findAssignmentAnchor(courseId: string, lessonId: string) {
    return this.prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
      select: { id: true, courseId: true, audience: true },
    });
  }

  /** Applies a lesson patch and returns null when the lesson ID did not match. */
  async update(id: string, data: UpdateLessonDto): Promise<LessonWithModule | null> {
    const result = await this.prisma.lesson.updateMany({ where: { id }, data });
    return result.count === 0 ? null : this.findById(id);
  }

  /** Updates status only when it still matches the previously read value. */
  async updateStatus(
    id: string,
    currentStatus: ContentStatus,
    status: ContentStatus,
  ): Promise<LessonWithModule | null> {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.lesson.updateMany({
        where: { id, status: currentStatus },
        data: { status },
      });
      return result.count === 0
        ? null
        : tx.lesson.findUnique({
            where: { id },
            include: { module: { select: { status: true } } },
          });
    });
  }

  /** Deletes a lesson; foreign-key errors are left for the service to translate. */
  delete(id: string): Promise<{ id: string; title: string }> {
    return this.prisma.lesson.delete({
      where: { id },
      select: { id: true, title: true },
    });
  }
}

/** Adds a draft lesson after the module's last one, or returns null for a missing module. */
async function appendDraft(
  tx: Prisma.TransactionClient,
  moduleId: string,
  data: CreateLessonDto,
): Promise<Lesson | null> {
  // Serializes appends so concurrent creates cannot choose the same next position.
  const module = await lockModule(tx, moduleId);
  if (!module) {
    return null;
  }

  const lastLesson = await tx.lesson.findFirst({
    where: { moduleId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  return tx.lesson.create({
    data: {
      moduleId,
      courseId: module.courseId,
      title: data.title,
      audience: data.audience ?? LessonAudience.TEACHER_ONLY,
      position: (lastLesson?.position ?? 0) + 1,
      status: ContentStatus.DRAFT,
    },
  });
}

/** Locks the parent so lesson appends and reorders for this module serialize. */
async function lockModule(
  tx: Prisma.TransactionClient,
  moduleId: string,
): Promise<{ id: string; courseId: string } | null> {
  const rows = await tx.$queryRaw<{ id: string; course_id: string }[]>`
    SELECT id, course_id FROM modules WHERE id = ${moduleId}::uuid FOR UPDATE
  `;
  const module = rows[0];
  return module ? { id: module.id, courseId: module.course_id } : null;
}
