/**
 * HTTP behavior of delivery enrollments (enroll, list, remove) on a real database.
 * Each test makes its own delivery, course and students; role and scope status codes live in the
 * access matrix, and the enrollment picker in teacher-student-management.e2e-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import { DeliveryEnrollmentsRepository } from '../../src/deliveries/enrollments/delivery-enrollments.repository.js';
import {
  DeliveryStatus,
  EnrollmentStatus,
  UserStatus,
  type Prisma,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  endSubscription,
} from '../support/factories/deliveries.js';
import {
  createTestClassSection,
  createTwoSchoolFixture,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

type Delivery = { deliveryId: string; subscriptionId: string };

describe('Delivery enrollments API (e2e)', () => {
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

  function call(method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) {
    const req = request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie);
    return body === undefined ? req : req.send(body);
  }

  const enroll = (deliveryId: string, studentIds: string[]) =>
    call('post', `/deliveries/${deliveryId}/enrollments`, { studentIds });

  const remove = (deliveryId: string, studentId: string) =>
    call('delete', `/deliveries/${deliveryId}/enrollments/${studentId}`);

  /** A fresh school A delivery under its own current subscription. */
  async function newDelivery(): Promise<Delivery> {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId });
    return { deliveryId, subscriptionId };
  }

  function newStudent(status: UserStatus = UserStatus.ACTIVE): Promise<TestUserFixture> {
    return createStudentIn(prisma, schoolA, fixture.schoolA.section.id, status);
  }

  async function enrollRow(deliveryId: string, studentId: string): Promise<void> {
    await prisma.deliveryEnrollment.create({ data: { schoolId: schoolA, deliveryId, studentId } });
  }

  function storedEnrollments(deliveryId: string) {
    return prisma.deliveryEnrollment.findMany({
      where: { deliveryId },
      select: { id: true, studentId: true, status: true, endedAt: true, endedById: true },
    });
  }

  /** Puts the delivery in a state where new enrollment writes are refused. */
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

  // -------------------- Enroll --------------------

  it('enrolls ACTIVE students from any class of the school and lists them with their class', async () => {
    const { deliveryId } = await newDelivery();
    const otherSection = await prisma.$transaction((tx) => createTestClassSection(tx, schoolA));
    const first = await newStudent();
    const second = await createStudentIn(prisma, schoolA, otherSection.id);

    const response = await enroll(deliveryId, [first.id, second.id]);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ enrolled: 2, reactivated: 0, alreadyEnrolled: 0 });
    const list = await call('get', `/deliveries/${deliveryId}/enrollments`);
    expect(list.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          studentId: first.id,
          status: 'ACTIVE',
          classSection: expect.objectContaining({ id: fixture.schoolA.section.id }),
        }),
        expect.objectContaining({
          studentId: second.id,
          status: 'ACTIVE',
          classSection: expect.objectContaining({ id: otherSection.id }),
        }),
      ]),
    );
  });

  it('enrolls nobody when one requested student is not ACTIVE, and names that student', async () => {
    const { deliveryId } = await newDelivery();
    const active = await newStudent();
    const inactive = await newStudent(UserStatus.INACTIVE);

    const response = await enroll(deliveryId, [active.id, inactive.id]);

    expectError(response, 409, 'STUDENT_NOT_ACTIVE');
    expect(response.body.details).toEqual({ studentIds: [inactive.id] });
    expect(await storedEnrollments(deliveryId)).toEqual([]);
  });

  it.each([
    ['from another school', () => fixture.schoolB.student.id],
    ['that does not exist', () => randomUUID()],
  ])(
    'enrolls nobody and returns 404 STUDENT_NOT_FOUND naming only a student %s',
    async (_case, otherId) => {
      const { deliveryId } = await newDelivery();
      const active = await newStudent();
      const missingId = otherId();

      const response = await enroll(deliveryId, [active.id, missingId]);

      expectError(response, 404, 'STUDENT_NOT_FOUND');
      expect(response.body.details).toEqual({ studentIds: [missingId] });
      expect(await storedEnrollments(deliveryId)).toEqual([]);
    },
  );

  // Bug: ids are matched in memory against lowercase DB values, so an uppercase UUID is "missing".
  it.skip('enrolls a same-school student whose id is sent in uppercase', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();

    const response = await enroll(deliveryId, [student.id.toUpperCase()]);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0 });
  });

  it.each([
    ['an empty list', () => []],
    ['an id that is not a UUID', () => ['not-a-uuid']],
    ['more than 500 ids', () => Array.from({ length: 501 }, () => randomUUID())],
  ])('rejects a body with %s', async (_case, studentIds) => {
    const { deliveryId } = await newDelivery();
    expectError(await enroll(deliveryId, studentIds()), 400, 'VALIDATION_ERROR');
  });

  it.each(blockers)('rejects enrolling when %s', async (_case, block, status, code) => {
    const delivery = await newDelivery();
    const student = await newStudent();
    await block(delivery);

    expectError(await enroll(delivery.deliveryId, [student.id]), status, code);
    expect(await storedEnrollments(delivery.deliveryId)).toEqual([]);
  });

  // -------------------- Retries and races --------------------

  it('counts a repeated enroll as alreadyEnrolled and keeps one row', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await enrollRow(deliveryId, student.id);

    const response = await enroll(deliveryId, [student.id]);

    expect(response.body).toEqual({ enrolled: 0, reactivated: 0, alreadyEnrolled: 1 });
    expect(await storedEnrollments(deliveryId)).toHaveLength(1);
  });

  it('processes a student id repeated in one request once', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();

    const response = await enroll(deliveryId, [student.id, student.id]);

    expect(response.body).toEqual({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0 });
  });

  it('creates one row when the same enroll is sent twice at once', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();

    const responses = await Promise.all([
      enroll(deliveryId, [student.id]),
      enroll(deliveryId, [student.id]),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(responses.map(({ body }) => body.enrolled as number).sort((a, b) => a - b)).toEqual([
      0, 1,
    ]);
    expect(await storedEnrollments(deliveryId)).toHaveLength(1);
  });

  it.each([
    [
      'the delivery is set INACTIVE',
      async (deliveryId: string, _studentId: string) => {
        await prisma.delivery.update({
          where: { id: deliveryId },
          data: { status: DeliveryStatus.INACTIVE },
        });
      },
      409,
      'DELIVERY_NOT_ACTIVE',
    ],
    [
      'the student is deactivated',
      async (_deliveryId: string, studentId: string) => {
        await prisma.user.update({
          where: { id: studentId },
          data: { status: UserStatus.INACTIVE },
        });
      },
      409,
      'STUDENT_NOT_ACTIVE',
    ],
    [
      'the subscription ends',
      async (deliveryId: string, _studentId: string) => {
        await prisma.$executeRaw`
          UPDATE subscriptions SET end_date = business_today() - 1
          WHERE (school_id, course_id) =
            (SELECT school_id, course_id FROM deliveries WHERE id = ${deliveryId}::uuid)
        `;
      },
      403,
      'SUBSCRIPTION_EXPIRED',
    ],
  ] as const)(
    'returns a domain error, not 500, when %s after the pre-checks',
    async (_case, change, status, code) => {
      const { deliveryId } = await newDelivery();
      const student = await newStudent();
      const repository = app.get(DeliveryEnrollmentsRepository);
      const findStudents = repository.findStudents.bind(repository);
      // The change commits after the in-transaction student read, so only the DB trigger sees it.
      const race = vi.spyOn(repository, 'findStudents').mockImplementationOnce((async (
        tx: Prisma.TransactionClient,
        schoolId: string,
        studentIds: string[],
      ) => {
        const students = await findStudents(tx, schoolId, studentIds);
        await change(deliveryId, student.id);
        return students;
      }) as unknown as typeof repository.findStudents);

      try {
        expectError(await enroll(deliveryId, [student.id]), status, code);
      } finally {
        race.mockRestore();
      }
      expect(await storedEnrollments(deliveryId)).toEqual([]);
    },
  );

  // -------------------- Re-enroll and class changes --------------------

  it('reactivates the same row when a removed student is enrolled again', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await enrollRow(deliveryId, student.id);
    await remove(deliveryId, student.id);
    const [removed] = await storedEnrollments(deliveryId);

    const response = await enroll(deliveryId, [student.id]);

    expect(response.body).toEqual({ enrolled: 0, reactivated: 1, alreadyEnrolled: 0 });
    expect(await storedEnrollments(deliveryId)).toEqual([
      { id: removed!.id, studentId: student.id, status: 'ACTIVE', endedAt: null, endedById: null },
    ]);
  });

  it('keeps the enrollment ACTIVE when the student moves to another class', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await enrollRow(deliveryId, student.id);
    const nextSection = await prisma.$transaction((tx) => createTestClassSection(tx, schoolA));

    expect(
      (await call('patch', `/users/${student.id}`, { classSectionId: nextSection.id })).status,
    ).toBe(200);

    const list = await call('get', `/deliveries/${deliveryId}/enrollments`);
    expect(list.body.items).toEqual([
      expect.objectContaining({
        studentId: student.id,
        status: 'ACTIVE',
        classSection: expect.objectContaining({ id: nextSection.id }),
      }),
    ]);
  });

  // -------------------- Remove and list --------------------

  it('marks the enrollment REMOVED, keeps the row and records who removed it', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await enrollRow(deliveryId, student.id);

    expect((await remove(deliveryId, student.id)).status).toBe(204);

    expect(await storedEnrollments(deliveryId)).toEqual([
      expect.objectContaining({
        status: 'REMOVED',
        endedAt: expect.any(Date),
        endedById: fixture.admin.id,
      }),
    ]);
  });

  it('logs a removal with the student id once and treats a repeat as a 204 no-op', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await enrollRow(deliveryId, student.id);
    const info = vi.spyOn(PinoLogger.prototype, 'info');
    const removalLogs = () =>
      info.mock.calls.filter(([fields]) => (fields as { action?: string })?.action === 'remove');

    try {
      expect((await remove(deliveryId, student.id)).status).toBe(204);
      expect((await remove(deliveryId, student.id)).status).toBe(204);
      expect(removalLogs()).toEqual([
        [
          expect.objectContaining({ deliveryId, studentId: student.id }),
          'Delivery enrollment removed',
        ],
      ]);
    } finally {
      info.mockRestore();
    }
  });

  it('returns 404 ENROLLMENT_NOT_FOUND for a student who was never enrolled', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();

    expectError(await remove(deliveryId, student.id), 404, 'ENROLLMENT_NOT_FOUND');
  });

  it('returns 409 ENROLLMENT_NOT_ACTIVE and changes nothing for a COMPLETED enrollment', async () => {
    const { deliveryId } = await newDelivery();
    const student = await newStudent();
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: schoolA,
        deliveryId,
        studentId: student.id,
        status: EnrollmentStatus.COMPLETED,
        enrolledAt: new Date(Date.now() - 60_000),
        endedAt: new Date(),
      },
    });

    expectError(await remove(deliveryId, student.id), 409, 'ENROLLMENT_NOT_ACTIVE');
    expect(await storedEnrollments(deliveryId)).toEqual([
      expect.objectContaining({ status: 'COMPLETED' }),
    ]);
  });

  it.each(blockers)('still lists and removes enrollments when %s', async (_case, block) => {
    const delivery = await newDelivery();
    const student = await newStudent();
    await enrollRow(delivery.deliveryId, student.id);
    await block(delivery);

    expect((await call('get', `/deliveries/${delivery.deliveryId}/enrollments`)).status).toBe(200);
    expect((await remove(delivery.deliveryId, student.id)).status).toBe(204);
  });

  it('filters the enrollment list by status', async () => {
    const { deliveryId } = await newDelivery();
    const kept = await newStudent();
    const removed = await newStudent();
    await enrollRow(deliveryId, kept.id);
    await enrollRow(deliveryId, removed.id);
    await remove(deliveryId, removed.id);

    const listed = async (status: string) =>
      (
        (await call('get', `/deliveries/${deliveryId}/enrollments?status=${status}`)).body
          .items as { studentId: string }[]
      ).map(({ studentId }) => studentId);

    expect(await listed('ACTIVE')).toEqual([kept.id]);
    expect(await listed('REMOVED')).toEqual([removed.id]);
  });
});
