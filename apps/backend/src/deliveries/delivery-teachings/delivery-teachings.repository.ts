import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

/** Stores which lessons a delivery's class was taught. */
@Injectable()
export class DeliveryTeachingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(deliveryId: string, lessonIds: string[]) {
    return this.prisma.deliveryLessonTeaching.findMany({
      where: { deliveryId, lessonId: { in: lessonIds } },
      select: { lessonId: true, taughtAt: true },
    });
  }

  /** Returns null when the lesson is not in the delivery's course. */
  findLesson(courseId: string, lessonId: string) {
    return this.prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
      select: { title: true, status: true, module: { select: { status: true } } },
    });
  }

  /** Keeps the first mark when the lesson was already taught; `created` tells which happened. */
  async create(data: {
    deliveryId: string;
    lessonId: string;
    schoolId: string;
    courseId: string;
    taughtById: string;
  }): Promise<{ taughtAt: Date; created: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const inserted = await tx.deliveryLessonTeaching.createMany({
        data: [data],
        skipDuplicates: true,
      });
      const { taughtAt } = await tx.deliveryLessonTeaching.findUniqueOrThrow({
        where: {
          deliveryId_lessonId: { deliveryId: data.deliveryId, lessonId: data.lessonId },
        },
        select: { taughtAt: true },
      });
      return { taughtAt, created: inserted.count > 0 };
    });
  }

  /** The count is zero when the lesson was not marked. */
  delete(deliveryId: string, lessonId: string): Promise<{ count: number }> {
    return this.prisma.deliveryLessonTeaching.deleteMany({ where: { deliveryId, lessonId } });
  }
}
