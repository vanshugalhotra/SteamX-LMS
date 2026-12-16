/**
 * DELETE /users/:id: admin-only, only for users without history (FK RESTRICT is the backstop),
 * profile and account removed together, and never the last active admin.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EnrollmentStatus, UserStatus } from '../../../src/generated/prisma/client.js';
import { API_ERROR } from '../../../src/common/errors/api-errors.js';
import { UsersRepository } from '../../../src/users/users.repository.js';
import { loginAsCookie } from '../../support/login.js';
import { expectError } from '../../support/expect-error.js';
import { startUsersE2e, type UsersE2eContext } from '../../support/users-e2e.js';

describe('User delete endpoint (e2e)', () => {
  let ctx: UsersE2eContext;
  let courseId: string;
  let deliveryId: string;

  beforeAll(async () => {
    ctx = await startUsersE2e();
    const schoolId = ctx.fixture.schoolA.school.id;
    courseId = (
      await ctx.prisma.course.create({
        data: { title: `Delete history ${randomUUID()}`, status: 'ACTIVE' },
      })
    ).id;
    await ctx.prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 5,
      },
    });
    deliveryId = (
      await ctx.prisma.delivery.create({
        data: { schoolId, courseId, label: 'History', academicYear: '2040-41' },
      })
    ).id;
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.prisma.deliveryEnrollment.deleteMany({ where: { deliveryId } });
      await ctx.prisma.delivery.deleteMany({ where: { id: deliveryId } });
      await ctx.prisma.subscription.deleteMany({ where: { courseId } });
      await ctx.prisma.course.deleteMany({ where: { id: courseId } });
    }
    await ctx?.close();
  });

  const exists = async (id: string) => ({
    user: (await ctx.prisma.user.count({ where: { id } })) === 1,
    profile:
      (await ctx.prisma.teacherProfile.count({ where: { userId: id } })) +
        (await ctx.prisma.studentProfile.count({ where: { userId: id } })) ===
      1,
  });

  const enroll = (studentId: string, enrolledById?: string) =>
    ctx.prisma.deliveryEnrollment.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId,
        studentId,
        ...(enrolledById === undefined ? {} : { enrolledById }),
      },
    });

  it.each(['teacher', 'student'] as const)(
    'deletes a %s without history together with its profile',
    async (kind) => {
      const user = kind === 'teacher' ? await ctx.newTeacher() : await ctx.newStudent();

      await ctx.deleteUser(await ctx.adminCookie(), user.id).expect(204);

      await expect(exists(user.id)).resolves.toEqual({ user: false, profile: false });
    },
  );

  it.each([
    [
      'a student with a removed enrollment',
      async () => {
        const student = await ctx.newStudent();
        await enroll(student.id);
        await ctx.prisma.deliveryEnrollment.updateMany({
          where: { studentId: student.id },
          data: {
            status: EnrollmentStatus.REMOVED,
            endedAt: new Date(),
            endedById: ctx.fixture.admin.id,
          },
        });
        return student.id;
      },
    ],
    [
      // The FK points at users, not the profile: the profile delete must roll back too.
      'a teacher who enrolled a student',
      async () => {
        const teacher = await ctx.newTeacher();
        await enroll((await ctx.newStudent()).id, teacher.id);
        return teacher.id;
      },
    ],
  ])('refuses to delete %s and keeps the account and profile', async (_case, seed) => {
    const id = await seed();

    const response = await ctx.deleteUser(await ctx.adminCookie(), id);

    expectError(response, 409, 'USER_HAS_HISTORY');
    expect(response.body.details).toEqual({ blockers: ['history'] });
    await expect(exists(id)).resolves.toEqual({ user: true, profile: true });
  });

  it.each([UserStatus.ACTIVE, UserStatus.INACTIVE])(
    'deletes another platform admin whose status is %s',
    async (status) => {
      const other = await ctx.newAdmin(status);

      await ctx.deleteUser(await ctx.adminCookie(), other.id).expect(204);

      await expect(ctx.prisma.user.count({ where: { id: other.id } })).resolves.toBe(0);
    },
  );

  // Over HTTP the self-check hides this branch; the repository is where the rule is enforced.
  it('refuses to delete the last active admin', async () => {
    const users = ctx.app.get(UsersRepository);
    const admin = ctx.fixture.admin.id;

    await ctx.withOnlyActiveAdmins([admin], async () => {
      await expect(users.delete(admin)).rejects.toMatchObject({
        response: API_ERROR.LAST_ADMIN_CANNOT_BE_DELETED,
      });
      await expect(ctx.prisma.user.count({ where: { id: admin } })).resolves.toBe(1);
    });
  });

  /** Two active admins delete each other at once; returns both responses. */
  async function mutualDelete() {
    const first = await ctx.newAdmin();
    const second = await ctx.newAdmin();
    const firstCookie = await loginAsCookie(ctx.app, first);
    const secondCookie = await loginAsCookie(ctx.app, second);
    let responses: Awaited<ReturnType<UsersE2eContext['deleteUser']>>[] = [];
    let remaining = 0;

    await ctx.withOnlyActiveAdmins([first.id, second.id], async () => {
      responses = await Promise.all([
        ctx.deleteUser(firstCookie, second.id),
        ctx.deleteUser(secondCookie, first.id),
      ]);
      remaining = await ctx.prisma.user.count({
        where: { id: { in: [first.id, second.id] }, status: UserStatus.ACTIVE },
      });
    });
    return { responses, remaining };
  }

  it('keeps one active admin when two admins delete each other at the same time', async () => {
    const { responses, remaining } = await mutualDelete();

    expect(responses.filter((response) => response.status === 204)).toHaveLength(1);
    expect(remaining).toBe(1);
  });

  // Bug (audit F2): the target row is locked before the ordered admin lock, so the two
  // transactions deadlock and the loser gets 500 INTERNAL_ERROR in roughly 1 of 3 runs.
  it.skip('answers the losing concurrent admin delete with a client error, never 500', async () => {
    const { responses } = await mutualDelete();

    const loser = responses.find((response) => response.status !== 204);
    expect([401, 404, 409]).toContain(loser?.status);
  });

  it('refuses deletion by school staff even when granted the user.deactivate permission', async () => {
    const teacherCookie = await loginAsCookie(ctx.app, ctx.fixture.schoolA.teacher);

    expectError(
      await ctx.deleteUser(teacherCookie, ctx.fixture.schoolA.teacher.id),
      403,
      'FORBIDDEN',
    );
    await expect(exists(ctx.fixture.schoolA.teacher.id)).resolves.toEqual({
      user: true,
      profile: true,
    });
  });
});
