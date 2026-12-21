/**
 * POST /users/{admins,teachers,students}: account + profile creation, client-id idempotency,
 * school/section scoping and the validation that must agree with DB constraints.
 * Role gating lives in the access matrix; teacher-created students in teacher-student-management.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { SchoolStatus, UserType } from '../../../src/generated/prisma/client.js';
import { SteamxIdService } from '../../../src/users/steamx-id/steamx-id.service.js';
import {
  TENANCY_TEST_PASSWORD,
  createTestClassSection,
  createTestSchool,
} from '../../support/factories/fixtures.js';
import { expectError } from '../../support/expect-error.js';
import {
  createStudentBody,
  createTeacherBody,
  startUsersE2e,
  type UsersE2eContext,
} from '../../support/users-e2e.js';

const ADMIN_PASSWORD = 'New admin password 2026!';

function uniqueSuffix(): string {
  return randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
}

describe('User creation endpoints (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterAll(async () => ctx?.close());

  it('creates a teacher with a school-prefixed SteamX ID, normalized fields and a stored profile', async () => {
    const teacher = await ctx.newTeacher({
      name: '  Ada Lovelace  ',
      email: '  ADA@EXAMPLE.COM ',
      primaryAssignment: '  Mathematics  ',
    });

    expect(teacher).toMatchObject({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      userType: UserType.SCHOOL_STAFF,
      schoolId: ctx.fixture.schoolA.school.id,
      mustChangePassword: true,
      profile: { primaryAssignment: 'Mathematics' },
    });
    expect(teacher.steamxId).toMatch(
      new RegExp(`^${ctx.fixture.schoolA.school.code}-[A-Z]{4,8}[0-9]{3}$`),
    );
    await expect(
      ctx.prisma.teacherProfile.findUnique({ where: { userId: teacher.id } }),
    ).resolves.toMatchObject({ schoolId: ctx.fixture.schoolA.school.id });
  });

  it('creates a student with a profile in the chosen class section', async () => {
    const student = await ctx.newStudent({ guardianName: '  Parent Example  ' });

    expect(student).toMatchObject({
      userType: UserType.STUDENT,
      email: null,
      mustChangePassword: true,
      profile: { guardianName: 'Parent Example', classSectionId: ctx.fixture.schoolA.section.id },
    });
    await expect(
      ctx.prisma.studentProfile.findUnique({ where: { userId: student.id } }),
    ).resolves.toMatchObject({
      schoolId: ctx.fixture.schoolA.school.id,
      classSectionId: ctx.fixture.schoolA.section.id,
    });
  });

  it('lets a new account log in with its initial password and requires a password change', async () => {
    const teacher = await ctx.newTeacher();

    const login = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId: teacher.steamxId, password: TENANCY_TEST_PASSWORD })
      .expect(200);
    expect(login.body.mustChangePassword).toBe(true);
  });

  it('creates a platform admin with the normalized supplied SteamX ID and no school or profile', async () => {
    const suffix = uniqueSuffix();
    const response = await ctx
      .createAdmin(await ctx.adminCookie(), {
        steamxId: ` admin_${suffix.toLowerCase()} `,
        name: 'New Platform Admin',
        password: ADMIN_PASSWORD,
      })
      .expect(201);
    ctx.trackUser(response.body);

    expect(response.body).toMatchObject({
      steamxId: `ADMIN_${suffix}`,
      userType: UserType.PLATFORM_STAFF,
      schoolId: null,
      profile: null,
      mustChangePassword: true,
    });
  });

  it.each([
    ['an existing SteamX ID', 'steamxId', 'STEAMX_ID_TAKEN'],
    ['an existing email', 'email', 'EMAIL_TAKEN'],
    ['an existing client id', 'id', 'DUPLICATE_REQUEST'],
  ] as const)('rejects a platform admin with %s', async (_case, reused, code) => {
    const cookie = await ctx.adminCookie();
    const body = (suffix: string) => ({
      id: randomUUID(),
      steamxId: `ADMIN_${suffix}`,
      email: `admin-${suffix.toLowerCase()}@example.test`,
      name: 'Conflict Admin',
      password: ADMIN_PASSWORD,
    });
    const original = body(uniqueSuffix());
    ctx.trackUser((await ctx.createAdmin(cookie, original).expect(201)).body);

    const retry = { ...body(uniqueSuffix()), [reused]: original[reused] };
    expectError(await ctx.createAdmin(cookie, retry), 409, code);
  });

  it('creates exactly one teacher when the same client id is submitted twice at once', async () => {
    const cookie = await ctx.adminCookie();
    const id = randomUUID();
    const name = `Double Submit ${uniqueSuffix()}`;
    const body = createTeacherBody(ctx.fixture.schoolA.school.id, name, { id });

    const responses = await Promise.all([
      ctx.createTeacher(cookie, body),
      ctx.createTeacher(cookie, body),
    ]);
    ctx.createdUserIds.push(id);

    expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body.code).toBe(
      'DUPLICATE_REQUEST',
    );
    await expect(ctx.prisma.user.count({ where: { name } })).resolves.toBe(1);
  });

  it.each([
    ['teacher in the same school', 'teacher', 'schoolA'],
    ['teacher in another school', 'teacher', 'schoolB'],
    ['student in the same school', 'student', 'schoolA'],
  ] as const)(
    'rejects a retried client id for a %s and leaves the existing user unchanged',
    async (_case, kind, schoolKey) => {
      const cookie = await ctx.adminCookie();
      const id = randomUUID();
      const existing =
        kind === 'teacher'
          ? await ctx.newTeacher({ id, name: 'Original Owner' })
          : await ctx.newStudent({ id, name: 'Original Owner' });
      const school = ctx.fixture[schoolKey];

      const retry =
        kind === 'teacher'
          ? ctx.createTeacher(cookie, createTeacherBody(school.school.id, 'Replay', { id }))
          : ctx.createStudent(
              cookie,
              createStudentBody(school.school.id, school.section.id, 'Replay', { id }),
            );
      expectError(await retry, 409, 'DUPLICATE_REQUEST');

      await expect(
        ctx.prisma.user.findUniqueOrThrow({
          where: { id },
          select: { name: true, schoolId: true, steamxId: true },
        }),
      ).resolves.toEqual({
        name: 'Original Owner',
        schoolId: existing.schoolId,
        steamxId: existing.steamxId,
      });
    },
  );

  it('lets a client id from a rejected create be reused by the corrected retry', async () => {
    const owner = await ctx.newTeacher({ email: `owner-${uniqueSuffix()}@example.com` });
    const id = randomUUID();

    expectError(
      await ctx.createTeacher(
        await ctx.adminCookie(),
        createTeacherBody(ctx.fixture.schoolA.school.id, 'Corrected', { id, email: owner.email }),
      ),
      409,
      'EMAIL_TAKEN',
    );
    const corrected = await ctx.newTeacher({ id, email: `fixed-${uniqueSuffix()}@example.com` });

    expect(corrected.id).toBe(id);
  });

  it('retries a generated SteamX ID collision and returns the accepted candidate', async () => {
    const taken = ctx.fixture.schoolA.teacher.steamxId;
    const accepted = `${ctx.fixture.schoolA.school.code}-RETRYN042`;
    // Randomness is the external boundary here: force one collision with a real DB unique index.
    const generator = vi
      .spyOn(
        ctx.app.get(SteamxIdService) as unknown as { generateCandidate: () => string },
        'generateCandidate',
      )
      .mockReturnValueOnce(taken)
      .mockReturnValueOnce(accepted);

    try {
      const teacher = await ctx.newTeacher();
      expect(teacher.steamxId).toBe(accepted);
    } finally {
      generator.mockRestore();
    }
  });

  describe('school and class section scope', () => {
    it('requires an explicit school for platform staff', async () => {
      const { schoolId: _omitted, ...body } = createTeacherBody(ctx.fixture.schoolA.school.id);
      expectError(await ctx.createTeacher(await ctx.adminCookie(), body), 400, 'SCHOOL_REQUIRED');
    });

    it.each([
      ['an unknown school', () => createStudentBody(randomUUID(), ctx.fixture.schoolA.section.id)],
      [
        'a class section from another school',
        () => createStudentBody(ctx.fixture.schoolA.school.id, ctx.fixture.schoolB.section.id),
      ],
    ])('returns 404 for a student in %s', async (_case, body) => {
      expectError(await ctx.createStudent(await ctx.adminCookie(), body()), 404, 'NOT_FOUND');
    });

    it('rejects creating users in an inactive school', async () => {
      const school = await ctx.prisma.$transaction((tx) => createTestSchool(tx, 'Inactive'));
      const section = await ctx.prisma.$transaction((tx) => createTestClassSection(tx, school.id));
      await ctx.prisma.school.update({
        where: { id: school.id },
        data: { status: SchoolStatus.INACTIVE },
      });
      const cookie = await ctx.adminCookie();

      expectError(
        await ctx.createTeacher(cookie, createTeacherBody(school.id)),
        409,
        'SCHOOL_INACTIVE',
      );
      expectError(
        await ctx.createStudent(cookie, createStudentBody(school.id, section.id)),
        409,
        'SCHOOL_INACTIVE',
      );
    });
  });

  describe('input validation', () => {
    const teacher = () => createTeacherBody(ctx.fixture.schoolA.school.id);
    const student = () =>
      createStudentBody(ctx.fixture.schoolA.school.id, ctx.fixture.schoolA.section.id);

    it.each([
      ['a missing name', () => ({ ...teacher(), name: undefined })],
      ['a blank name', () => ({ ...teacher(), name: '   ' })],
      ['a name over 120 characters', () => ({ ...teacher(), name: 'N'.repeat(121) })],
      ['an invalid email', () => ({ ...teacher(), email: 'not-email' })],
      ['a non-UUID client id', () => ({ ...teacher(), id: 'not-a-uuid' })],
      // Regression: a null id used to reach Prisma as `id: null` and return 500.
      ['a null client id', () => ({ ...teacher(), id: null })],
      ['a null school id', () => ({ ...teacher(), schoolId: null })],
      ['an unknown field', () => ({ ...teacher(), userType: UserType.PLATFORM_STAFF })],
    ])('rejects a teacher with %s', async (_case, body) => {
      expectError(
        await ctx.createTeacher(await ctx.adminCookie(), body()),
        400,
        'VALIDATION_ERROR',
      );
    });

    it.each([
      // DB check users_student_no_email: the DTO must refuse it before the DB does.
      ['an email', () => ({ ...student(), email: 'student@example.com' })],
      ['no class section', () => ({ ...student(), classSectionId: undefined })],
      [
        'a guardian name over 120 characters',
        () => ({ ...student(), guardianName: 'G'.repeat(121) }),
      ],
    ])('rejects a student with %s', async (_case, body) => {
      expectError(
        await ctx.createStudent(await ctx.adminCookie(), body()),
        400,
        'VALIDATION_ERROR',
      );
    });

    it('rejects a password that violates the password policy', async () => {
      expectError(
        await ctx.createTeacher(await ctx.adminCookie(), { ...teacher(), password: 'short' }),
        400,
        'PASSWORD_POLICY',
      );
    });

    it('rejects a platform admin SteamX ID outside the allowed format', async () => {
      expectError(
        await ctx.createAdmin(await ctx.adminCookie(), {
          steamxId: 'A!',
          name: 'Bad Id Admin',
          password: ADMIN_PASSWORD,
        }),
        400,
        'INVALID_STEAMX_ID',
      );
    });

    it('accepts every field at its maximum length', async () => {
      const email = `${'a'.repeat(64)}@${'d'.repeat(63)}.${'e'.repeat(63)}.${'f'.repeat(61)}`;
      const teacherAtMax = await ctx.newTeacher({
        name: 'N'.repeat(120),
        email,
        primaryAssignment: 'A'.repeat(120),
        password: `Pp1!${'P'.repeat(96)}`,
      });
      const studentAtMax = await ctx.newStudent({ guardianName: 'G'.repeat(120) });

      expect(email).toHaveLength(254);
      expect(teacherAtMax.email).toBe(email);
      expect(studentAtMax.profile).toMatchObject({ guardianName: 'G'.repeat(120) });
    });
  });
});
