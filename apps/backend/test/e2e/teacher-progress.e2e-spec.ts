/** Covers teacher progress aggregation, visibility, safe response fields, and bounded queries. */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { vi } from 'vitest';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  Prisma,
  PrismaClient,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestStudent,
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const textBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain your answer.', config: { maxLength: 2000 } }],
  rubric: null,
  allowResubmission: true,
};

describe('Teacher delivery progress (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let setupClient: PrismaClient;
  let setupPool: Pool;
  let fixture: TwoSchoolFixture;
  let secondStudent: TestUserFixture;
  let removedStudent: TestUserFixture;
  let removedTeacher: TestUserFixture;
  let foreignDeliveryId: string;
  let deliveryId: string;
  let courseId: string;
  let moduleId: string;
  let unreleasedLessonId: string;
  let subscriptionId: string;
  let foreignCourseId: string;
  let foreignSubscriptionId: string;
  let origin: string;
  let teacherCookie: string;
  let removedTeacherCookie: string;
  let studentCookie: string;
  let adminCookie: string;
  let foreignTeacherCookie: string;
  let foreignStudentCookie: string;
  const lessonIds: string[] = [];
  const assignmentIds: string[] = [];
  const deliveryIds: string[] = [];
  const createdStudentIds: string[] = [];
  const createdTeacherIds: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('Teacher progress e2e tests require DATABASE_URL.');
    }
    setupPool = new Pool({ connectionString: databaseUrl });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    await setupClient.$connect();

    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    fixture = await createTwoSchoolFixture(prisma);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Teacher progress e2e tests require a configured CORS_ORIGINS entry.');
    }

    const course = await prisma.course.create({
      data: { title: `Teacher progress ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseId = course.id;
    const subscription = await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        courseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 100,
      },
      select: { id: true },
    });
    subscriptionId = subscription.id;
    deliveryId = await createDelivery(fixture.schoolA.school.id, courseId);

    const module = await prisma.module.create({
      data: {
        courseId,
        title: `Progress module ${randomUUID()}`,
        position: 1,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    moduleId = module.id;
    const lessons = await prisma.lesson.createManyAndReturn({
      data: [
        {
          courseId,
          moduleId,
          title: `Released lesson ${randomUUID()}`,
          position: 1,
          status: ContentStatus.ACTIVE,
          audience: LessonAudience.STUDENT,
        },
        {
          courseId,
          moduleId,
          title: `Archived lesson ${randomUUID()}`,
          position: 2,
          status: ContentStatus.ACTIVE,
          audience: LessonAudience.STUDENT,
        },
      ],
      select: { id: true },
    });
    lessonIds.push(...lessons.map(({ id }) => id));
    const unreleasedLesson = await prisma.lesson.create({
      data: {
        courseId,
        moduleId,
        title: `Unreleased lesson ${randomUUID()}`,
        position: 3,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      select: { id: true },
    });
    unreleasedLessonId = unreleasedLesson.id;
    await prisma.deliveryLessonRelease.createMany({
      data: lessonIds.map((lessonId) => ({
        deliveryId,
        lessonId,
        schoolId: fixture.schoolA.school.id,
        courseId,
      })),
    });
    await prisma.lesson.update({
      where: { id: lessonIds[1] },
      data: { status: ContentStatus.ARCHIVED },
    });

    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    secondStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Teacher progress second student',
      ),
    );
    removedStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Teacher progress removed student',
      ),
    );
    removedTeacher = await prisma.$transaction((tx) =>
      createTestTeacher(tx, fixture.schoolA.school.id, passwordHash, 'Removed progress teacher'),
    );
    createdStudentIds.push(secondStudent.id, removedStudent.id);
    createdTeacherIds.push(removedTeacher.id);
    await prisma.deliveryTeacher.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          teacherId: fixture.schoolA.teacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          teacherId: removedTeacher.id,
        },
      ],
    });
    await prisma.deliveryTeacher.updateMany({
      where: { deliveryId, teacherId: removedTeacher.id },
      data: { removedAt: new Date(), removedById: fixture.admin.id },
    });
    await prisma.deliveryEnrollment.createMany({
      data: [fixture.schoolA.student.id, secondStudent.id, removedStudent.id].map((studentId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId,
        enrolledById: fixture.schoolA.teacher.id,
      })),
    });
    await prisma.deliveryEnrollment.updateMany({
      where: { deliveryId, studentId: removedStudent.id },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date(), endedById: fixture.admin.id },
    });
    await prisma.lessonCompletion.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: fixture.schoolA.student.id,
        lessonId: lessonIds[0]!,
        courseId,
      },
    });

    const foreignCourse = await prisma.course.create({
      data: { title: `Foreign progress ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    foreignCourseId = foreignCourse.id;
    const foreignSubscription = await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolB.school.id,
        courseId: foreignCourseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 100,
      },
      select: { id: true },
    });
    foreignSubscriptionId = foreignSubscription.id;
    foreignDeliveryId = await createDelivery(fixture.schoolB.school.id, foreignCourseId);
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolB.school.id,
        deliveryId: foreignDeliveryId,
        teacherId: fixture.schoolB.teacher.id,
      },
    });

    [
      teacherCookie,
      removedTeacherCookie,
      studentCookie,
      adminCookie,
      foreignTeacherCookie,
      foreignStudentCookie,
    ] = await Promise.all([
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, removedTeacher),
      loginAsCookie(app, fixture.schoolA.student),
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolB.teacher),
      loginAsCookie(app, fixture.schoolB.student),
    ]);

    const graded = await createPublishedAssignment(
      'Graded late assignment',
      '2020-01-01T00:00:00.000Z',
    );
    const submitted = await createPublishedAssignment(
      'Submitted assignment',
      '2099-12-31T23:59:59.000Z',
    );
    await createPublishedAssignment('Overdue assignment', '2020-01-01T00:00:00.000Z');
    const hiddenDraft = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({
        title: 'Unreleased lesson assignment',
        dueAt: '2099-12-31T23:59:59.000Z',
        lessonId: unreleasedLessonId,
        blueprint: textBlueprint,
      })
      .expect(201);
    assignmentIds.push(hiddenDraft.body.id);
    await prisma.assignment.update({
      where: { id: hiddenDraft.body.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    const unpublished = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({
        title: 'Unpublished assignment',
        dueAt: '2020-01-01T00:00:00.000Z',
        blueprint: textBlueprint,
      })
      .expect(201);
    assignmentIds.push(unpublished.body.id);

    const gradedSubmission = await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        assignmentId: graded,
        studentId: fixture.schoolA.student.id,
      },
      select: { id: true },
    });
    await prisma.submission.update({
      where: { id: gradedSubmission.id },
      data: { submittedAt: new Date() },
    });
    await prisma.submission.update({
      where: { id: gradedSubmission.id },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(80),
        gradedAt: new Date(),
        gradedById: fixture.schoolA.teacher.id,
      },
    });
    await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        assignmentId: submitted,
        studentId: fixture.schoolA.student.id,
      },
    });
  });

  afterAll(async () => {
    if (fixture) {
      for (const assignmentId of assignmentIds) {
        const assignment = await prisma.assignment.findUnique({
          where: { id: assignmentId },
          select: { status: true },
        });
        if (assignment?.status === 'PUBLISHED') {
          await request(app.getHttpServer())
            .post(`/api/v1/deliveries/${deliveryId}/assignments/${assignmentId}/unpublish`)
            .set('Origin', origin)
            .set('Cookie', teacherCookie)
            .expect(200);
        }
      }
      await prisma.$transaction(async (tx) => {
        await tx.submissionAnswer.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submission.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignmentItemOption.deleteMany({
          where: { item: { is: { assignmentId: { in: assignmentIds } } } },
        });
        await tx.assignmentItem.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
        await tx.lessonCompletion.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryEnrollment.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryLessonRelease.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
        await tx.subscription.deleteMany({
          where: { id: { in: [subscriptionId, foreignSubscriptionId].filter(Boolean) } },
        });
        await tx.lesson.deleteMany({
          where: { courseId: { in: [courseId, foreignCourseId].filter(Boolean) } },
        });
        await tx.module.deleteMany({ where: { courseId: courseId } });
        await tx.course.deleteMany({
          where: { id: { in: [courseId, foreignCourseId].filter(Boolean) } },
        });
      });
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
          ...createdStudentIds,
          ...createdTeacherIds,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  it('returns accurate page aggregates and matches the student learning progress endpoint', async () => {
    const response = await getProgressList().expect(200);
    expect(response.body.total).toBe(2);
    const names = response.body.items.map((student: { name: string }) => student.name);
    expect(names).toEqual(
      [...names].sort((left: string, right: string) => left.localeCompare(right)),
    );
    expect(response.body.items.map((student: { id: string }) => student.id)).not.toContain(
      removedStudent.id,
    );
    const first = response.body.items.find(
      (student: { id: string }) => student.id === fixture.schoolA.student.id,
    );
    expect(first).toMatchObject({
      lessonsCompleted: 1,
      lessonsTotal: 2,
      assignments: { notSubmitted: 1, submitted: 1, graded: 1 },
      averageGradePercent: 80,
      averageGradeLevel: '4-',
    });

    const noProgress = response.body.items.find(
      (student: { id: string }) => student.id === secondStudent.id,
    );
    expect(noProgress).toMatchObject({
      lessonsCompleted: 0,
      lessonsTotal: 2,
      assignments: { notSubmitted: 3, submitted: 0, graded: 0 },
      averageGradePercent: null,
      averageGradeLevel: null,
    });

    const studentProgress = await request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/progress`)
      .set('Cookie', studentCookie)
      .expect(200);
    expect(first.lessonsCompleted).toBe(studentProgress.body.completedLessons);
    expect(first.lessonsTotal).toBe(studentProgress.body.totalLessons);
    expect(first.assignments).toEqual({
      notSubmitted: studentProgress.body.assignments.pending,
      submitted: studentProgress.body.assignments.submitted,
      graded: studentProgress.body.assignments.graded,
    });
  });

  it('returns released lessons and safe assignment timing and grade details', async () => {
    const response = await getProgressStudent(fixture.schoolA.student.id).expect(200);
    expect(response.body.lessons).toHaveLength(2);
    expect(response.body.lessons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ completed: true, completedAt: expect.any(String) }),
        expect.objectContaining({ completed: false, completedAt: null }),
      ]),
    );
    expect(response.body.assignments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'Graded late assignment',
          status: 'GRADED',
          isLate: true,
          isOverdue: false,
          gradePercent: 80,
          level: '4-',
        }),
        expect.objectContaining({
          title: 'Overdue assignment',
          status: 'NOT_SUBMITTED',
          isLate: true,
          isOverdue: true,
          submittedAt: null,
        }),
        expect.objectContaining({
          title: 'Submitted assignment',
          status: 'SUBMITTED',
          isLate: false,
          isOverdue: false,
        }),
      ]),
    );
    expect(
      response.body.assignments.some(
        (assignment: { title: string }) => assignment.title === 'Unpublished assignment',
      ),
    ).toBe(false);
    expect(
      response.body.assignments.some(
        (assignment: { title: string }) => assignment.title === 'Unreleased lesson assignment',
      ),
    ).toBe(false);
    expect(JSON.stringify(response.body)).not.toMatch(
      /passwordHash|guardianName|feedback|answers|isCorrect|storageKey|email/i,
    );

    const emptyGrade = await getProgressStudent(secondStudent.id).expect(200);
    expect(
      emptyGrade.body.assignments.every(
        (assignment: { gradePercent: number | null; level: string | null }) =>
          assignment.gradePercent === null && assignment.level === null,
      ),
    ).toBe(true);
  });

  it('filters enrollment status, validates pagination, and stays query-bounded per page', async () => {
    const removed = await getProgressList({ status: 'REMOVED' }).expect(200);
    expect(removed.body.total).toBe(1);
    expect(removed.body.items[0].id).toBe(removedStudent.id);
    // A page past the end still reports the filtered total with no items.
    const pastEnd = await getProgressList({ status: 'REMOVED', page: 2 }).expect(200);
    expect(pastEnd.body).toEqual(expect.objectContaining({ items: [], total: 1, page: 2 }));
    expectError(await getProgressList({ limit: 101 }), 400, 'VALIDATION_ERROR');
    expectError(await getProgressList({ status: 'INVALID' }), 400, 'VALIDATION_ERROR');

    const querySpy = vi.spyOn(prisma, '$queryRaw');
    await getProgressList({ limit: 1 }).expect(200);
    expect(querySpy).toHaveBeenCalledTimes(3);
    querySpy.mockClear();
    await getProgressList({ limit: 2 }).expect(200);
    expect(querySpy).toHaveBeenCalledTimes(3);
    querySpy.mockRestore();
  });

  it('hides other deliveries, schools, missing enrollments, and removed teacher stints', async () => {
    expectError(await getProgressList({}, teacherCookie, foreignDeliveryId), 404, 'NOT_FOUND');
    expectError(
      await getProgressStudent(secondStudent.id, teacherCookie, foreignDeliveryId),
      404,
      'NOT_FOUND',
    );
    expectError(await getProgressList({}, foreignTeacherCookie), 404, 'NOT_FOUND');
    expectError(await getProgressList({}, removedTeacherCookie), 404, 'NOT_FOUND');
    expectError(await getProgressStudent(fixture.schoolA.teacher.id), 404, 'NOT_FOUND');
    expectError(await getProgressStudent(fixture.schoolB.student.id), 404, 'NOT_FOUND');
    expectError(await getProgressList({}, foreignStudentCookie), 403, 'PERMISSION_REQUIRED');
    await getProgressList({}, adminCookie).expect(200);
  });

  function getProgressList(
    query: Record<string, string | number> = {},
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(`/api/v1/deliveries/${targetDeliveryId}/progress/students`)
      .query(query)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  function getProgressStudent(
    studentId: string,
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(`/api/v1/deliveries/${targetDeliveryId}/progress/students/${studentId}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  async function createDelivery(schoolId: string, targetCourseId: string): Promise<string> {
    const nextYear = 2600 + deliveryIds.length;
    const delivery = await prisma.delivery.create({
      data: {
        schoolId,
        courseId: targetCourseId,
        label: `Teacher progress ${randomUUID()}`,
        academicYear: `${nextYear}-01`,
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    deliveryIds.push(delivery.id);
    return delivery.id;
  }

  async function createPublishedAssignment(title: string, dueAt: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({ title, dueAt, blueprint: textBlueprint })
      .expect(201);
    assignmentIds.push(response.body.id);
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${response.body.id}/publish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);
    return response.body.id;
  }
});
