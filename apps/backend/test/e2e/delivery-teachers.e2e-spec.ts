/**
 * HTTP behavior of delivery teacher assignment (assign, remove, list) on a real database.
 * Each test makes its own delivery; role and scope status codes live in the access matrix.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import { DeliveryStatus, UserStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  assignTeacherRow,
  createDeliveryRow,
  createSubscribedCourse,
  createTeacherIn,
  endSubscription,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

describe('Delivery teachers API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let schoolA: string;
  let teacherId: string;

  // The test database is reset per file, so nothing needs teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    fixture = await createTwoSchoolFixture(prisma);
    schoolA = fixture.schoolA.school.id;
    teacherId = fixture.schoolA.teacher.id;
    [adminCookie, teacherCookie] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
    ]);
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function call(
    method: 'get' | 'post' | 'delete',
    path: string,
    cookie = adminCookie,
    body?: object,
  ) {
    const req = request(app.getHttpServer())
      [method](`/api/v1/deliveries${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? req : req.send(body);
  }

  const assign = (deliveryId: string, forTeacherId: string) =>
    call('post', `/${deliveryId}/teachers`, adminCookie, { teacherId: forTeacherId });

  const remove = (deliveryId: string, forTeacherId: string) =>
    call('delete', `/${deliveryId}/teachers/${forTeacherId}`);

  /** A fresh school A delivery under its own current subscription. */
  async function newDelivery(status: DeliveryStatus = DeliveryStatus.ACTIVE) {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolA);
    const deliveryId = await createDeliveryRow(prisma, { schoolId: schoolA, courseId, status });
    return { deliveryId, subscriptionId };
  }

  function activeStints(deliveryId: string) {
    return prisma.deliveryTeacher.findMany({
      where: { deliveryId, removedAt: null },
      select: { teacherId: true },
    });
  }

  // -------------------- Assign --------------------

  it('assigns an ACTIVE same-school teacher, who can then read the delivery', async () => {
    const { deliveryId } = await newDelivery();

    const response = await assign(deliveryId, teacherId);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      teacherId,
      steamxId: fixture.schoolA.teacher.steamxId,
      assignedBy: { id: fixture.admin.id },
      accountStatus: 'ACTIVE',
      removedAt: null,
    });
    expect((await call('get', `/${deliveryId}`, teacherCookie)).status).toBe(200);
  });

  it('returns 404 for a teacher from another school, the same as a missing one', async () => {
    const { deliveryId } = await newDelivery();

    for (const foreignOrMissing of [fixture.schoolB.teacher.id, randomUUID()]) {
      expectError(await assign(deliveryId, foreignOrMissing), 404, 'NOT_FOUND');
    }
    expect(await activeStints(deliveryId)).toEqual([]);
  });

  it.each([
    ['an INACTIVE teacher', UserStatus.INACTIVE, DeliveryStatus.ACTIVE, 'TEACHER_NOT_ACTIVE'],
    ['an INACTIVE delivery', UserStatus.ACTIVE, DeliveryStatus.INACTIVE, 'DELIVERY_NOT_ACTIVE'],
  ])('rejects assigning to %s with 409', async (_case, teacherStatus, deliveryStatus, code) => {
    const { deliveryId } = await newDelivery(deliveryStatus);
    const teacher = await createTeacherIn(prisma, schoolA, teacherStatus);

    expectError(await assign(deliveryId, teacher.id), 409, code);
    expect(await activeStints(deliveryId)).toEqual([]);
  });

  it('assigns a teacher after the subscription has ended', async () => {
    // Staffing needs only an ACTIVE delivery; see docs/entitlements.md.
    const { deliveryId, subscriptionId } = await newDelivery();
    await endSubscription(prisma, subscriptionId);

    expect((await assign(deliveryId, teacherId)).status).toBe(201);
  });

  it('creates one active stint when the same assign is sent twice at once', async () => {
    const { deliveryId } = await newDelivery();

    const responses = await Promise.all([
      assign(deliveryId, teacherId),
      assign(deliveryId, teacherId),
    ]);

    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
    expectError(
      responses.find(({ status }) => status === 409)!,
      409,
      'TEACHER_ALREADY_ASSIGNED',
    );
    expect(await activeStints(deliveryId)).toEqual([{ teacherId }]);
  });

  // -------------------- Remove --------------------

  it("ends only that teacher's stint, records who removed it, and takes away their access", async () => {
    const { deliveryId } = await newDelivery();
    const peer = await createTeacherIn(prisma, schoolA);
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId });
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId: peer.id });

    expect((await remove(deliveryId, teacherId)).status).toBe(204);

    expect(await activeStints(deliveryId)).toEqual([{ teacherId: peer.id }]);
    expect(
      await prisma.deliveryTeacher.findFirstOrThrow({ where: { deliveryId, teacherId } }),
    ).toMatchObject({ removedAt: expect.any(Date), removedById: fixture.admin.id });
    expectError(await call('get', `/${deliveryId}`, teacherCookie), 404, 'NOT_FOUND');
  });

  it('removes a teacher from an INACTIVE delivery', async () => {
    const { deliveryId } = await newDelivery(DeliveryStatus.INACTIVE);
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId });

    expect((await remove(deliveryId, teacherId)).status).toBe(204);
    expect(await activeStints(deliveryId)).toEqual([]);
  });

  it.each([
    ['was never assigned', false],
    ['was already removed', true],
  ])('returns 404 TEACHER_NOT_ASSIGNED when the teacher %s', async (_case, hadStint) => {
    const { deliveryId } = await newDelivery();
    if (hadStint) {
      await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId, removed: true });
    }

    expectError(await remove(deliveryId, teacherId), 404, 'TEACHER_NOT_ASSIGNED');
  });

  // -------------------- List --------------------

  it('keeps an INACTIVE teacher in the list and reports their account status', async () => {
    const { deliveryId } = await newDelivery();
    const inactive = await createTeacherIn(prisma, schoolA, UserStatus.INACTIVE);
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId });
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId: inactive.id });

    const response = await call('get', `/${deliveryId}/teachers`);
    const statusById = Object.fromEntries(
      (response.body.items as { teacherId: string; accountStatus: string }[]).map((item) => [
        item.teacherId,
        item.accountStatus,
      ]),
    );

    expect(statusById).toEqual({ [teacherId]: 'ACTIVE', [inactive.id]: 'INACTIVE' });
  });

  it('lists active stints by default and adds removed ones with includeRemoved=true', async () => {
    const { deliveryId } = await newDelivery();
    const peer = await createTeacherIn(prisma, schoolA);
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId, removed: true });
    await assignTeacherRow(prisma, { schoolId: schoolA, deliveryId, teacherId: peer.id });
    const listed = async (query: string) =>
      ((await call('get', `/${deliveryId}/teachers${query}`)).body.items as { teacherId: string }[])
        .map((item) => item.teacherId)
        .sort();

    expect(await listed('')).toEqual([peer.id]);
    expect(await listed('?includeRemoved=true')).toEqual([peer.id, teacherId].sort());
  });

  it.each([
    ['POST', 'post', { teacherId: randomUUID() }],
    ['GET', 'get', undefined],
  ] as const)(
    '%s /deliveries/:id/teachers returns 404 for an unknown delivery',
    async (_m, method, body) => {
      expectError(
        await call(method, `/${randomUUID()}/teachers`, adminCookie, body),
        404,
        'NOT_FOUND',
      );
    },
  );
});
