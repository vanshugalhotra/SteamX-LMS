/**
 * ACC-4: teacher student creation, password reset and enrollment picker, with seeded grants only.
 * Proves that creating never enrolls, that the picker (enrollable students) and reset-password
 * (managed students) are separate scopes, and that admin-only user routes stay closed to teachers.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  ContentStatus,
  DeliveryStatus,
  UserStatus,
  UserType,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestStudent,
  createTestTeacher,
  createTestUser,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';

const NEW_PASSWORD = 'Teacher reset password 2026!';
const PICKER_FIELDS = ['classSection', 'id', 'name', 'previousEnrollment', 'steamxId'];

describe('Teacher student management (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let passwordHash: string;
  let courseId: string;
  let deliveryId: string;
  let otherDeliveryId: string;
  let peerTeacher: TestUserFixture;
  let removedTeacher: TestUserFixture;
  const cookies = {} as Record<
    'admin' | 'teacher' | 'peerTeacher' | 'removedTeacher' | 'otherSchoolTeacher' | 'student',
    string
  >;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    fixture = await createTwoSchoolFixture(prisma);
    passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const schoolId = fixture.schoolA.school.id;

    [peerTeacher, removedTeacher] = await prisma.$transaction(async (tx) => [
      await createTestTeacher(tx, schoolId, passwordHash, 'ACC4 Peer Teacher'),
      await createTestTeacher(tx, schoolId, passwordHash, 'ACC4 Removed Teacher'),
    ]);
    createdUserIds.push(peerTeacher.id, removedTeacher.id);

    courseId = (
      await prisma.course.create({
        data: { title: `ACC4 ${randomUUID()}`, status: ContentStatus.ACTIVE },
        select: { id: true },
      })
    ).id;
    await prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 10,
      },
    });
    const createDelivery = async (label: string) =>
      (
        await prisma.delivery.create({
          data: {
            schoolId,
            courseId,
            label,
            academicYear: '2700-01',
            status: DeliveryStatus.ACTIVE,
          },
          select: { id: true },
        })
      ).id;
    deliveryId = await createDelivery('ACC4 main');
    otherDeliveryId = await createDelivery('ACC4 other');

    const logins = {
      admin: fixture.admin,
      teacher: fixture.schoolA.teacher,
      peerTeacher,
      removedTeacher,
      otherSchoolTeacher: fixture.schoolB.teacher,
      student: fixture.schoolA.student,
    };
    for (const [key, user] of Object.entries(logins)) {
      cookies[key as keyof typeof cookies] = await loginAsCookie(app, user);
    }

    await assignTeacher(deliveryId, fixture.schoolA.teacher.id).expect(201);
    await assignTeacher(otherDeliveryId, peerTeacher.id).expect(201);
    await assignTeacher(deliveryId, removedTeacher.id).expect(201);
    await request(app.getHttpServer())
      .delete(`/api/v1/deliveries/${deliveryId}/teachers/${removedTeacher.id}`)
      .set('Origin', origin)
      .set('Cookie', cookies.admin)
      .expect(204);
  });

  afterAll(async () => {
    if (fixture) {
      const schoolIds = [fixture.schoolA.school.id, fixture.schoolB.school.id];
      await prisma.$transaction(async (tx) => {
        await tx.deliveryEnrollment.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.delivery.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.subscription.deleteMany({ where: { courseId } });
        await tx.course.deleteMany({ where: { id: courseId } });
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

  // -------------------- Request helpers --------------------

  function send(method: 'post' | 'patch' | 'delete', path: string, cookie: string) {
    return request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  function get(path: string, cookie: string, query: Record<string, string | number> = {}) {
    return request(app.getHttpServer()).get(`/api/v1${path}`).set('Cookie', cookie).query(query);
  }

  function assignTeacher(id: string, teacherId: string) {
    return send('post', `/deliveries/${id}/teachers`, cookies.admin).send({ teacherId });
  }

  function createStudent(cookie: string, body: Record<string, unknown> = {}) {
    return send('post', '/users/students', cookie).send({
      name: `ACC4 Student ${randomUUID().slice(0, 8)}`,
      password: TENANCY_TEST_PASSWORD,
      classSectionId: fixture.schoolA.section.id,
      ...body,
    });
  }

  function picker(cookie: string, q: string, id = deliveryId, extra = {}) {
    return get(`/deliveries/${id}/enrollable-students`, cookie, { q, ...extra });
  }

  function resetPassword(cookie: string, userId: string) {
    return send('post', `/users/${userId}/reset-password`, cookie).send({
      newPassword: NEW_PASSWORD,
    });
  }

  function enroll(cookie: string, studentIds: string[], id = deliveryId) {
    return send('post', `/deliveries/${id}/enrollments`, cookie).send({ studentIds });
  }

  async function pickerIds(cookie: string, search: string): Promise<string[]> {
    const response = await picker(cookie, search).expect(200);
    return (response.body.items as { id: string }[]).map(({ id }) => id);
  }

  async function seedStudent(name: string, schoolKey: 'schoolA' | 'schoolB' = 'schoolA') {
    const group = fixture[schoolKey];
    const student = await prisma.$transaction((tx) =>
      createTestStudent(tx, group.school.id, group.section.id, passwordHash, name),
    );
    createdUserIds.push(student.id);
    return student;
  }

  // -------------------- POST /users/students --------------------

  it('lets a teacher create a student in their own school without enrolling them', async () => {
    const withoutSchool = await createStudent(cookies.teacher).expect(201);
    createdUserIds.push(withoutSchool.body.id);
    const withOwnSchool = await createStudent(cookies.teacher, {
      schoolId: fixture.schoolA.school.id,
    }).expect(201);
    createdUserIds.push(withOwnSchool.body.id);

    for (const created of [withoutSchool.body, withOwnSchool.body]) {
      expect(created).toMatchObject({
        userType: UserType.STUDENT,
        schoolId: fixture.schoolA.school.id,
      });
    }
    expect(
      await prisma.deliveryEnrollment.count({
        where: { studentId: { in: [withoutSchool.body.id, withOwnSchool.body.id] } },
      }),
    ).toBe(0);
  });

  it('returns 404 when a teacher targets another school by schoolId or classSectionId', async () => {
    expectError(
      await createStudent(cookies.teacher, { schoolId: fixture.schoolB.school.id }),
      404,
      'NOT_FOUND',
    );
    expectError(
      await createStudent(cookies.teacher, { classSectionId: fixture.schoolB.section.id }),
      404,
      'NOT_FOUND',
    );
    expectError(
      await createStudent(cookies.otherSchoolTeacher, { schoolId: fixture.schoolA.school.id }),
      404,
      'NOT_FOUND',
    );
    expectError(await createStudent(cookies.student), 403, 'PERMISSION_REQUIRED');
  });

  // -------------------- Create -> picker -> enroll -> reset --------------------

  it('moves a new student from picker-only to resettable through enrollment, and back on removal', async () => {
    const name = `ACC4 Flow ${randomUUID().slice(0, 8)}`;
    const created = await createStudent(cookies.teacher, { name }).expect(201);
    const studentId = created.body.id as string;
    createdUserIds.push(studentId);

    // Unenrolled: findable in the picker, but not a managed student.
    expect(await pickerIds(cookies.teacher, name)).toEqual([studentId]);
    expectError(await resetPassword(cookies.teacher, studentId), 404, 'NOT_FOUND');

    // Enrolling through the existing route makes the student resettable.
    expect((await enroll(cookies.teacher, [studentId]).expect(200)).body).toEqual({
      enrolled: 1,
      reactivated: 0,
      alreadyEnrolled: 0,
    });
    const before = new Date(Date.now() - 1000);
    await resetPassword(cookies.teacher, studentId).expect(204);
    const reset = await prisma.user.findUniqueOrThrow({
      where: { id: studentId },
      select: { mustChangePassword: true, passwordChangedAt: true },
    });
    expect(reset.mustChangePassword).toBe(true);
    expect(reset.passwordChangedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
    // Actively enrolled students drop out of this delivery's picker.
    expect(await pickerIds(cookies.teacher, name)).toEqual([]);

    // REMOVED enrollment: out of reset scope, back in the picker.
    await send(
      'delete',
      `/deliveries/${deliveryId}/enrollments/${studentId}`,
      cookies.teacher,
    ).expect(204);
    expectError(await resetPassword(cookies.teacher, studentId), 404, 'NOT_FOUND');
    expect(await pickerIds(cookies.teacher, name)).toEqual([studentId]);
  });

  it('keeps the self-reset rejection for teachers', async () => {
    expectError(
      await resetPassword(cookies.teacher, fixture.schoolA.teacher.id),
      400,
      'CANNOT_RESET_OWN_PASSWORD',
    );
  });

  // -------------------- Actor matrix: picker and reset --------------------

  it('allows only the assigned teacher and admin; others get 404, students 403', async () => {
    const name = `ACC4 Matrix ${randomUUID().slice(0, 8)}`;
    const target = await seedStudent(name);
    const unenrolled = await seedStudent(`${name} Unenrolled`);
    await enroll(cookies.admin, [target.id]).expect(200);

    await resetPassword(cookies.teacher, target.id).expect(204);
    await resetPassword(cookies.admin, target.id).expect(204);
    expect(await pickerIds(cookies.teacher, name)).toEqual([unenrolled.id]);
    expect(await pickerIds(cookies.admin, name)).toEqual([unenrolled.id]);

    for (const cookie of [
      cookies.peerTeacher,
      cookies.removedTeacher,
      cookies.otherSchoolTeacher,
    ]) {
      expectError(await picker(cookie, name), 404, 'NOT_FOUND');
      expectError(await resetPassword(cookie, target.id), 404, 'NOT_FOUND');
    }
    expectError(await picker(cookies.student, name), 403, 'PERMISSION_REQUIRED');
    expectError(await resetPassword(cookies.student, target.id), 403, 'PERMISSION_REQUIRED');
    expectError(
      await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${deliveryId}/enrollable-students`)
        .query({ q: name }),
      401,
      'AUTHENTICATION_FAILED',
    );
  });

  // -------------------- Picker shape and scope --------------------

  it('returns only ACTIVE same-school students, with only the allowed fields', async () => {
    const token = `ACC4Scope${randomUUID().slice(0, 8)}`;
    const active = await seedStudent(`${token} Active`);
    const inactive = await seedStudent(`${token} Inactive`);
    await prisma.user.update({ where: { id: inactive.id }, data: { status: UserStatus.INACTIVE } });
    await seedStudent(`${token} Other School`, 'schoolB');
    const [teacher, admin] = await prisma.$transaction(async (tx) => [
      await createTestTeacher(tx, fixture.schoolA.school.id, passwordHash, `${token} Teacher`),
      await createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: `${token} Admin`,
        passwordHash,
      }),
    ]);
    createdUserIds.push(teacher.id, admin.id);

    for (const cookie of [cookies.teacher, cookies.admin]) {
      const response = await picker(cookie, token.toLowerCase()).expect(200);
      expect(response.body).toMatchObject({ page: 1, limit: 20, total: 1 });
      expect(response.body.items).toEqual([
        {
          id: active.id,
          name: `${token} Active`,
          steamxId: active.steamxId,
          classSection: {
            id: fixture.schoolA.section.id,
            className: fixture.schoolA.section.className,
            sectionName: fixture.schoolA.section.sectionName,
          },
          previousEnrollment: null,
        },
      ]);
      expect(Object.keys(response.body.items[0]).sort()).toEqual(PICKER_FIELDS);
    }
    // Search also matches SteamX ID.
    expect(await pickerIds(cookies.teacher, active.steamxId)).toEqual([active.id]);
  });

  it('marks a student removed from this delivery, but not one removed from another', async () => {
    const name = `ACC4 Earlier ${randomUUID().slice(0, 8)}`;
    const removedHere = await seedStudent(`${name} Here`);
    const removedElsewhere = await seedStudent(`${name} Elsewhere`);
    for (const [id, student] of [
      [deliveryId, removedHere],
      [otherDeliveryId, removedElsewhere],
    ] as const) {
      await enroll(cookies.admin, [student.id], id).expect(200);
      await send('delete', `/deliveries/${id}/enrollments/${student.id}`, cookies.admin).expect(
        204,
      );
    }

    const response = await picker(cookies.teacher, name).expect(200);

    // Name order: "Elsewhere" before "Here".
    expect(
      (response.body.items as { id: string; previousEnrollment: string | null }[]).map((item) => [
        item.id,
        item.previousEnrollment,
      ]),
    ).toEqual([
      [removedElsewhere.id, null],
      [removedHere.id, 'REMOVED'],
    ]);
  });

  it('lists every enrollable student when q is omitted', async () => {
    const unenrolled = await seedStudent(`ACC4 Browse ${randomUUID().slice(0, 8)}`);
    const enrolled = await seedStudent(`ACC4 Browse ${randomUUID().slice(0, 8)}`);
    const otherSchool = await seedStudent(`ACC4 Browse ${randomUUID().slice(0, 8)}`, 'schoolB');
    await enroll(cookies.teacher, [enrolled.id]).expect(200);

    for (const cookie of [cookies.teacher, cookies.admin]) {
      const response = await get(`/deliveries/${deliveryId}/enrollable-students`, cookie, {
        limit: 100,
      }).expect(200);
      const items = response.body.items as Record<string, unknown>[];
      const ids = items.map(({ id }) => id);

      expect(response.body.total).toBe(items.length);
      expect(ids).toContain(unenrolled.id);
      expect(ids).toContain(fixture.schoolA.student.id);
      expect(ids).not.toContain(enrolled.id);
      expect(ids).not.toContain(otherSchool.id);
      expect(ids).not.toContain(fixture.schoolA.teacher.id);
      for (const item of items) {
        expect(Object.keys(item).sort()).toEqual(PICKER_FIELDS);
      }
    }
  });

  it('accepts a one-character search and validates search length and page size', async () => {
    await picker(cookies.teacher, 'a').expect(200);
    expectError(await picker(cookies.teacher, 'a'.repeat(101)), 400, 'VALIDATION_ERROR');
    expectError(
      await picker(cookies.teacher, 'ACC4', deliveryId, { limit: 101 }),
      400,
      'VALIDATION_ERROR',
    );
  });

  // -------------------- Teacher student list --------------------

  it('gives teachers student id, name, SteamX ID and class section through the enrollment list', async () => {
    const student = await seedStudent(`ACC4 Listed ${randomUUID().slice(0, 8)}`);
    await enroll(cookies.teacher, [student.id]).expect(200);

    const response = await get(`/deliveries/${deliveryId}/enrollments`, cookies.teacher, {
      status: 'ACTIVE',
      limit: 100,
    }).expect(200);
    expect(response.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          studentId: student.id,
          name: expect.stringContaining('ACC4 Listed'),
          steamxId: student.steamxId,
          classSection: expect.objectContaining({ id: fixture.schoolA.section.id }),
        }),
      ]),
    );
  });

  // -------------------- Admin-only user routes --------------------

  it('denies teachers every admin-only user route at the guard', async () => {
    const target = fixture.schoolA.student.id;
    const calls = [
      () => get('/users', cookies.teacher),
      () => get(`/users/${target}`, cookies.teacher),
      () =>
        send('post', '/users/teachers', cookies.teacher).send({
          name: 'ACC4 Denied Teacher',
          password: TENANCY_TEST_PASSWORD,
          schoolId: fixture.schoolA.school.id,
        }),
      () =>
        send('post', '/users/admins', cookies.teacher).send({
          name: 'ACC4 Denied Admin',
          steamxId: 'ACC4DENIED',
          password: TENANCY_TEST_PASSWORD,
        }),
      () => send('patch', `/users/${target}`, cookies.teacher).send({ name: 'Renamed' }),
      () =>
        send('patch', `/users/${target}/status`, cookies.teacher).send({
          status: UserStatus.INACTIVE,
        }),
      () =>
        send('patch', `/users/${target}/steamx-id`, cookies.teacher).send({
          steamxId: fixture.schoolA.student.steamxId,
        }),
      () => send('delete', `/users/${target}`, cookies.teacher),
    ];
    for (const call of calls) {
      expectError(await call(), 403, 'PERMISSION_REQUIRED');
    }
  });
});
