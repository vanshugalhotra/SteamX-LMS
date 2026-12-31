/**
 * HTTP behavior of the deliveries API (create, status, rename, read, delete) on a real database.
 * Each test makes its own course and subscription, so tests never share a term or a cap.
 * Role and scope status codes for every route live in the access matrix (access-matrix.ts).
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  SchoolStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { DeliveryEntitlementService } from '../../src/entitlement/delivery-entitlement.service.js';
import {
  addSubscription,
  assignTeacherRow,
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
  endSubscription,
} from '../support/factories/deliveries.js';
import {
  createTestSchool,
  createTwoSchoolFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('Deliveries API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherACookie: string;
  let teacherBCookie: string;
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
    [adminCookie, teacherACookie, teacherBCookie] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolB.teacher),
    ]);
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function call(method: Method, path: string, cookie = adminCookie, body?: object) {
    const req = request(app.getHttpServer())
      [method](`/api/v1/deliveries${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? req : req.send(body);
  }

  function createBody(courseId: string, overrides: Record<string, unknown> = {}) {
    return {
      schoolId: schoolA,
      courseId,
      academicYear: '2030-31',
      label: `Group ${randomUUID().slice(0, 8)}`,
      ...overrides,
    };
  }

  function itemIds(response: request.Response): string[] {
    return (response.body.items as { id: string }[]).map(({ id }) => id);
  }

  async function storedStatus(deliveryId: string) {
    return (await prisma.delivery.findUniqueOrThrow({ where: { id: deliveryId } })).status;
  }

  // -------------------- Create --------------------

  it('creates an ACTIVE delivery with a trimmed label and a derived displayName', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);

    const response = await call('post', '', adminCookie, createBody(courseId, { label: ' Blue ' }));

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      schoolId: schoolA,
      course: { id: courseId },
      label: 'Blue',
      academicYear: '2030-31',
      status: DeliveryStatus.ACTIVE,
      displayName: `${response.body.course.title} - Blue - 2030-31`,
      subscriptionActive: true,
      activeTeachers: [],
      activeStudentCount: 0,
    });
  });

  it.each([
    // forbidNonWhitelisted is what blocks mass assignment of fields like status.
    ['an unknown field', { status: 'INACTIVE' }],
    ['a malformed academic year', { academicYear: '26-27' }],
  ])('rejects a create body with %s', async (_case, overrides) => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    expectError(
      await call('post', '', adminCookie, createBody(courseId, overrides)),
      400,
      'VALIDATION_ERROR',
    );
  });

  it.each(['schoolId', 'courseId'])('returns 404 when %s is unknown', async (field) => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    expectError(
      await call('post', '', adminCookie, createBody(courseId, { [field]: randomUUID() })),
      404,
      'NOT_FOUND',
    );
  });

  it.each([ContentStatus.DRAFT, ContentStatus.ARCHIVED])(
    'rejects a %s course with 409 COURSE_NOT_ACTIVE',
    async (status) => {
      const course = await prisma.course.create({
        data: { title: `Inactive course ${randomUUID()}`, status },
      });
      expectError(
        await call('post', '', adminCookie, createBody(course.id)),
        409,
        'COURSE_NOT_ACTIVE',
      );
    },
  );

  it('maps a course archived after the pre-check to 409 COURSE_NOT_ACTIVE, not 500', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    // The pre-check passes, then the course is archived before the insert: only the trigger sees it.
    const precheck = vi
      .spyOn(app.get(DeliveryEntitlementService), 'getActivationBlocker')
      .mockResolvedValue(null);
    try {
      await prisma.course.update({
        where: { id: courseId },
        data: { status: ContentStatus.ARCHIVED },
      });
      expectError(
        await call('post', '', adminCookie, createBody(courseId)),
        409,
        'COURSE_NOT_ACTIVE',
      );
    } finally {
      precheck.mockRestore();
    }
  });

  it.each([
    ['ended', { from: -30, to: -1 }],
    ['not started', { from: 2, to: 30 }],
  ])('returns 403 SUBSCRIPTION_EXPIRED when the only term has %s', async (_case, term) => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA, term);
    expectError(
      await call('post', '', adminCookie, createBody(courseId)),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
  });

  it('returns 403 SUBSCRIPTION_EXPIRED when the school never subscribed to the course', async () => {
    const course = await prisma.course.create({
      data: { title: `Unsubscribed ${randomUUID()}`, status: ContentStatus.ACTIVE },
    });
    expectError(
      await call('post', '', adminCookie, createBody(course.id)),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
  });

  it('rejects a label already used in the same school, course and year, ignoring case', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      label: 'Science',
      academicYear: '2030-31',
    });

    expectError(
      await call('post', '', adminCookie, createBody(courseId, { label: 'sCIENCE' })),
      409,
      'DELIVERY_ALREADY_EXISTS',
    );
  });

  it.each([
    ['another academic year', () => ({ academicYear: '2031-32' })],
    ['another school', () => ({ schoolId: fixture.schoolB.school.id })],
  ])('allows the same label in %s', async (_case, overrides) => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    await addSubscription(prisma, fixture.schoolB.school.id, courseId);
    await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      label: 'Science',
      academicYear: '2030-31',
    });

    const response = await call(
      'post',
      '',
      adminCookie,
      createBody(courseId, { ...overrides(), label: 'Science' }),
    );

    expect(response.status).toBe(201);
  });

  it('rejects a create beyond the cap of ACTIVE deliveries and reports used/max', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA, { maxDeliveries: 1 });
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId });

    const response = await call('post', '', adminCookie, createBody(courseId));

    expectError(response, 409, 'DELIVERY_LIMIT_REACHED');
    expect(response.body.message).toBe('Active delivery limit reached (1/1 used)');
  });

  it('gives the last slot to one of two concurrent creates and 409 to the other', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA, { maxDeliveries: 1 });

    const responses = await Promise.all([
      call('post', '', adminCookie, createBody(courseId)),
      call('post', '', adminCookie, createBody(courseId)),
    ]);

    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
    expectError(
      responses.find(({ status }) => status === 409)!,
      409,
      'DELIVERY_LIMIT_REACHED',
    );
    expect(await prisma.delivery.count({ where: { courseId } })).toBe(1);
  });

  // -------------------- Status --------------------

  it.each(['create', 'reactivate'] as const)(
    'rejects %s for an INACTIVE school with 409 SCHOOL_INACTIVE',
    async (action) => {
      // Own school, so deactivating it cannot affect other tests.
      const school = await prisma.$transaction((tx) => createTestSchool(tx, 'Inactive school'));
      const { courseId } = await createSubscribedCourse(prisma, school.id);
      const deliveryId = await createDeliveryRow(prisma, {
        schoolId: school.id,
        courseId,
        status: DeliveryStatus.INACTIVE,
      });
      await prisma.school.update({
        where: { id: school.id },
        data: { status: SchoolStatus.INACTIVE },
      });

      const response =
        action === 'create'
          ? await call('post', '', adminCookie, createBody(courseId, { schoolId: school.id }))
          : await call('patch', `/${deliveryId}/status`, adminCookie, { status: 'ACTIVE' });

      expectError(response, 409, 'SCHOOL_INACTIVE');
      expect(await storedStatus(deliveryId)).toBe(DeliveryStatus.INACTIVE);
    },
  );

  it('deactivates a delivery after its subscription has ended', async () => {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    await endSubscription(prisma, subscriptionId);

    const response = await call('patch', `/${deliveryId}/status`, adminCookie, {
      status: 'INACTIVE',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'INACTIVE', subscriptionActive: false });
  });

  it('rejects reactivation after the subscription has ended with 403 SUBSCRIPTION_EXPIRED', async () => {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      status: DeliveryStatus.INACTIVE,
    });
    await endSubscription(prisma, subscriptionId);

    expectError(
      await call('patch', `/${deliveryId}/status`, adminCookie, { status: 'ACTIVE' }),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
    expect(await storedStatus(deliveryId)).toBe(DeliveryStatus.INACTIVE);
  });

  it('rejects reactivation when other ACTIVE deliveries already fill the cap', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA, { maxDeliveries: 1 });
    const inactiveId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    await prisma.delivery.update({
      where: { id: inactiveId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    // Succeeds only because INACTIVE deliveries do not count toward the cap.
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId });

    expectError(
      await call('patch', `/${inactiveId}/status`, adminCookie, { status: 'ACTIVE' }),
      409,
      'DELIVERY_LIMIT_REACHED',
    );
  });

  // -------------------- Rename --------------------

  it('renames an INACTIVE delivery after its subscription ended and re-derives displayName', async () => {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      status: DeliveryStatus.INACTIVE,
      academicYear: '2036-37',
    });
    await endSubscription(prisma, subscriptionId);

    const response = await call('patch', `/${deliveryId}`, adminCookie, { label: ' Renamed ' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      label: 'Renamed',
      displayName: `${response.body.course.title} - Renamed - 2036-37`,
    });
  });

  it('rejects a rename to a label another delivery uses, ignoring case', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId, label: 'Reserved' });
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });

    expectError(
      await call('patch', `/${deliveryId}`, adminCookie, { label: 'rEsErVeD' }),
      409,
      'DELIVERY_ALREADY_EXISTS',
    );
  });

  // -------------------- Read --------------------

  it('lists to a teacher only the deliveries where they hold an active assignment', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    await addSubscription(prisma, fixture.schoolB.school.id, courseId);
    const teacherId = fixture.schoolA.teacher.id;
    const assigned = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    const removed = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    const foreign = await createDeliveryRow(prisma, {
      schoolId: fixture.schoolB.school.id,
      courseId,
    });
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId: assigned, teacherId });
    await assignTeacherRow(prisma, {
      schoolId: schoolA,
      deliveryId: removed,
      teacherId,
      removed: true,
    });
    await assignTeacherRow(prisma, {
      schoolId: fixture.schoolB.school.id,
      deliveryId: foreign,
      teacherId: fixture.schoolB.teacher.id,
    });

    const response = await call('get', `?courseId=${courseId}`, teacherACookie);

    expect(response.status).toBe(200);
    expect(itemIds(response)).toEqual([assigned]);
  });

  it("returns 404 when a teacher asks for another school's deliveries", async () => {
    expectError(await call('get', `?schoolId=${schoolA}`, teacherBCookie), 404, 'NOT_FOUND');
  });

  it('filters the list by course, academic year and status', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    const match = await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      academicYear: '2030-31',
    });
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId, academicYear: '2031-32' });
    await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId,
      academicYear: '2030-31',
      status: DeliveryStatus.INACTIVE,
    });

    const response = await call('get', `?courseId=${courseId}&academicYear=2030-31&status=ACTIVE`);

    expect(itemIds(response)).toEqual([match]);
  });

  it('searches by academic year within the teacher’s own deliveries', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    const [match, otherYear] = [
      await createDeliveryRow(prisma, { schoolId: schoolA, courseId, academicYear: '2041-42' }),
      await createDeliveryRow(prisma, { schoolId: schoolA, courseId, academicYear: '2042-43' }),
    ];
    // Same year, but not taught by this teacher.
    await createDeliveryRow(prisma, { schoolId: schoolA, courseId, academicYear: '2041-42' });
    for (const deliveryId of [match, otherYear]) {
      await assignTeacherRow(prisma, {
        schoolId: schoolA,
        deliveryId,
        teacherId: fixture.schoolA.teacher.id,
      });
    }

    const response = await call('get', '?q=2041-42', teacherACookie);

    expect(itemIds(response)).toEqual([match]);
  });

  it('reports subscriptionActive from each delivery’s own school-course pair', async () => {
    const current = await createSubscribedCourse(prisma, schoolA);
    const ended = await createSubscribedCourse(prisma, schoolA);
    const currentDelivery = await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId: current.courseId,
    });
    const endedDelivery = await createDeliveryRow(prisma, {
      schoolId: schoolA,
      courseId: ended.courseId,
    });
    await endSubscription(prisma, ended.subscriptionId);

    const response = await call('get', `?schoolId=${schoolA}&limit=100`);
    const activeById = new Map(
      (response.body.items as { id: string; subscriptionActive: boolean }[]).map((item) => [
        item.id,
        item.subscriptionActive,
      ]),
    );

    expect(activeById.get(currentDelivery)).toBe(true);
    expect(activeById.get(endedDelivery)).toBe(false);
  });

  it('reports active teachers and the ACTIVE enrollment count of each delivery', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    const sectionId = fixture.schoolA.section.id;
    const [staffed, empty] = [
      await createDeliveryRow(prisma, { schoolId: schoolA, courseId }),
      await createDeliveryRow(prisma, { schoolId: schoolA, courseId }),
    ];
    const teacher = fixture.schoolA.teacher;
    const removed = await createTeacherIn(prisma, schoolA);
    const inactive = await createTeacherIn(prisma, schoolA, UserStatus.INACTIVE);
    const assignTo = { schoolId: schoolA, deliveryId: staffed };
    await assignTeacherRow(prisma, { ...assignTo, teacherId: teacher.id });
    await assignTeacherRow(prisma, { ...assignTo, teacherId: removed.id, removed: true });
    await assignTeacherRow(prisma, { ...assignTo, teacherId: inactive.id });
    for (const status of [
      EnrollmentStatus.ACTIVE,
      EnrollmentStatus.ACTIVE,
      EnrollmentStatus.REMOVED,
      EnrollmentStatus.COMPLETED,
    ]) {
      const student = await createStudentIn(prisma, schoolA, sectionId);
      await prisma.deliveryEnrollment.create({
        data: {
          ...assignTo,
          studentId: student.id,
          status,
          enrolledAt: new Date('2026-01-01'),
          endedAt: status === EnrollmentStatus.ACTIVE ? null : new Date('2026-02-01'),
        },
      });
    }
    const { name } = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } });
    const staffedFields = { activeTeachers: [{ id: teacher.id, name }], activeStudentCount: 2 };

    const list = await call('get', `?courseId=${courseId}`);
    const byId = new Map(
      (list.body.items as { id: string }[]).map((item) => [item.id, item] as const),
    );

    expect(byId.get(staffed)).toMatchObject(staffedFields);
    expect(byId.get(empty)).toMatchObject({ activeTeachers: [], activeStudentCount: 0 });
    // The assigned teacher gets the same fields as an admin.
    expect((await call('get', `/${staffed}`, teacherACookie)).body).toMatchObject(staffedFields);
  });

  it.each([
    ['GET /deliveries/:id', 'get', '', undefined],
    ['PATCH /deliveries/:id', 'patch', '', { label: 'Missing' }],
    ['PATCH /deliveries/:id/status', 'patch', '/status', { status: 'INACTIVE' }],
    ['DELETE /deliveries/:id', 'delete', '', undefined],
  ] as const)('%s returns 404 for an unknown delivery', async (_route, method, suffix, body) => {
    expectError(
      await call(method, `/${randomUUID()}${suffix}`, adminCookie, body),
      404,
      'NOT_FOUND',
    );
  });

  // -------------------- Delete --------------------

  it('deletes an unused delivery together with its teacher stints, lesson releases and taught marks', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    await assignTeacherRow(prisma, {
      schoolId: schoolA,
      deliveryId,
      teacherId: fixture.schoolA.teacher.id,
    });
    const module = await prisma.module.create({
      data: { courseId, title: 'Module', position: 1, status: ContentStatus.ACTIVE },
    });
    const lesson = await prisma.lesson.create({
      data: {
        moduleId: module.id,
        courseId,
        title: 'Lesson',
        position: 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
    });
    await prisma.deliveryLessonRelease.create({
      data: { schoolId: schoolA, deliveryId, lessonId: lesson.id, courseId },
    });
    await prisma.deliveryLessonTeaching.create({
      data: { schoolId: schoolA, deliveryId, lessonId: lesson.id, courseId },
    });

    expect((await call('delete', `/${deliveryId}`)).status).toBe(204);

    expect(await prisma.delivery.count({ where: { id: deliveryId } })).toBe(0);
    expect(await prisma.deliveryTeacher.count({ where: { deliveryId } })).toBe(0);
    expect(await prisma.deliveryLessonRelease.count({ where: { deliveryId } })).toBe(0);
    expect(await prisma.deliveryLessonTeaching.count({ where: { deliveryId } })).toBe(0);
  });

  it.each([
    ['an ACTIVE enrollment', 'active', { enrollments: 1, assignments: 0 }],
    ['a REMOVED enrollment', 'removed', { enrollments: 1, assignments: 0 }],
    ['a DRAFT assignment', 'assignment', { enrollments: 0, assignments: 1 }],
  ] as const)(
    'refuses to delete a delivery with %s and reports the blocking counts',
    async (_case, blocker, details) => {
      const { courseId } = await createSubscribedCourse(prisma, schoolA);
      const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
      if (blocker === 'assignment') {
        await prisma.assignment.create({
          data: {
            schoolId: schoolA,
            deliveryId,
            courseId,
            title: 'Draft blocker',
            status: AssignmentStatus.DRAFT,
            createdById: fixture.admin.id,
          },
        });
      } else {
        const enrollment = await prisma.deliveryEnrollment.create({
          data: { schoolId: schoolA, deliveryId, studentId: fixture.schoolA.student.id },
        });
        if (blocker === 'removed') {
          await prisma.deliveryEnrollment.update({
            where: { id: enrollment.id },
            data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
          });
        }
      }

      const response = await call('delete', `/${deliveryId}`);

      expectError(response, 409, 'RESOURCE_IN_USE');
      expect(response.body.details).toEqual(details);
      expect(await prisma.delivery.count({ where: { id: deliveryId } })).toBe(1);
    },
  );
});
