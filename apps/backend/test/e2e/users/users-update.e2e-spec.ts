/**
 * PATCH /users/:id: per-type field rules (matching the DB type checks), identity fields that the
 * endpoint must never change, and all-or-nothing updates of account plus profile.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UserStatus, UserType } from '../../../src/generated/prisma/client.js';
import { createTestClassSection } from '../../support/factories/fixtures.js';
import { expectError } from '../../support/expect-error.js';
import { startUsersE2e, type CreatedUser, type UsersE2eContext } from '../../support/users-e2e.js';

describe('User update endpoint (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterAll(async () => ctx?.close());

  const update = async (id: string, body: object) =>
    ctx.updateUser(await ctx.adminCookie(), id, body);

  it('updates a teacher with trimmed and normalized values', async () => {
    const teacher = await ctx.newTeacher({ primaryAssignment: 'Original' });

    const response = await update(teacher.id, {
      name: '  Updated Teacher  ',
      email: '  UPDATED-T@EXAMPLE.COM  ',
      primaryAssignment: '  Science  ',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: 'Updated Teacher',
      email: 'updated-t@example.com',
      profile: { primaryAssignment: 'Science' },
    });
  });

  it('clears optional teacher fields with null', async () => {
    const teacher = await ctx.newTeacher({
      email: `clear-${randomUUID().slice(0, 8)}@example.com`,
      primaryAssignment: 'History',
    });

    const response = await update(teacher.id, { email: null, primaryAssignment: null });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ email: null, profile: { primaryAssignment: null } });
  });

  it('moves a student to another class section of the same school', async () => {
    const student = await ctx.newStudent();
    const nextSection = await ctx.prisma.$transaction((tx) =>
      createTestClassSection(tx, ctx.fixture.schoolA.school.id),
    );
    ctx.createdClassSectionIds.push(nextSection.id);

    const response = await update(student.id, {
      guardianName: '  New Guardian  ',
      classSectionId: nextSection.id,
    });

    expect(response.status).toBe(200);
    expect(response.body.profile).toEqual({
      guardianName: 'New Guardian',
      classSectionId: nextSection.id,
    });
  });

  it('returns the unchanged user when an update repeats the current values', async () => {
    const student = await ctx.newStudent({ guardianName: 'Same Guardian' });

    const response = await update(student.id, {
      name: student.name,
      guardianName: 'Same Guardian',
      classSectionId: ctx.fixture.schoolA.section.id,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: student.name, profile: student.profile });
  });

  it.each([
    ['teacher', 'guardianName', null],
    ['teacher', 'classSectionId', randomUUID()],
    ['student', 'email', null],
    ['student', 'primaryAssignment', null],
    ['admin', 'primaryAssignment', 'Dean'],
  ] as const)('rejects a %s update of %s as not applicable', async (kind, field, value) => {
    const target =
      kind === 'teacher'
        ? await ctx.newTeacher()
        : kind === 'student'
          ? await ctx.newStudent()
          : await ctx.newAdmin();

    expectError(await update(target.id, { [field]: value }), 400, 'FIELD_NOT_APPLICABLE');
  });

  it.each([
    ['steamxId', () => `${ctx.fixture.schoolA.school.code}-BYPASS001`],
    ['userType', () => UserType.PLATFORM_STAFF],
    ['schoolId', () => ctx.fixture.schoolB.school.id],
    ['status', () => UserStatus.INACTIVE],
  ])('refuses to change %s and leaves the user unchanged', async (field, value) => {
    const teacher = await ctx.newTeacher();

    expectError(
      await update(teacher.id, { name: 'Smuggled', [field]: value() }),
      400,
      'VALIDATION_ERROR',
    );
    await expect(
      ctx.prisma.user.findUniqueOrThrow({
        where: { id: teacher.id },
        select: { name: true, steamxId: true, userType: true, schoolId: true, status: true },
      }),
    ).resolves.toEqual({
      name: teacher.name,
      steamxId: teacher.steamxId,
      userType: teacher.userType,
      schoolId: teacher.schoolId,
      status: teacher.status,
    });
  });

  it('rejects a duplicate email and saves none of the other requested changes', async () => {
    const owner = await ctx.newTeacher({ email: `owner-${randomUUID().slice(0, 8)}@example.com` });
    const target = await ctx.newTeacher({ primaryAssignment: 'Kept' });

    expectError(
      await update(target.id, {
        name: 'Must not be saved',
        email: owner.email,
        primaryAssignment: 'Must not be saved',
      }),
      409,
      'EMAIL_TAKEN',
    );
    await expect(storedTeacher(target)).resolves.toEqual({
      name: target.name,
      email: target.email,
      teacherProfile: { primaryAssignment: 'Kept' },
    });
  });

  it('rejects a class section of another school with 404 and saves no other change', async () => {
    const student = await ctx.newStudent({ guardianName: 'Kept Guardian' });

    expectError(
      await update(student.id, {
        guardianName: 'Must not be saved',
        classSectionId: ctx.fixture.schoolB.section.id,
      }),
      404,
      'NOT_FOUND',
    );
    await expect(
      ctx.prisma.studentProfile.findUniqueOrThrow({
        where: { userId: student.id },
        select: { guardianName: true, classSectionId: true },
      }),
    ).resolves.toEqual({
      guardianName: 'Kept Guardian',
      classSectionId: ctx.fixture.schoolA.section.id,
    });
  });

  it('rejects an empty update', async () => {
    const teacher = await ctx.newTeacher();
    expectError(await update(teacher.id, {}), 400, 'EMPTY_UPDATE');
  });

  it.each([
    { name: null },
    { name: '   ' },
    { name: 'N'.repeat(121) },
    { email: 'invalid-email' },
    { classSectionId: 'not-a-uuid' },
  ])('rejects the invalid update %o', async (body) => {
    const teacher = await ctx.newTeacher();
    expectError(await update(teacher.id, body), 400, 'VALIDATION_ERROR');
  });

  function storedTeacher(user: CreatedUser) {
    return ctx.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { name: true, email: true, teacherProfile: { select: { primaryAssignment: true } } },
    });
  }
});
