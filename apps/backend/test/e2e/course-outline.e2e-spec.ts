/**
 * Covers the unpaginated course outline read model: shape, position order and no status filtering.
 * Route access (401/403/400/404) lives in curriculum-access.e2e-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import {
  BlockType,
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { addSubscription, createDeliveryRow } from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';

type LessonSeed = {
  title: string;
  position: number;
  status?: ContentStatus;
  audience?: LessonAudience;
};

type ModuleSeed = {
  title: string;
  position: number;
  status?: ContentStatus;
  lessons?: LessonSeed[];
};

describe('Course outline endpoint (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let adminCookie: string;
  const createdCourseIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    fixture = await createTwoSchoolFixture(prisma);
  });

  afterAll(async () => {
    if (createdCourseIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        const inCourses = { courseId: { in: createdCourseIds } };
        await tx.deliveryLessonRelease.deleteMany({ where: inCourses });
        await tx.delivery.deleteMany({ where: inCourses });
        await tx.subscription.deleteMany({ where: inCourses });
        await tx.lessonBlock.deleteMany({
          where: { lesson: inCourses, parentBlockId: { not: null } },
        });
        await tx.lessonBlock.deleteMany({ where: { lesson: inCourses } });
        await tx.lesson.deleteMany({ where: inCourses });
        await tx.module.deleteMany({ where: inCourses });
        await tx.course.deleteMany({ where: { id: { in: createdCourseIds } } });
      });
    }
    if (fixture) {
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
  });

  beforeEach(async () => {
    adminCookie = await loginAsCookie(app, fixture.admin);
  });

  function getOutline(cookie: string, courseId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/courses/${courseId}/outline`)
      .set('Cookie', cookie);
  }

  async function createCourse(
    title: string,
    modules: ModuleSeed[] = [],
    status: ContentStatus = ContentStatus.DRAFT,
  ) {
    const course = await prisma.course.create({
      data: { title, status },
      select: { id: true },
    });
    createdCourseIds.push(course.id);
    const createdModules = [];
    for (const module of modules) {
      createdModules.push(
        await prisma.module.create({
          data: {
            courseId: course.id,
            title: module.title,
            position: module.position,
            status: module.status ?? ContentStatus.DRAFT,
            lessons: {
              create: (module.lessons ?? []).map((lesson) => ({
                title: lesson.title,
                position: lesson.position,
                status: lesson.status ?? ContentStatus.DRAFT,
                audience: lesson.audience ?? LessonAudience.TEACHER_ONLY,
              })),
            },
          },
          select: {
            id: true,
            title: true,
            position: true,
            lessons: { select: { id: true, title: true, position: true } },
          },
        }),
      );
    }
    return { course, modules: createdModules };
  }

  it('returns only the complete nested fields ordered by position at both levels', async () => {
    const courseTitle = `Outline ${randomUUID()}`;
    const { course, modules } = await createCourse(courseTitle, [
      {
        title: 'Later module',
        position: 8,
        lessons: [
          { title: 'Later lesson', position: 9, audience: LessonAudience.STUDENT },
          { title: 'Earlier lesson', position: 2 },
        ],
      },
      {
        title: 'Earlier module',
        position: 3,
        lessons: [{ title: 'Only lesson', position: 5 }],
      },
    ]);

    const response = await getOutline(adminCookie, course.id).expect(200);
    expect(Object.keys(response.body).sort()).toEqual(['course', 'modules'].sort());
    expect(Object.keys(response.body.course).sort()).toEqual(
      ['description', 'id', 'status', 'thumbnail', 'title'].sort(),
    );
    expect(response.body.course).toEqual({
      id: course.id,
      title: courseTitle,
      description: null,
      thumbnail: { key: null },
      status: ContentStatus.DRAFT,
    });
    expect(response.body.modules.map((module: { id: string }) => module.id)).toEqual([
      modules[1]!.id,
      modules[0]!.id,
    ]);
    expect(Object.keys(response.body.modules[0]).sort()).toEqual(
      ['id', 'lessons', 'position', 'status', 'title'].sort(),
    );
    expect(
      response.body.modules[1].lessons.map((lesson: { position: number }) => lesson.position),
    ).toEqual([2, 9]);
    expect(Object.keys(response.body.modules[1].lessons[0]).sort()).toEqual(
      ['audience', 'blockCount', 'id', 'position', 'releaseCount', 'status', 'title'].sort(),
    );
  });

  it('returns statuses and lesson audiences without filtering draft, active, or archived content', async () => {
    const { course } = await createCourse(
      `Statuses ${randomUUID()}`,
      [
        {
          title: 'Draft module',
          position: 1,
          status: ContentStatus.DRAFT,
          lessons: [{ title: 'Draft lesson', position: 1, status: ContentStatus.DRAFT }],
        },
        {
          title: 'Active module',
          position: 2,
          status: ContentStatus.ACTIVE,
          lessons: [
            {
              title: 'Active student lesson',
              position: 1,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
            {
              title: 'Archived lesson',
              position: 2,
              status: ContentStatus.ARCHIVED,
            },
          ],
        },
        {
          title: 'Archived module',
          position: 3,
          status: ContentStatus.ARCHIVED,
          lessons: [{ title: 'Archived descendant', position: 1, status: ContentStatus.ARCHIVED }],
        },
      ],
      ContentStatus.ACTIVE,
    );

    const response = await getOutline(adminCookie, course.id).expect(200);
    expect(response.body.course.status).toBe(ContentStatus.ACTIVE);
    expect(response.body.modules.map((module: { status: ContentStatus }) => module.status)).toEqual(
      [ContentStatus.DRAFT, ContentStatus.ACTIVE, ContentStatus.ARCHIVED],
    );
    expect(
      response.body.modules.map((module: { lessons: Array<{ status: ContentStatus }> }) =>
        module.lessons.map((lesson) => lesson.status),
      ),
    ).toEqual([
      [ContentStatus.DRAFT],
      [ContentStatus.ACTIVE, ContentStatus.ARCHIVED],
      [ContentStatus.ARCHIVED],
    ]);
    expect(response.body.modules[1].lessons[0].audience).toBe(LessonAudience.STUDENT);
  });

  it('counts active-delivery releases across schools and top-level blocks per lesson', async () => {
    const { course, modules } = await createCourse(
      `Counts ${randomUUID()}`,
      [
        {
          title: 'Module',
          position: 1,
          status: ContentStatus.ACTIVE,
          lessons: [1, 2].map((position) => ({
            title: `Lesson ${position}`,
            position,
            status: ContentStatus.ACTIVE,
            audience: LessonAudience.STUDENT,
          })),
        },
      ],
      ContentStatus.ACTIVE,
    );
    const lessonId = modules[0]!.lessons.find((lesson) => lesson.position === 1)!.id;

    const deliveryIds: string[] = [];
    for (const schoolId of [fixture.schoolA.school.id, fixture.schoolB.school.id]) {
      await addSubscription(prisma, schoolId, course.id);
      deliveryIds.push(await createDeliveryRow(prisma, { schoolId, courseId: course.id }));
    }
    const inactiveId = await createDeliveryRow(prisma, {
      schoolId: fixture.schoolA.school.id,
      courseId: course.id,
    });
    for (const deliveryId of [...deliveryIds, inactiveId]) {
      const { schoolId } = await prisma.delivery.findUniqueOrThrow({ where: { id: deliveryId } });
      await prisma.deliveryLessonRelease.create({
        data: { deliveryId, lessonId, schoolId, courseId: course.id },
      });
    }
    await prisma.delivery.update({
      where: { id: inactiveId },
      data: { status: DeliveryStatus.INACTIVE },
    });

    await prisma.lessonBlock.create({
      data: { lessonId, type: BlockType.RICH_TEXT, position: 1 },
    });
    const columns = await prisma.lessonBlock.create({
      data: { lessonId, type: BlockType.TWO_COLUMN, position: 2 },
    });
    await prisma.lessonBlock.createMany({
      data: [0, 1].map((columnIndex) => ({
        lessonId,
        type: BlockType.RICH_TEXT,
        parentBlockId: columns.id,
        columnIndex,
      })),
    });

    const response = await getOutline(adminCookie, course.id).expect(200);
    expect(response.body.modules[0].lessons).toMatchObject([
      { id: lessonId, releaseCount: 2, blockCount: 2 },
      { releaseCount: 0, blockCount: 0 },
    ]);
  });

  it('returns an empty module list and empty lessons for modules without lessons', async () => {
    const empty = await createCourse(`Empty ${randomUUID()}`);
    const withEmptyModule = await createCourse(`No lessons ${randomUUID()}`, [
      { title: 'Empty module', position: 1 },
    ]);

    expect((await getOutline(adminCookie, empty.course.id).expect(200)).body.modules).toEqual([]);
    expect(
      (await getOutline(adminCookie, withEmptyModule.course.id).expect(200)).body.modules[0]
        .lessons,
    ).toEqual([]);
  });
});
