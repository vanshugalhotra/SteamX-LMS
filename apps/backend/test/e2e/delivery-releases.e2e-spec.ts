/**
 * HTTP behavior of lesson releases (outline, release, un-release, module release) on a real database.
 * Each test makes its own course, subscription and delivery; role and scope status codes live in
 * the access matrix, and what students see once a lesson is released lives in the learning tests.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import { DeliveryReleasesRepository } from '../../src/deliveries/delivery-releases/delivery-releases.repository.js';
import {
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createDeliveryRow,
  createSubscribedCourse,
  endSubscription,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

type Delivery = { deliveryId: string; courseId: string; subscriptionId: string };
type OutlineModule = {
  id: string;
  releaseState: string;
  releasedCount: number;
  releasableLessonCount: number;
  lessons: { id: string; releasable: boolean; released: boolean }[];
};

describe('Delivery releases API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let schoolA: string;

  // The test database is reset per file, so nothing needs teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    fixture = await createTwoSchoolFixture(prisma);
    schoolA = fixture.schoolA.school.id;
    adminCookie = await loginAsCookie(app, fixture.admin);
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function call(method: 'get' | 'put' | 'post' | 'delete', path: string) {
    return request(app.getHttpServer())
      [method](`/api/v1/deliveries${path}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie);
  }

  const outline = async (deliveryId: string) =>
    (await call('get', `/${deliveryId}/releases`)).body.modules as OutlineModule[];
  const release = (deliveryId: string, lessonId: string) =>
    call('put', `/${deliveryId}/releases/lessons/${lessonId}`);
  const unrelease = (deliveryId: string, lessonId: string) =>
    call('delete', `/${deliveryId}/releases/lessons/${lessonId}`);
  const releaseModule = (deliveryId: string, moduleId: string) =>
    call('post', `/${deliveryId}/releases/modules/${moduleId}`);

  /** A fresh school A delivery of a new course under its own current subscription. */
  async function newDelivery(): Promise<Delivery> {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    return { deliveryId, courseId, subscriptionId };
  }

  async function newModule(
    courseId: string,
    position: number,
    status: ContentStatus = ContentStatus.ACTIVE,
  ) {
    const module = await prisma.module.create({
      data: { courseId, title: `Module ${position}`, position, status },
      select: { id: true },
    });
    return module.id;
  }

  async function newLesson(
    courseId: string,
    moduleId: string,
    position: number,
    options: { status?: ContentStatus; audience?: LessonAudience } = {},
  ) {
    const lesson = await prisma.lesson.create({
      data: {
        courseId,
        moduleId,
        title: `Lesson ${position}`,
        position,
        status: options.status ?? ContentStatus.ACTIVE,
        audience: options.audience ?? LessonAudience.STUDENT,
      },
      select: { id: true },
    });
    return lesson.id;
  }

  async function releaseRow(d: Delivery, lessonId: string): Promise<void> {
    await prisma.deliveryLessonRelease.create({
      data: { schoolId: schoolA, deliveryId: d.deliveryId, courseId: d.courseId, lessonId },
    });
  }

  function storedReleases(deliveryId: string) {
    return prisma.deliveryLessonRelease.findMany({
      where: { deliveryId },
      select: { lessonId: true, releasedAt: true },
    });
  }

  /** Puts the delivery in a state where new release writes are refused. */
  const blockers = [
    [
      'the subscription has ended',
      (d: Delivery) => endSubscription(prisma, d.subscriptionId),
      403,
      'SUBSCRIPTION_EXPIRED',
    ],
    [
      'the delivery is INACTIVE',
      async (d: Delivery) => {
        await prisma.delivery.update({
          where: { id: d.deliveryId },
          data: { status: DeliveryStatus.INACTIVE },
        });
      },
      409,
      'DELIVERY_NOT_ACTIVE',
    ],
  ] as const;

  // -------------------- Outline --------------------

  it('lists ACTIVE modules and lessons in position order and marks teacher-only lessons not releasable', async () => {
    const d = await newDelivery();
    const first = await newModule(d.courseId, 1);
    const student = await newLesson(d.courseId, first, 1);
    const teacherOnly = await newLesson(d.courseId, first, 2, {
      audience: LessonAudience.TEACHER_ONLY,
    });
    await newLesson(d.courseId, first, 3, { status: ContentStatus.DRAFT });
    await newLesson(d.courseId, first, 4, { status: ContentStatus.ARCHIVED });
    const draftModule = await newModule(d.courseId, 2, ContentStatus.DRAFT);
    await newLesson(d.courseId, draftModule, 1, { status: ContentStatus.DRAFT });
    const last = await newModule(d.courseId, 3);

    const modules = await outline(d.deliveryId);

    expect(modules.map(({ id }) => id)).toEqual([first, last]);
    expect(modules[0]!.lessons.map(({ id, releasable }) => ({ id, releasable }))).toEqual([
      { id: student, releasable: true },
      { id: teacherOnly, releasable: false },
    ]);
  });

  it('derives a module release state from its releasable lessons only', async () => {
    const d = await newDelivery();
    const moduleId = await newModule(d.courseId, 1);
    const first = await newLesson(d.courseId, moduleId, 1);
    const second = await newLesson(d.courseId, moduleId, 2);
    await newLesson(d.courseId, moduleId, 3, { audience: LessonAudience.TEACHER_ONLY });
    const state = async () => {
      const [module] = await outline(d.deliveryId);
      return [module!.releaseState, module!.releasedCount, module!.releasableLessonCount];
    };

    expect(await state()).toEqual(['NONE', 0, 2]);
    await releaseRow(d, first);
    expect(await state()).toEqual(['PARTIAL', 1, 2]);
    await releaseRow(d, second);
    expect(await state()).toEqual(['ALL', 2, 2]);
  });

  // -------------------- Release one lesson --------------------

  it('releases a lesson and keeps the original releasedAt when released again', async () => {
    const d = await newDelivery();
    const lessonId = await newLesson(d.courseId, await newModule(d.courseId, 1), 1);

    const first = await release(d.deliveryId, lessonId);
    const repeat = await release(d.deliveryId, lessonId);

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ lessonId, released: true });
    expect(repeat.body.releasedAt).toBe(first.body.releasedAt);
    expect(await storedReleases(d.deliveryId)).toHaveLength(1);
  });

  it.each([
    [
      'a teacher-only lesson',
      'TEACHER_ONLY',
      ContentStatus.ACTIVE,
      {
        audience: LessonAudience.TEACHER_ONLY,
      },
    ],
    ['a DRAFT lesson', 'LESSON_DRAFT', ContentStatus.ACTIVE, { status: ContentStatus.DRAFT }],
    [
      'an ARCHIVED lesson',
      'LESSON_ARCHIVED',
      ContentStatus.ACTIVE,
      {
        status: ContentStatus.ARCHIVED,
      },
    ],
    [
      'a lesson in a DRAFT module',
      'MODULE_NOT_ACTIVE',
      ContentStatus.DRAFT,
      {
        status: ContentStatus.DRAFT,
      },
    ],
  ] as const)(
    'refuses to release %s with 409 LESSON_NOT_RELEASABLE',
    async (_case, reason, moduleStatus, lessonOptions) => {
      const d = await newDelivery();
      const moduleId = await newModule(d.courseId, 1, moduleStatus);
      const lessonId = await newLesson(d.courseId, moduleId, 1, lessonOptions);

      const response = await release(d.deliveryId, lessonId);

      expectError(response, 409, 'LESSON_NOT_RELEASABLE');
      expect(response.body.details).toEqual({ reason });
      expect(await storedReleases(d.deliveryId)).toEqual([]);
    },
  );

  it.each([
    ['PUT a lesson', 'lesson', 'LESSON_NOT_FOUND'],
    ['DELETE a lesson', 'unrelease', 'LESSON_NOT_FOUND'],
    ['POST a module', 'module', 'MODULE_NOT_FOUND'],
  ] as const)('returns 404 when asked to %s from another course', async (_case, action, code) => {
    const d = await newDelivery();
    const other = await newDelivery();
    const otherModule = await newModule(other.courseId, 1);
    const otherLesson = await newLesson(other.courseId, otherModule, 1);

    const response =
      action === 'lesson'
        ? await release(d.deliveryId, otherLesson)
        : action === 'unrelease'
          ? await unrelease(d.deliveryId, otherLesson)
          : await releaseModule(d.deliveryId, otherModule);

    expectError(response, 404, code);
  });

  // -------------------- Release a module --------------------

  it('releases the eligible lessons of a module and counts only lessons the outline shows', async () => {
    const d = await newDelivery();
    const moduleId = await newModule(d.courseId, 1);
    const released = await newLesson(d.courseId, moduleId, 1);
    const fresh = await newLesson(d.courseId, moduleId, 2);
    await newLesson(d.courseId, moduleId, 3, { audience: LessonAudience.TEACHER_ONLY });
    await newLesson(d.courseId, moduleId, 4, { status: ContentStatus.DRAFT });
    const archivedAfterRelease = await newLesson(d.courseId, moduleId, 5);
    await releaseRow(d, released);
    await releaseRow(d, archivedAfterRelease);
    await prisma.lesson.update({
      where: { id: archivedAfterRelease },
      data: { status: ContentStatus.ARCHIVED },
    });

    const response = await releaseModule(d.deliveryId, moduleId);

    expect(response.body).toEqual({
      moduleId,
      newlyReleased: 1,
      alreadyReleased: 1,
      skippedNotReleasable: 1,
    });
    expect((await storedReleases(d.deliveryId)).map(({ lessonId }) => lessonId).sort()).toEqual(
      [released, fresh, archivedAfterRelease].sort(),
    );
  });

  it('inserts nothing when the same module release is repeated', async () => {
    const d = await newDelivery();
    const moduleId = await newModule(d.courseId, 1);
    await newLesson(d.courseId, moduleId, 1);
    await newLesson(d.courseId, moduleId, 2);
    await releaseModule(d.deliveryId, moduleId);

    const repeat = await releaseModule(d.deliveryId, moduleId);

    expect(repeat.body).toMatchObject({ newlyReleased: 0, alreadyReleased: 2 });
    expect(await storedReleases(d.deliveryId)).toHaveLength(2);
  });

  it('refuses to release a DRAFT module with 409 MODULE_NOT_ACTIVE', async () => {
    const d = await newDelivery();
    const moduleId = await newModule(d.courseId, 1, ContentStatus.DRAFT);

    expectError(await releaseModule(d.deliveryId, moduleId), 409, 'MODULE_NOT_ACTIVE');
  });

  // -------------------- Un-release --------------------

  it('un-releases a lesson, and a repeat is a 204 no-op', async () => {
    const d = await newDelivery();
    const lessonId = await newLesson(d.courseId, await newModule(d.courseId, 1), 1);
    await releaseRow(d, lessonId);

    expect((await unrelease(d.deliveryId, lessonId)).status).toBe(204);
    expect((await unrelease(d.deliveryId, lessonId)).status).toBe(204);
    expect(await storedReleases(d.deliveryId)).toEqual([]);
  });

  it('un-releases a lesson that was archived after its release', async () => {
    const d = await newDelivery();
    const lessonId = await newLesson(d.courseId, await newModule(d.courseId, 1), 1);
    await releaseRow(d, lessonId);
    await prisma.lesson.update({
      where: { id: lessonId },
      data: { status: ContentStatus.ARCHIVED },
    });

    expect((await unrelease(d.deliveryId, lessonId)).status).toBe(204);
    expect(await storedReleases(d.deliveryId)).toEqual([]);
  });

  // -------------------- Subscription and delivery gating --------------------

  it.each(
    blockers.flatMap(([blocked, block, status, code]) =>
      (['lesson', 'module'] as const).map(
        (target) => [target, blocked, block, status, code] as const,
      ),
    ),
  )('refuses to release a %s when %s', async (target, _blocked, block, status, code) => {
    const d = await newDelivery();
    const moduleId = await newModule(d.courseId, 1);
    const lessonId = await newLesson(d.courseId, moduleId, 1);
    await block(d);

    const response =
      target === 'lesson'
        ? await release(d.deliveryId, lessonId)
        : await releaseModule(d.deliveryId, moduleId);

    expectError(response, status, code);
    expect(await storedReleases(d.deliveryId)).toEqual([]);
  });

  it.each(blockers)('still reads the outline and un-releases when %s', async (_case, block) => {
    const d = await newDelivery();
    const lessonId = await newLesson(d.courseId, await newModule(d.courseId, 1), 1);
    await releaseRow(d, lessonId);
    await block(d);

    expect((await call('get', `/${d.deliveryId}/releases`)).status).toBe(200);
    expect((await unrelease(d.deliveryId, lessonId)).status).toBe(204);
  });

  it.each([
    [
      'the delivery is set INACTIVE',
      async (d: Delivery, _lessonId: string) => {
        await prisma.delivery.update({
          where: { id: d.deliveryId },
          data: { status: DeliveryStatus.INACTIVE },
        });
      },
      409,
      'DELIVERY_NOT_ACTIVE',
      undefined,
    ],
    [
      'the lesson is archived',
      async (_d: Delivery, lessonId: string) => {
        await prisma.lesson.update({
          where: { id: lessonId },
          data: { status: ContentStatus.ARCHIVED },
        });
      },
      409,
      'LESSON_NOT_RELEASABLE',
      { reason: 'LESSON_NO_LONGER_RELEASABLE' },
    ],
    [
      'the subscription ends',
      (d: Delivery, _lessonId: string) => endSubscription(prisma, d.subscriptionId),
      403,
      'SUBSCRIPTION_EXPIRED',
      undefined,
    ],
  ] as const)(
    'returns a domain error, not 500, when %s after the pre-checks',
    async (_case, change, status, code, details) => {
      const d = await newDelivery();
      const lessonId = await newLesson(d.courseId, await newModule(d.courseId, 1), 1);
      const repository = app.get(DeliveryReleasesRepository);
      const findLesson = repository.findLesson.bind(repository);
      // The change commits after the app's checks, so only the DB trigger sees it.
      const race = vi.spyOn(repository, 'findLesson').mockImplementationOnce((async (
        courseId: string,
        forLessonId: string,
      ) => {
        const lesson = await findLesson(courseId, forLessonId);
        await change(d, lessonId);
        return lesson;
      }) as unknown as typeof repository.findLesson);

      try {
        const response = await release(d.deliveryId, lessonId);
        expectError(response, status, code);
        expect(response.body.details).toEqual(details);
      } finally {
        race.mockRestore();
      }
      expect(await storedReleases(d.deliveryId)).toEqual([]);
    },
  );
});
