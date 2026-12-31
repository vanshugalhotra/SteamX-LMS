/**
 * Marking a delivery's lessons as taught, over HTTP on a real database. Role and scope status codes
 * live in the access matrix; the trigger rules are in test/db/subscription-delivery.db-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import type { DeliveryReleasesResponseDto } from '../../src/deliveries/delivery-releases/dto/delivery-releases-response.dto.js';
import { DeliveryTeachingsRepository } from '../../src/deliveries/delivery-teachings/delivery-teachings.repository.js';
import {
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import {
  assignTeacherRow,
  createSubscribedCourse,
  endSubscription,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import {
  completeLesson,
  createDeliveryRef,
  createLessonRow,
  createModuleRow,
  enrollStudent,
  releaseLesson,
  type DeliveryRef,
} from '../support/factories/learning.js';
import { loginAsCookie } from '../support/login.js';

type Setup = { delivery: DeliveryRef; subscriptionId: string; moduleId: string };

describe('Delivery teachings API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let schoolId: string;

  // The test database is reset per file, so nothing needs teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    [adminCookie, teacherCookie] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function call(method: 'get' | 'put' | 'delete', path: string, cookie = teacherCookie) {
    return request(app.getHttpServer())
      [method](`/api/v1/deliveries${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  const mark = (delivery: DeliveryRef, lessonId: string, cookie?: string) =>
    call('put', `/${delivery.deliveryId}/teachings/lessons/${lessonId}`, cookie);
  const undo = (delivery: DeliveryRef, lessonId: string) =>
    call('delete', `/${delivery.deliveryId}/teachings/lessons/${lessonId}`);
  const outline = async (delivery: DeliveryRef) =>
    ((await call('get', `/${delivery.deliveryId}/releases`)).body as DeliveryReleasesResponseDto)
      .modules;
  const stored = (delivery: DeliveryRef) =>
    prisma.deliveryLessonTeaching.findMany({ where: { deliveryId: delivery.deliveryId } });

  /** A fresh delivery of a new course, taught by the school A teacher, with one ACTIVE module. */
  async function newDelivery(): Promise<Setup> {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolId);
    const delivery = await createDeliveryRef(prisma, schoolId, courseId);
    await assignTeacherRow(prisma, {
      schoolId,
      deliveryId: delivery.deliveryId,
      teacherId: fixture.schoolA.teacher.id,
    });
    return { delivery, subscriptionId, moduleId: await createModuleRow(prisma, courseId, 1) };
  }

  const newLesson = (
    { delivery, moduleId }: Setup,
    position = 1,
    options: { status?: ContentStatus; audience?: LessonAudience } = {},
  ) => createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position, ...options });

  // -------------------- Mark --------------------

  it('marks unreleased and teacher-only lessons and shows them in the outline', async () => {
    const setup = await newDelivery();
    const unreleased = await newLesson(setup, 1);
    const teacherOnly = await newLesson(setup, 2, { audience: LessonAudience.TEACHER_ONLY });
    const notTaught = await newLesson(setup, 3);

    const first = await mark(setup.delivery, unreleased);
    expect(first.status).toBe(200);
    expect((await mark(setup.delivery, teacherOnly)).status).toBe(200);

    const [module] = await outline(setup.delivery);
    expect(module).toMatchObject({ taughtCount: 2, releasedCount: 0 });
    expect(module!.lessons.map(({ id, taughtAt }) => [id, taughtAt])).toEqual([
      [unreleased, first.body.taughtAt],
      [teacherOnly, expect.any(String)],
      [notTaught, null],
    ]);
  });

  it('keeps the first date and teacher when the lesson is marked again', async () => {
    const setup = await newDelivery();
    const lessonId = await newLesson(setup);

    const first = await mark(setup.delivery, lessonId);
    const repeat = await mark(setup.delivery, lessonId, adminCookie);

    expect(repeat.status).toBe(200);
    expect(repeat.body).toEqual(first.body);
    expect(await stored(setup.delivery)).toMatchObject([
      { lessonId, taughtById: fixture.schoolA.teacher.id },
    ]);
  });

  it('does not change student progress, and stays after the lesson is unreleased', async () => {
    const setup = await newDelivery();
    const { delivery } = setup;
    const completed = await newLesson(setup, 1);
    const taught = await newLesson(setup, 2);
    await enrollStudent(prisma, delivery, fixture.schoolA.student.id);
    await releaseLesson(prisma, delivery, completed);
    await releaseLesson(prisma, delivery, taught);
    await completeLesson(prisma, delivery, fixture.schoolA.student.id, completed);
    const progress = async () =>
      (await call('get', `/${delivery.deliveryId}/progress/students`).expect(200)).body;
    const before = await progress();

    await mark(delivery, taught).expect(200);

    expect(await progress()).toEqual(before);
    await call('delete', `/${delivery.deliveryId}/releases/lessons/${taught}`).expect(204);
    expect((await outline(delivery))[0]).toMatchObject({ taughtCount: 1, releasedCount: 1 });
  });

  it.each([ContentStatus.DRAFT, ContentStatus.ARCHIVED])(
    'refuses a %s lesson with 409 LESSON_NOT_ACTIVE',
    async (status) => {
      const setup = await newDelivery();
      const lessonId = await newLesson(setup, 1, { status });

      expectError(await mark(setup.delivery, lessonId), 409, 'LESSON_NOT_ACTIVE');
      expect(await stored(setup.delivery)).toEqual([]);
    },
  );

  it('returns 404 for a lesson of another course', async () => {
    const setup = await newDelivery();
    const otherLesson = await newLesson(await newDelivery());

    expectError(await mark(setup.delivery, otherLesson), 404, 'LESSON_NOT_FOUND');
    expectError(await undo(setup.delivery, otherLesson), 404, 'LESSON_NOT_FOUND');
  });

  // -------------------- Undo --------------------

  it('undoes the mark; a repeat does nothing, and both changes are audited once', async () => {
    const setup = await newDelivery();
    const lessonId = await newLesson(setup);
    await mark(setup.delivery, lessonId).expect(200);
    await mark(setup.delivery, lessonId).expect(200);

    await undo(setup.delivery, lessonId).expect(204);
    await undo(setup.delivery, lessonId).expect(204);

    expect(await stored(setup.delivery)).toEqual([]);
    const entries = await prisma.auditLog.findMany({
      where: { targetId: setup.delivery.deliveryId },
      orderBy: { createdAt: 'asc' },
    });
    expect(entries).toMatchObject(
      ['delivery.lesson_taught', 'delivery.lesson_untaught'].map((action) => ({
        action,
        schoolId,
        actorId: fixture.schoolA.teacher.id,
        details: { lesson: { id: lessonId, title: 'Lesson 1' } },
      })),
    );
  });

  // -------------------- Delivery, subscription and lesson state --------------------

  const setInactive = async ({ delivery }: Setup) => {
    await prisma.delivery.update({
      where: { id: delivery.deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
  };
  const expire = ({ subscriptionId }: Setup) => endSubscription(prisma, subscriptionId);
  const archiveLessons = async ({ moduleId }: Setup) => {
    await prisma.lesson.updateMany({
      where: { moduleId },
      data: { status: ContentStatus.ARCHIVED },
    });
  };

  it.each([
    ['the delivery is INACTIVE', setInactive, 409, 'DELIVERY_NOT_ACTIVE'],
    ['the subscription has ended', expire, 403, 'SUBSCRIPTION_EXPIRED'],
  ] as const)(
    'refuses to mark but still allows undo when %s',
    async (_case, block, status, code) => {
      const setup = await newDelivery();
      const taught = await newLesson(setup, 1);
      const other = await newLesson(setup, 2);
      await mark(setup.delivery, taught).expect(200);
      await block(setup);

      expectError(await mark(setup.delivery, other), status, code);
      expect((await undo(setup.delivery, taught)).status).toBe(204);
      expect(await stored(setup.delivery)).toEqual([]);
    },
  );

  it.each([
    ['the delivery is set INACTIVE', setInactive, 409, 'DELIVERY_NOT_ACTIVE'],
    ['the subscription ends', expire, 403, 'SUBSCRIPTION_EXPIRED'],
    ['the lesson is archived', archiveLessons, 409, 'LESSON_NOT_ACTIVE'],
  ] as const)(
    'returns a domain error, not 500, when %s after the pre-checks',
    async (_case, change, status, code) => {
      const setup = await newDelivery();
      const lessonId = await newLesson(setup);
      const repository = app.get(DeliveryTeachingsRepository);
      const create = repository.create.bind(repository);
      // The change commits after the app's checks, so only the DB trigger sees it.
      vi.spyOn(repository, 'create').mockImplementationOnce(async (data) => {
        await change(setup);
        return create(data);
      });

      expectError(await mark(setup.delivery, lessonId), status, code);
      expect(await stored(setup.delivery)).toEqual([]);
    },
  );
});
