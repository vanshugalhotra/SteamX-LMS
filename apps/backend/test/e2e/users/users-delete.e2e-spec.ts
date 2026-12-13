import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AssignmentStatus,
  ContentStatus,
  EnrollmentStatus,
  LessonAudience,
  SubmissionStatus,
  UserStatus,
  UserType,
} from '../../../src/generated/prisma/client.js';
import { createTestUser } from '../../support/factories/fixtures.js';
import { UsersRepository } from '../../../src/users/users.repository.js';
import { API_ERROR } from '../../../src/common/errors/api-errors.js';
import { loginAsCookie } from '../../support/login.js';
import { expectError } from '../../support/expect-error.js';
import {
  createStudentBody,
  createTeacherBody,
  startUsersE2e,
  type UsersE2eContext,
} from '../../support/users-e2e.js';

describe('User delete endpoints (e2e)', () => {
  let ctx: UsersE2eContext;
  let historyCourseId: string | undefined;
  let historyDeliveryId: string | undefined;

  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterAll(async () => {
    if (ctx) {
      if (historyDeliveryId) {
        await ctx.prisma.submission.deleteMany({ where: { deliveryId: historyDeliveryId } });
        await ctx.prisma.lessonCompletion.deleteMany({
          where: { deliveryId: historyDeliveryId },
        });
        await ctx.prisma.deliveryLessonRelease.deleteMany({
          where: { deliveryId: historyDeliveryId },
        });
        await ctx.prisma.assignment.deleteMany({ where: { deliveryId: historyDeliveryId } });
        await ctx.prisma.deliveryEnrollment.deleteMany({
          where: { deliveryId: historyDeliveryId },
        });
        await ctx.prisma.deliveryTeacher.deleteMany({ where: { deliveryId: historyDeliveryId } });
        await ctx.prisma.delivery.deleteMany({ where: { id: historyDeliveryId } });
      }
      if (historyCourseId) {
        await ctx.prisma.subscription.deleteMany({ where: { courseId: historyCourseId } });
        await ctx.prisma.lesson.deleteMany({ where: { courseId: historyCourseId } });
        await ctx.prisma.module.deleteMany({ where: { courseId: historyCourseId } });
        await ctx.prisma.course.deleteMany({ where: { id: historyCourseId } });
      }
    }
    await ctx?.close();
  });

  it('deletes a teacher and student with no history and revokes the deleted login', async () => {
    const adminCookie = await loginAsCookie(ctx.app, ctx.fixture.admin);
    const teacher = await ctx
      .createTeacher(
        adminCookie,
        createTeacherBody(ctx.fixture.schoolA.school.id, `Delete ${randomUUID()}`),
      )
      .expect(201);
    ctx.trackUser(teacher.body);
    const teacherCookie = await loginAsCookie(ctx.app, {
      steamxId: teacher.body.steamxId,
      password: 'Tenancy test password 2026!',
    });

    await ctx.deleteUser(adminCookie, teacher.body.id).expect(204);
    expect(
      await ctx.prisma.teacherProfile.findUnique({ where: { userId: teacher.body.id } }),
    ).toBeNull();
    expect(await ctx.prisma.user.findUnique({ where: { id: teacher.body.id } })).toBeNull();
    expectError(await ctx.getUser(teacherCookie, teacher.body.id), 401, 'AUTHENTICATION_FAILED');

    const student = await ctx
      .createStudent(
        adminCookie,
        createStudentBody(
          ctx.fixture.schoolA.school.id,
          ctx.fixture.schoolA.section.id,
          `Delete ${randomUUID()}`,
        ),
      )
      .expect(201);
    ctx.trackUser(student.body);
    await ctx.deleteUser(adminCookie, student.body.id).expect(204);
    expect(
      await ctx.prisma.studentProfile.findUnique({ where: { userId: student.body.id } }),
    ).toBeNull();
    expect(await ctx.prisma.user.findUnique({ where: { id: student.body.id } })).toBeNull();
  });

  it('rejects users with enrollment, stint, assignment, or grading history', async () => {
    const adminCookie = await loginAsCookie(ctx.app, ctx.fixture.admin);
    const course = await ctx.prisma.course.create({
      data: { title: `Delete history ${randomUUID()}`, status: 'ACTIVE' },
    });
    historyCourseId = course.id;
    await ctx.prisma.subscription.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        courseId: course.id,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        maxDeliveries: 5,
      },
    });
    const delivery = await ctx.prisma.delivery.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        courseId: course.id,
        label: `History ${randomUUID()}`,
        academicYear: '2040-41',
      },
    });
    historyDeliveryId = delivery.id;

    await ctx.prisma.deliveryEnrollment.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId: delivery.id,
        studentId: ctx.fixture.schoolA.student.id,
      },
    });
    const enrollmentConflict = await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.student.id);
    expectError(enrollmentConflict, 409, 'USER_HAS_HISTORY');
    expect(enrollmentConflict.body.details).toEqual({ blockers: ['history'] });
    expect(
      await ctx.prisma.studentProfile.findUnique({
        where: { userId: ctx.fixture.schoolA.student.id },
      }),
    ).not.toBeNull();
    await loginAsCookie(ctx.app, ctx.fixture.schoolA.student);

    await ctx.prisma.deliveryEnrollment.updateMany({
      where: {
        deliveryId: delivery.id,
        studentId: ctx.fixture.schoolA.student.id,
      },
      data: {
        status: EnrollmentStatus.REMOVED,
        endedAt: new Date(),
        endedById: ctx.fixture.admin.id,
      },
    });
    expectError(
      await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.student.id),
      409,
      'USER_HAS_HISTORY',
    );
    expect(
      await ctx.prisma.studentProfile.findUnique({
        where: { userId: ctx.fixture.schoolA.student.id },
      }),
    ).not.toBeNull();

    await ctx.prisma.deliveryTeacher.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId: delivery.id,
        teacherId: ctx.fixture.schoolA.teacher.id,
        removedAt: new Date(),
      },
    });
    expectError(
      await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.teacher.id),
      409,
      'USER_HAS_HISTORY',
    );
    expect(
      await ctx.prisma.teacherProfile.findUnique({
        where: { userId: ctx.fixture.schoolA.teacher.id },
      }),
    ).not.toBeNull();
    const teacherCookie = await loginAsCookie(ctx.app, ctx.fixture.schoolA.teacher);
    await ctx.getUser(teacherCookie, ctx.fixture.schoolA.teacher.id).expect(200);

    const assignment = await ctx.prisma.assignment.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId: delivery.id,
        courseId: course.id,
        title: 'Teacher history',
        status: AssignmentStatus.PUBLISHED,
        publishedAt: new Date(),
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdById: ctx.fixture.schoolA.teacher.id,
      },
    });
    expectError(
      await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.teacher.id),
      409,
      'USER_HAS_HISTORY',
    );

    await ctx.prisma.deliveryEnrollment.update({
      where: {
        deliveryId_studentId: {
          deliveryId: delivery.id,
          studentId: ctx.fixture.schoolA.student.id,
        },
      },
      data: {
        status: EnrollmentStatus.ACTIVE,
        endedAt: null,
        endedById: null,
      },
    });
    await ctx.prisma.submission.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        assignmentId: assignment.id,
        deliveryId: delivery.id,
        studentId: ctx.fixture.schoolA.student.id,
        status: SubmissionStatus.GRADED,
        gradePercent: 100,
        gradedById: ctx.fixture.schoolA.teacher.id,
        gradedAt: new Date(),
      },
    });
    expectError(
      await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.teacher.id),
      409,
      'USER_HAS_HISTORY',
    );

    const module = await ctx.prisma.module.create({
      data: {
        courseId: course.id,
        title: 'Completion history',
        position: 1,
        status: ContentStatus.ACTIVE,
      },
    });
    const lesson = await ctx.prisma.lesson.create({
      data: {
        moduleId: module.id,
        courseId: course.id,
        title: 'Completed lesson',
        position: 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
    });
    await ctx.prisma.deliveryLessonRelease.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId: delivery.id,
        courseId: course.id,
        lessonId: lesson.id,
        releasedById: ctx.fixture.admin.id,
      },
    });
    await ctx.prisma.lessonCompletion.create({
      data: {
        schoolId: ctx.fixture.schoolA.school.id,
        deliveryId: delivery.id,
        studentId: ctx.fixture.schoolA.student.id,
        lessonId: lesson.id,
        courseId: course.id,
      },
    });
    expectError(
      await ctx.deleteUser(adminCookie, ctx.fixture.schoolA.student.id),
      409,
      'USER_HAS_HISTORY',
    );
  });

  it('rejects self and last active admin deletion but allows another admin', async () => {
    const adminCookie = await loginAsCookie(ctx.app, ctx.fixture.admin);
    expectError(await ctx.deleteUser(adminCookie, ctx.fixture.admin.id), 400, 'CANNOT_DELETE_SELF');

    const otherAdmin = await ctx.prisma.$transaction((tx) =>
      createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Other Admin',
        passwordHash: 'test-only-password-hash',
      }),
    );
    ctx.trackUser(otherAdmin);
    await ctx.deleteUser(adminCookie, otherAdmin.id).expect(204);

    const inactiveAdmin = await ctx.prisma.$transaction((tx) =>
      createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Inactive Admin',
        passwordHash: 'test-only-password-hash',
        status: UserStatus.INACTIVE,
      }),
    );
    ctx.trackUser(inactiveAdmin);
    await ctx.deleteUser(adminCookie, inactiveAdmin.id).expect(204);

    const users = ctx.app.get(UsersRepository);
    await expect(users.delete(ctx.fixture.admin.id, undefined)).rejects.toMatchObject({
      response: API_ERROR.LAST_ADMIN_CANNOT_BE_DELETED,
    });

    const teacherCookie = await loginAsCookie(ctx.app, ctx.fixture.schoolA.teacher);
    expectError(
      await ctx.deleteUser(teacherCookie, ctx.fixture.schoolA.student.id),
      403,
      'FORBIDDEN',
    );
    const studentCookie = await loginAsCookie(ctx.app, ctx.fixture.schoolA.student);
    expectError(
      await ctx.deleteUser(studentCookie, ctx.fixture.schoolA.teacher.id),
      403,
      'PERMISSION_REQUIRED',
    );
    expectError(
      await ctx.deleteUser('', ctx.fixture.schoolA.student.id),
      401,
      'AUTHENTICATION_FAILED',
    );
  });
});
