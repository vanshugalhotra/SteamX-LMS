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
  EnrollmentStatus,
  LessonAudience,
  Prisma,
  SubmissionStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { addDateDays } from '../../src/subscriptions/subscription-rules.js';
import {
  createTestStudent,
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const textBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain your answer.', config: { maxLength: 2000 } }],
  rubric: null,
  allowResubmission: false,
};

const choiceBlueprint = {
  items: [
    {
      type: 'SINGLE_CHOICE',
      prompt: 'Choose the answer.',
      options: [
        { text: 'Correct', isCorrect: true },
        { text: 'Incorrect', isCorrect: false },
      ],
    },
  ],
  rubric: null,
  allowResubmission: false,
};

describe('Teacher dashboard deliveries (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let secondTeacher: TestUserFixture;
  let secondStudent: TestUserFixture;
  let inactiveStudent: TestUserFixture;
  let endedStudent: TestUserFixture;
  let today: string;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let secondTeacherCookie: string;
  let studentCookie: string;
  let foreignTeacherCookie: string;
  let primaryCourseId: string;
  let moduleId: string;
  let deliveries: Record<
    | 'runningOut'
    | 'nothingReleased'
    | 'allReleased'
    | 'noStudents'
    | 'removedStint'
    | 'inactiveDelivery'
    | 'peerOnly'
    | 'foreign'
    | 'ends31'
    | 'expired',
    string
  >;
  const courseIds: string[] = [];
  const deliveryIds: string[] = [];
  const assignmentIds: string[] = [];
  const createdTeacherIds: string[] = [];
  const createdStudentIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Teacher dashboard e2e tests require a configured CORS_ORIGINS entry.');
    }
  });

  beforeEach(async () => {
    fixture = await createTwoSchoolFixture(prisma);
    const [dateRow] = await prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!dateRow) {
      throw new Error('business_today() did not return a date');
    }
    today = dateRow.today;

    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    secondTeacher = await prisma.$transaction((tx) =>
      createTestTeacher(tx, fixture.schoolA.school.id, passwordHash, 'Other dashboard teacher'),
    );
    secondStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Second dashboard student',
      ),
    );
    inactiveStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Inactive dashboard student',
      ),
    );
    endedStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Ended dashboard student',
      ),
    );
    createdTeacherIds.push(secondTeacher.id);
    createdStudentIds.push(secondStudent.id, inactiveStudent.id, endedStudent.id);

    [adminCookie, teacherCookie, secondTeacherCookie, studentCookie, foreignTeacherCookie] =
      await Promise.all([
        loginAsCookie(app, fixture.admin),
        loginAsCookie(app, fixture.schoolA.teacher),
        loginAsCookie(app, secondTeacher),
        loginAsCookie(app, fixture.schoolA.student),
        loginAsCookie(app, fixture.schoolB.teacher),
      ]);

    const course = await prisma.course.create({
      data: { title: `Dashboard ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    primaryCourseId = course.id;
    courseIds.push(course.id);
    const module = await prisma.module.create({
      data: {
        courseId: primaryCourseId,
        title: `Dashboard module ${randomUUID()}`,
        position: 1,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    moduleId = module.id;
    const lessons = await prisma.lesson.createManyAndReturn({
      data: [1, 2, 3].map((position) => ({
        courseId: primaryCourseId,
        moduleId,
        title: `Dashboard lesson ${position} ${randomUUID()}`,
        position,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      })),
      select: { id: true },
    });

    const ends31 = await createSubscriptionWithDeliveryForBoundary(
      addDateDays(today, 31),
      'Ends 31 days',
    );
    const expired = await createSubscriptionWithDeliveryForBoundary(
      addDateDays(today, 20),
      'Expired',
    );
    await prisma.subscription.updateMany({
      where: { schoolId: fixture.schoolA.school.id, courseId: expired.courseId },
      data: { endDate: dateValue(addDateDays(today, -1)) },
    });

    await createSubscription(fixture.schoolA.school.id, primaryCourseId, addDateDays(today, 30));
    await createSubscription(fixture.schoolB.school.id, primaryCourseId, addDateDays(today, 30));
    deliveries = {
      runningOut: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Alpha'),
      nothingReleased: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Beta'),
      allReleased: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Gamma'),
      noStudents: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Delta'),
      removedStint: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Removed'),
      inactiveDelivery: await createDelivery(
        fixture.schoolA.school.id,
        primaryCourseId,
        'Inactive',
      ),
      peerOnly: await createDelivery(fixture.schoolA.school.id, primaryCourseId, 'Peer'),
      foreign: await createDelivery(fixture.schoolB.school.id, primaryCourseId, 'Foreign'),
      ends31: ends31.deliveryId,
      expired: expired.deliveryId,
    };

    await prisma.deliveryTeacher.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          teacherId: fixture.schoolA.teacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          teacherId: fixture.schoolA.teacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.nothingReleased,
          teacherId: secondTeacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.noStudents,
          teacherId: secondTeacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.peerOnly,
          teacherId: secondTeacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.ends31,
          teacherId: secondTeacher.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.expired,
          teacherId: secondTeacher.id,
        },
        {
          schoolId: fixture.schoolB.school.id,
          deliveryId: deliveries.foreign,
          teacherId: fixture.schoolB.teacher.id,
        },
      ],
    });
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.removedStint,
        teacherId: fixture.schoolA.teacher.id,
      },
    });
    await prisma.deliveryTeacher.updateMany({
      where: { deliveryId: deliveries.removedStint, teacherId: fixture.schoolA.teacher.id },
      data: { removedAt: new Date(), removedById: fixture.admin.id },
    });
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.inactiveDelivery,
        teacherId: fixture.schoolA.teacher.id,
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.INACTIVE },
    });

    const releases = [
      [deliveries.runningOut, lessons[0]!.id],
      ...lessons.map((lesson) => [deliveries.allReleased, lesson.id]),
      [deliveries.noStudents, lessons[0]!.id],
    ].map(([deliveryId, lessonId]) => ({
      deliveryId: deliveryId!,
      lessonId: lessonId!,
      schoolId:
        deliveryId === deliveries.foreign ? fixture.schoolB.school.id : fixture.schoolA.school.id,
      courseId: primaryCourseId,
    }));
    await prisma.deliveryLessonRelease.createMany({ data: releases });

    await prisma.deliveryEnrollment.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          studentId: fixture.schoolA.student.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          studentId: inactiveStudent.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          studentId: endedStudent.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          studentId: fixture.schoolA.student.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          studentId: secondStudent.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.nothingReleased,
          studentId: fixture.schoolA.student.id,
        },
      ],
    });
    await prisma.lessonCompletion.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          studentId: fixture.schoolA.student.id,
          lessonId: lessons[0]!.id,
          courseId: primaryCourseId,
        },
        ...lessons.slice(0, 2).map((lesson) => ({
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          studentId: fixture.schoolA.student.id,
          lessonId: lesson.id,
          courseId: primaryCourseId,
        })),
      ],
    });

    const textAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Pending text assignment',
      textBlueprint,
    );
    const gradedAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Graded text assignment',
      textBlueprint,
    );
    const mcqAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Auto-graded choice assignment',
      choiceBlueprint,
    );
    await prisma.submission.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          assignmentId: textAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          assignmentId: textAssignmentId,
          studentId: inactiveStudent.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.runningOut,
          assignmentId: textAssignmentId,
          studentId: endedStudent.id,
        },
      ],
    });
    const gradedSubmission = await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.runningOut,
        assignmentId: gradedAssignmentId,
        studentId: fixture.schoolA.student.id,
      },
      select: { id: true },
    });
    await prisma.submission.update({
      where: { id: gradedSubmission.id },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(90),
        gradedAt: new Date(),
        gradedById: fixture.schoolA.teacher.id,
      },
    });

    const mcqItem = await prisma.assignmentItem.findFirstOrThrow({
      where: { assignmentId: mcqAssignmentId },
      select: { id: true, options: { where: { isCorrect: true }, select: { id: true } } },
    });
    await request(app.getHttpServer())
      .put(
        `/api/v1/learning/deliveries/${deliveries.runningOut}/assignments/${mcqAssignmentId}/submission`,
      )
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .send({
        answers: [{ itemId: mcqItem.id, selectedOptionId: mcqItem.options[0]!.id }],
      })
      .expect(200);

    await prisma.deliveryEnrollment.updateMany({
      where: { deliveryId: deliveries.runningOut, studentId: endedStudent.id },
      data: {
        status: EnrollmentStatus.REMOVED,
        endedAt: new Date(),
        endedById: fixture.admin.id,
      },
    });
    await prisma.user.update({
      where: { id: inactiveStudent.id },
      data: { status: UserStatus.INACTIVE },
    });
  });

  afterEach(async () => {
    if (fixture) {
      for (const assignmentId of assignmentIds) {
        const assignment = await prisma.assignment.findUnique({
          where: { id: assignmentId },
          select: { status: true },
        });
        if (assignment?.status === 'PUBLISHED') {
          await request(app.getHttpServer())
            .post(
              `/api/v1/deliveries/${deliveries.runningOut}/assignments/${assignmentId}/unpublish`,
            )
            .set('Origin', origin)
            .set('Cookie', teacherCookie)
            .expect(200);
        }
      }
      await prisma.$transaction(async (tx) => {
        await tx.submissionAnswer.deleteMany({
          where: { submission: { deliveryId: { in: deliveryIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { deliveryId: { in: deliveryIds } } },
        });
        await tx.submission.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.assignmentItemOption.deleteMany({
          where: {
            item: {
              is: {
                assignment: { is: { deliveryId: { in: deliveryIds } } },
              },
            },
          },
        });
        await tx.assignmentItem.deleteMany({
          where: { assignment: { deliveryId: { in: deliveryIds } } },
        });
        await tx.assignment.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.lessonCompletion.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryEnrollment.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryLessonRelease.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
        await tx.subscription.deleteMany({
          where: { schoolId: { in: [fixture.schoolA.school.id, fixture.schoolB.school.id] } },
        });
        await tx.lesson.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.module.deleteMany({ where: { courseId: { in: courseIds } } });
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
          ...createdTeacherIds,
          ...createdStudentIds,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    courseIds.length = 0;
    deliveryIds.length = 0;
    assignmentIds.length = 0;
    createdTeacherIds.length = 0;
    createdStudentIds.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns only active-stint deliveries and applies progress, nudge, and subscription rules', async () => {
    const url = '/api/v1/dashboard/teacher/deliveries';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Cookie', adminCookie).expect(403);
    await request(app.getHttpServer()).get(url).set('Cookie', studentCookie).expect(403);

    const teacherResponse = await request(app.getHttpServer())
      .get(url)
      .query({ teacherId: secondTeacher.id })
      .set('Cookie', teacherCookie)
      .expect(200);
    expect(teacherResponse.body).toHaveLength(2);
    expect(teacherResponse.body.map((item: { deliveryId: string }) => item.deliveryId)).toEqual([
      deliveries.runningOut,
      deliveries.allReleased,
    ]);
    expect(teacherResponse.body[0]).toMatchObject({
      deliveryId: deliveries.runningOut,
      enrolledStudents: 1,
      averageProgressPercent: 100,
      ungradedSubmissions: 1,
      releasedLessons: 1,
      totalLessons: 3,
      releaseNudge: 'RUNNING_OUT',
      subscriptionEndsOn: addDateDays(today, 30),
    });
    expect(teacherResponse.body[1]).toMatchObject({
      deliveryId: deliveries.allReleased,
      enrolledStudents: 2,
      averageProgressPercent: 33,
      ungradedSubmissions: 0,
      releasedLessons: 3,
      totalLessons: 3,
      releaseNudge: null,
      subscriptionEndsOn: addDateDays(today, 30),
    });

    const secondTeacherResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', secondTeacherCookie)
      .expect(200);
    const secondTeacherDeliveryIds = secondTeacherResponse.body.map(
      (item: { deliveryId: string }) => item.deliveryId,
    );
    expect(secondTeacherDeliveryIds).toEqual([
      deliveries.nothingReleased,
      deliveries.noStudents,
      deliveries.peerOnly,
      deliveries.ends31,
      deliveries.expired,
    ]);
    expect(secondTeacherResponse.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          deliveryId: deliveries.nothingReleased,
          enrolledStudents: 1,
          releaseNudge: 'NOTHING_RELEASED',
        }),
        expect.objectContaining({
          deliveryId: deliveries.noStudents,
          enrolledStudents: 0,
          averageProgressPercent: 0,
          releasedLessons: 1,
          totalLessons: 3,
          releaseNudge: null,
        }),
      ]),
    );
    const boundaryValues = secondTeacherResponse.body.map(
      (item: { courseTitle: string; subscriptionEndsOn: string | null }) => ({
        courseTitle: item.courseTitle,
        subscriptionEndsOn: item.subscriptionEndsOn,
      }),
    );
    expect(boundaryValues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          courseTitle: 'Ends 31 days',
          subscriptionEndsOn: null,
        }),
        expect.objectContaining({
          courseTitle: 'Expired',
          subscriptionEndsOn: null,
        }),
      ]),
    );

    const foreignTeacherResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', foreignTeacherCookie)
      .expect(200);
    expect(foreignTeacherResponse.body).toHaveLength(1);
    expect(foreignTeacherResponse.body[0]).toMatchObject({
      deliveryId: deliveries.foreign,
      schoolId: fixture.schoolB.school.id,
    });
  });

  async function createSubscription(
    schoolId: string,
    courseId: string,
    endDate: string,
  ): Promise<string> {
    const subscription = await prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: dateValue(addDateDays(today, -1)),
        endDate: dateValue(endDate),
        maxDeliveries: 20,
      },
      select: { id: true },
    });
    return subscription.id;
  }

  async function createSubscriptionWithDeliveryForBoundary(
    endDate: string,
    label: string,
  ): Promise<{ courseId: string; deliveryId: string }> {
    const course = await prisma.course.create({
      data: { title: label, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(course.id);
    await createSubscription(fixture.schoolA.school.id, course.id, endDate);
    return {
      courseId: course.id,
      deliveryId: await createDelivery(fixture.schoolA.school.id, course.id, label),
    };
  }

  async function createDelivery(
    schoolId: string,
    courseId: string,
    label: string,
  ): Promise<string> {
    const delivery = await prisma.delivery.create({
      data: {
        schoolId,
        courseId,
        label,
        academicYear: `26${String(deliveryIds.length).padStart(2, '0')}-01`,
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    deliveryIds.push(delivery.id);
    return delivery.id;
  }

  async function createPublishedAssignment(
    deliveryId: string,
    title: string,
    blueprint: typeof textBlueprint | typeof choiceBlueprint,
  ): Promise<string> {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({ title, dueAt: '2099-12-31T23:59:59.000Z', blueprint })
      .expect(201);
    assignmentIds.push(created.body.id);
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${created.body.id}/publish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);
    return created.body.id as string;
  }
});

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
