/** Read model across courses, modules, and lessons; all writes belong to their feature folders. */
import { Injectable } from '@nestjs/common';
import { DeliveryStatus, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const courseOutlineSelect = {
  id: true,
  title: true,
  description: true,
  thumbnailKey: true,
  status: true,
  modules: {
    orderBy: { position: 'asc' },
    select: {
      id: true,
      title: true,
      position: true,
      status: true,
      lessons: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          title: true,
          position: true,
          status: true,
          audience: true,
        },
      },
    },
  },
} satisfies Prisma.CourseSelect;

export type CourseOutlineRecord = Prisma.CourseGetPayload<{
  select: typeof courseOutlineSelect;
}>;

/** Counts keyed by lesson ID; a lesson with none has no entry. */
export type LessonCounts = { releases: Map<string, number>; blocks: Map<string, number> };

@Injectable()
export class CourseOutlineRepository {
  /** Injects Prisma for the nested course-outline query. */
  constructor(private readonly prisma: PrismaService) {}

  /** Finds a course with its modules and lessons ordered by position, or returns null. */
  findByCourseId(courseId: string): Promise<CourseOutlineRecord | null> {
    return this.prisma.course.findUnique({
      where: { id: courseId },
      select: courseOutlineSelect,
    });
  }

  /**
   * Counts ACTIVE-delivery releases and top-level blocks for each lesson of the course.
   * Not a nested `_count`: Prisma would aggregate both whole tables, across all courses, per call.
   */
  async findLessonCounts(courseId: string): Promise<LessonCounts> {
    const [releases, blocks] = await Promise.all([
      this.prisma.deliveryLessonRelease.groupBy({
        by: ['lessonId'],
        where: { delivery: { courseId, status: DeliveryStatus.ACTIVE } },
        _count: { _all: true },
      }),
      this.prisma.lessonBlock.groupBy({
        by: ['lessonId'],
        // Children of a two-column block are part of that block, as in the lesson editor.
        where: { lesson: { courseId }, parentBlockId: null },
        _count: { _all: true },
      }),
    ]);
    return {
      releases: new Map(releases.map((group) => [group.lessonId, group._count._all])),
      blocks: new Map(blocks.map((group) => [group.lessonId, group._count._all])),
    };
  }
}
