/**
 * ACC-5: teacher read access to assignment templates and class sections, with seeded grants only.
 * Template visibility comes from templateVisibility (ACTIVE templates of courses of ACTIVE deliveries
 * the teacher is assigned to); class sections from school scope. Writes stay admin-only.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import { ContentStatus, DeliveryStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

const CHOICE_BLUEPRINT = {
  items: [
    {
      type: 'SINGLE_CHOICE',
      prompt: 'Choose the correct answer.',
      options: [
        { text: 'Correct', isCorrect: true },
        { text: 'Incorrect', isCorrect: false },
      ],
    },
  ],
  rubric: null,
  allowResubmission: false,
};

type CookieKey =
  | 'admin'
  | 'teacher'
  | 'peerTeacher'
  | 'removedTeacher'
  | 'inactiveDeliveryTeacher'
  | 'otherSchoolTeacher';

describe('Teacher template and class-section access (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  const cookies = {} as Record<CookieKey, string>;
  const createdUserIds: string[] = [];
  const courseIds: string[] = [];
  // Course X: the assigned teacher's course. Course Y: only the peer teacher's course.
  let courseX: string;
  let courseY: string;
  let deliveryX: string;
  let deliveryY: string;
  let peerTeacherId: string;
  const templates = {} as Record<'activeX' | 'draftX' | 'archivedX' | 'activeY', string>;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    fixture = await createTwoSchoolFixture(prisma);
    const schoolId = fixture.schoolA.school.id;
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);

    const [peerTeacher, removedTeacher, inactiveDeliveryTeacher] = await prisma.$transaction(
      async (tx): Promise<TestUserFixture[]> => [
        await createTestTeacher(tx, schoolId, passwordHash, 'ACC5 Peer Teacher'),
        await createTestTeacher(tx, schoolId, passwordHash, 'ACC5 Removed Teacher'),
        await createTestTeacher(tx, schoolId, passwordHash, 'ACC5 Inactive Delivery Teacher'),
      ],
    );
    createdUserIds.push(peerTeacher!.id, removedTeacher!.id, inactiveDeliveryTeacher!.id);
    peerTeacherId = peerTeacher!.id;

    courseX = await createCourse('ACC5 X');
    courseY = await createCourse('ACC5 Y');
    deliveryX = await createDelivery(courseX, 'ACC5 X main');
    deliveryY = await createDelivery(courseY, 'ACC5 Y main');
    const deliveryXRemoved = await createDelivery(courseX, 'ACC5 X removed');
    const deliveryXInactive = await createDelivery(courseX, 'ACC5 X inactive');

    const logins: Record<CookieKey, TestUserFixture> = {
      admin: fixture.admin,
      teacher: fixture.schoolA.teacher,
      peerTeacher: peerTeacher!,
      removedTeacher: removedTeacher!,
      inactiveDeliveryTeacher: inactiveDeliveryTeacher!,
      otherSchoolTeacher: fixture.schoolB.teacher,
    };
    for (const [key, user] of Object.entries(logins)) {
      cookies[key as CookieKey] = await loginAsCookie(app, user);
    }

    await assignTeacher(deliveryX, fixture.schoolA.teacher.id);
    await assignTeacher(deliveryY, peerTeacher!.id);
    await assignTeacher(deliveryXRemoved, removedTeacher!.id);
    await send('delete', `/deliveries/${deliveryXRemoved}/teachers/${removedTeacher!.id}`).expect(
      204,
    );
    await assignTeacher(deliveryXInactive, inactiveDeliveryTeacher!.id);
    await prisma.delivery.update({
      where: { id: deliveryXInactive },
      data: { status: DeliveryStatus.INACTIVE },
    });

    templates.activeX = await createTemplate(courseX, ContentStatus.ACTIVE);
    templates.draftX = await createTemplate(courseX, ContentStatus.DRAFT);
    templates.archivedX = await createTemplate(courseX, ContentStatus.ARCHIVED);
    templates.activeY = await createTemplate(courseY, ContentStatus.ACTIVE);
  });

  afterAll(async () => {
    if (fixture) {
      const schoolIds = [fixture.schoolA.school.id, fixture.schoolB.school.id];
      await prisma.$transaction(async (tx) => {
        const copies = { assignment: { is: { deliveryId: { in: [deliveryX, deliveryY] } } } };
        await tx.assignmentItemOption.deleteMany({ where: { item: { is: copies } } });
        await tx.assignmentItem.deleteMany({ where: copies });
        await tx.assignment.deleteMany({ where: { deliveryId: { in: [deliveryX, deliveryY] } } });
        await tx.assignmentTemplate.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.delivery.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.subscription.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.course.deleteMany({ where: { id: { in: courseIds } } });
      });
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
          ...createdUserIds,
        ],
        schoolIds,
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function send(method: 'post' | 'patch' | 'delete', path: string, cookie = cookies.admin) {
    return request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  function get(path: string, cookie: string, query: Record<string, string | number> = {}) {
    return request(app.getHttpServer()).get(`/api/v1${path}`).set('Cookie', cookie).query(query);
  }

  async function createCourse(title: string): Promise<string> {
    const course = await prisma.course.create({
      data: { title: `${title} ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(course.id);
    await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        courseId: course.id,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 10,
      },
    });
    return course.id;
  }

  async function createDelivery(courseId: string, label: string): Promise<string> {
    const delivery = await prisma.delivery.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        courseId,
        label,
        academicYear: '2800-01',
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    return delivery.id;
  }

  async function assignTeacher(deliveryId: string, teacherId: string) {
    await send('post', `/deliveries/${deliveryId}/teachers`).send({ teacherId }).expect(201);
  }

  async function createTemplate(courseId: string, status: ContentStatus): Promise<string> {
    const template = await prisma.assignmentTemplate.create({
      data: { courseId, title: `ACC5 ${status}`, blueprint: CHOICE_BLUEPRINT, status },
      select: { id: true },
    });
    return template.id;
  }

  async function listIds(cookie: string, query: Record<string, string> = {}): Promise<string[]> {
    const response = await get('/assignment-templates', cookie, { limit: 100, ...query }).expect(
      200,
    );
    return (response.body.items as { id: string }[]).map(({ id }) => id);
  }

  // -------------------- Template reads --------------------

  it('shows the assigned teacher only ACTIVE templates of their course, with full blueprint', async () => {
    expect(await listIds(cookies.teacher)).toEqual([templates.activeX]);

    const detail = await get(`/assignment-templates/${templates.activeX}`, cookies.teacher).expect(
      200,
    );
    // Usage counts include other schools, so they are for admins only.
    expect(detail.body).not.toHaveProperty('deliveryCount');
    const list = await get('/assignment-templates', cookies.teacher).expect(200);
    expect(list.body.items[0]).not.toHaveProperty('deliveryCount');
    // Deliberate: teachers see answer keys of visible templates (client decision).
    expect(detail.body.blueprint.items[0].options).toEqual(CHOICE_BLUEPRINT.items[0]!.options);

    for (const hidden of [templates.draftX, templates.archivedX, templates.activeY]) {
      expectError(await get(`/assignment-templates/${hidden}`, cookies.teacher), 404, 'NOT_FOUND');
    }
  });

  it('never widens visibility through list filters', async () => {
    expect(await listIds(cookies.teacher, { courseId: courseX })).toEqual([templates.activeX]);
    expect(await listIds(cookies.teacher, { courseId: courseY })).toEqual([]);
    for (const status of [ContentStatus.DRAFT, ContentStatus.ARCHIVED]) {
      expect(await listIds(cookies.teacher, { status })).toEqual([]);
      expect(await listIds(cookies.teacher, { courseId: courseX, status })).toEqual([]);
    }
  });

  it('shows nothing of course X to teachers without an active assignment on an ACTIVE X delivery', async () => {
    // Peer teacher: assigned only to a course Y delivery.
    expect(await listIds(cookies.peerTeacher)).toEqual([templates.activeY]);
    expect(await listIds(cookies.peerTeacher, { courseId: courseX })).toEqual([]);

    for (const cookie of [
      cookies.peerTeacher,
      cookies.removedTeacher,
      cookies.inactiveDeliveryTeacher,
      cookies.otherSchoolTeacher,
    ]) {
      expectError(
        await get(`/assignment-templates/${templates.activeX}`, cookie),
        404,
        'NOT_FOUND',
      );
    }
    for (const cookie of [
      cookies.removedTeacher,
      cookies.inactiveDeliveryTeacher,
      cookies.otherSchoolTeacher,
    ]) {
      expect(await listIds(cookie)).toEqual([]);
    }
  });

  it('denies teachers every template write with 403', async () => {
    const id = templates.activeX;
    const calls = [
      () =>
        send('post', '/assignment-templates', cookies.teacher).send({
          courseId: courseX,
          title: 'No',
        }),
      () => send('patch', `/assignment-templates/${id}`, cookies.teacher).send({ title: 'No' }),
      () =>
        send('patch', `/assignment-templates/${id}/status`, cookies.teacher).send({
          status: ContentStatus.ARCHIVED,
        }),
      () => send('delete', `/assignment-templates/${id}`, cookies.teacher),
    ];
    for (const call of calls) {
      expectError(await call(), 403, 'PERMISSION_REQUIRED');
    }
  });

  it('lets the teacher copy a template they can see into a delivery of the same course', async () => {
    const response = await send(
      'post',
      `/deliveries/${deliveryX}/assignments/from-template`,
      cookies.teacher,
    )
      .send({ templateId: templates.activeX, title: 'ACC5 copy' })
      .expect(201);
    expect(response.body).toMatchObject({ title: 'ACC5 copy', status: 'DRAFT' });
  });

  // The peer teaches X and Y here, so templateVisibility shows the Y template; only the
  // same-course check in the copy service can refuse it.
  it('refuses to copy a visible template into a delivery of another course', async () => {
    await assignTeacher(deliveryX, peerTeacherId);
    try {
      expectError(
        await send(
          'post',
          `/deliveries/${deliveryX}/assignments/from-template`,
          cookies.peerTeacher,
        ).send({ templateId: templates.activeY }),
        404,
        'NOT_FOUND',
      );
      expect(
        await prisma.assignment.count({ where: { sourceTemplateId: templates.activeY } }),
      ).toBe(0);
    } finally {
      await send('delete', `/deliveries/${deliveryX}/teachers/${peerTeacherId}`).expect(204);
    }
  });

  // Last template test: it removes the peer teacher's only assignment.
  it('takes a course’s templates away when the teacher loses their only assignment for it', async () => {
    expect(await listIds(cookies.peerTeacher)).toEqual([templates.activeY]);

    await send('delete', `/deliveries/${deliveryY}/teachers/${peerTeacherId}`).expect(204);

    expect(await listIds(cookies.peerTeacher)).toEqual([]);
    expectError(
      await get(`/assignment-templates/${templates.activeY}`, cookies.peerTeacher),
      404,
      'NOT_FOUND',
    );
  });

  // -------------------- Class sections --------------------

  it('lets a teacher read only their own school’s class sections', async () => {
    const ownSection = fixture.schoolA.section.id;
    const foreignSection = fixture.schoolB.section.id;

    const list = await get('/class-sections', cookies.teacher, { limit: 100 }).expect(200);
    const ids = (list.body.items as { id: string; schoolId: string }[]).map(({ id }) => id);
    expect(ids).toContain(ownSection);
    expect(ids).not.toContain(foreignSection);

    await get(`/class-sections/${ownSection}`, cookies.teacher).expect(200);
    expectError(await get(`/class-sections/${foreignSection}`, cookies.teacher), 404, 'NOT_FOUND');
    expectError(
      await get('/class-sections', cookies.teacher, { schoolId: fixture.schoolB.school.id }),
      404,
      'NOT_FOUND',
    );
  });

  it('denies teachers class-section create, update and delete with 403', async () => {
    const id = fixture.schoolA.section.id;
    const calls = [
      () =>
        send('post', '/class-sections', cookies.teacher).send({
          className: 'ACC5 Denied',
          schoolId: fixture.schoolA.school.id,
        }),
      () => send('patch', `/class-sections/${id}`, cookies.teacher).send({ className: 'Renamed' }),
      () => send('delete', `/class-sections/${id}`, cookies.teacher),
    ];
    for (const call of calls) {
      expectError(await call(), 403, 'PERMISSION_REQUIRED');
    }
  });
});
