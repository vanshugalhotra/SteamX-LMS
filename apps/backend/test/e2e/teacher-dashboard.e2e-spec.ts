import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import type { TeacherAssignmentsResponseDto } from '../../src/dashboard/dto/teacher-assignments-response.dto.js';
import type { TeacherStudentsAttentionResponseDto } from '../../src/dashboard/dto/teacher-students-attention-response.dto.js';
import {
  AssignmentStatus,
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
const resubmissionBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain your answer.', config: { maxLength: 2000 } }],
  rubric: null,
  allowResubmission: true,
};

type StudentSchoolFixture = Pick<TwoSchoolFixture['schoolA'], 'school' | 'section'>;

type StudentCreationContext = {
  prisma: PrismaService;
  school: StudentSchoolFixture;
  passwordHash: string;
  createdStudentIds: string[];
};

async function createStudent(context: StudentCreationContext, name: string): Promise<string> {
  const student = await context.prisma.$transaction((tx) =>
    createTestStudent(
      tx,
      context.school.school.id,
      context.school.section.id,
      context.passwordHash,
      name,
    ),
  );
  context.createdStudentIds.push(student.id);
  return student.id;
}

async function enroll(
  prisma: PrismaService,
  schoolId: string,
  deliveryId: string,
  studentId: string,
  enrolledAt: Date,
): Promise<void> {
  await prisma.deliveryEnrollment.create({
    data: { schoolId, deliveryId, studentId, enrolledAt },
  });
}

async function addRelease(
  prisma: PrismaService,
  deliveryId: string,
  lessonId: string,
  schoolId: string,
  courseId: string,
): Promise<void> {
  await prisma.deliveryLessonRelease.create({
    data: { deliveryId, lessonId, schoolId, courseId },
  });
}

async function withFrozenClock<T>(now: Date, action: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  try {
    return await action();
  } finally {
    vi.useRealTimers();
  }
}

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
  let textAssignmentId: string;
  let gradedAssignmentId: string;
  let mcqAssignmentId: string;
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
  const assignmentDeliveryIds = new Map<string, string>();
  const assignmentCookies = new Map<string, string>();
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

    textAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Pending text assignment',
      textBlueprint,
    );
    gradedAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Graded text assignment',
      textBlueprint,
    );
    mcqAssignmentId = await createPublishedAssignment(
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
      await prisma.delivery.updateMany({
        where: { id: { in: deliveryIds }, status: DeliveryStatus.INACTIVE },
        data: { status: DeliveryStatus.ACTIVE },
      });
      for (const assignmentId of assignmentIds) {
        const deliveryId = assignmentDeliveryIds.get(assignmentId) ?? deliveries.runningOut;
        const cookie = assignmentCookies.get(assignmentId) ?? teacherCookie;
        const assignment = await prisma.assignment.findUnique({
          where: { id: assignmentId },
          select: { status: true },
        });
        if (assignment?.status === 'PUBLISHED') {
          await request(app.getHttpServer())
            .post(`/api/v1/deliveries/${deliveryId}/assignments/${assignmentId}/unpublish`)
            .set('Origin', origin)
            .set('Cookie', cookie)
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
    assignmentDeliveryIds.clear();
    assignmentCookies.clear();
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

  it('omits the subscription end notice when the next term starts the day after', async () => {
    const schoolId = fixture.schoolA.school.id;
    const endsOn = addDateDays(today, 10);
    const renewed = await createSubscriptionWithDeliveryForBoundary(endsOn, 'Renewed term');
    const gapRenewed = await createSubscriptionWithDeliveryForBoundary(endsOn, 'Gap renewed term');
    for (const [pair, startsOn] of [
      [renewed, addDateDays(today, 11)],
      [gapRenewed, addDateDays(today, 20)],
    ] as const) {
      await prisma.subscription.create({
        data: {
          schoolId,
          courseId: pair.courseId,
          startDate: dateValue(startsOn),
          endDate: dateValue(addDateDays(today, 200)),
          maxDeliveries: 20,
        },
      });
      await prisma.deliveryTeacher.create({
        data: { schoolId, deliveryId: pair.deliveryId, teacherId: fixture.schoolA.teacher.id },
      });
    }

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/teacher/deliveries')
      .set('Cookie', teacherCookie)
      .expect(200);
    const notices = new Map(
      (response.body as { deliveryId: string; subscriptionEndsOn: string | null }[]).map((item) => [
        item.deliveryId,
        item.subscriptionEndsOn,
      ]),
    );
    expect(notices.get(renewed.deliveryId)).toBeNull();
    expect(notices.get(gapRenewed.deliveryId)).toBe(endsOn);
  });

  it('returns scoped inactive students and overdue students needing attention', async () => {
    const url = '/api/v1/dashboard/teacher/students-attention';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Cookie', adminCookie).expect(403);
    await request(app.getHttpServer()).get(url).set('Cookie', studentCookie).expect(403);

    const fixedNow = new Date();
    const day = 24 * 60 * 60 * 1000;
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const studentContext = {
      prisma,
      school: fixture.schoolA,
      passwordHash,
      createdStudentIds,
    };
    const lessonIds = await prisma.lesson.findMany({
      where: {
        courseId: primaryCourseId,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      orderBy: { position: 'asc' },
      select: { id: true },
    });
    const firstLessonId = lessonIds[0]!.id;

    const inactiveCompletionRecent = await createStudent(studentContext, 'Recent completion');
    const inactiveCompletionOld = await createStudent(studentContext, 'Old completion');
    const inactiveEnrollmentRecent = await createStudent(studentContext, 'Recent enrollment');
    const inactiveEnrollmentOld = await createStudent(studentContext, 'Old enrollment');
    const fullyComplete = await createStudent(studentContext, 'Fully complete');
    const zeroRelease = await createStudent(studentContext, 'Zero released lessons');
    const bothReasons = await createStudent(studentContext, 'Both reasons');
    const oneOverdue = await createStudent(studentContext, 'One overdue');
    const submittedOnTime = await createStudent(studentContext, 'Submitted on time');
    const submittedLate = await createStudent(studentContext, 'Submitted late');
    const enrolledAfterDue = await createStudent(studentContext, 'Enrolled after due date');
    const otherTeacherStudent = await createStudent(studentContext, 'Other teacher student');
    const foreignStudent = fixture.schoolB.student.id;

    const overdueDelivery = await createDelivery(
      fixture.schoolA.school.id,
      primaryCourseId,
      'Attention overdue',
    );
    const inactiveDelivery = await createDelivery(
      fixture.schoolA.school.id,
      primaryCourseId,
      'Attention inactive',
    );
    const zeroReleaseDelivery = await createDelivery(
      fixture.schoolA.school.id,
      primaryCourseId,
      'Attention no releases',
    );
    await prisma.deliveryTeacher.createMany({
      data: [overdueDelivery, inactiveDelivery, zeroReleaseDelivery].map((deliveryId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        teacherId: fixture.schoolA.teacher.id,
      })),
    });
    await addRelease(
      prisma,
      overdueDelivery,
      firstLessonId,
      fixture.schoolA.school.id,
      primaryCourseId,
    );
    await addRelease(
      prisma,
      inactiveDelivery,
      firstLessonId,
      fixture.schoolA.school.id,
      primaryCourseId,
    );

    const recentActivity = new Date(fixedNow.getTime() - 13 * day - 23 * 60 * 60 * 1000);
    const oldActivity = new Date(fixedNow.getTime() - 14 * day - 60 * 60 * 1000);
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.allReleased,
      inactiveCompletionRecent,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.allReleased,
      inactiveCompletionOld,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await prisma.lessonCompletion.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          studentId: inactiveCompletionRecent,
          lessonId: lessonIds[0]!.id,
          courseId: primaryCourseId,
          completedAt: recentActivity,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.allReleased,
          studentId: inactiveCompletionOld,
          lessonId: lessonIds[0]!.id,
          courseId: primaryCourseId,
          completedAt: oldActivity,
        },
      ],
    });

    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.runningOut,
      inactiveEnrollmentRecent,
      recentActivity,
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.runningOut,
      inactiveEnrollmentOld,
      oldActivity,
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.allReleased,
      fullyComplete,
      new Date(fixedNow.getTime() - 20 * day),
    );
    await prisma.lessonCompletion.createMany({
      data: lessonIds.map((lesson) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.allReleased,
        studentId: fullyComplete,
        lessonId: lesson.id,
        courseId: primaryCourseId,
        completedAt: new Date(fixedNow.getTime() - 19 * day),
      })),
    });
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      zeroReleaseDelivery,
      zeroRelease,
      new Date(fixedNow.getTime() - 30 * day),
    );

    await enroll(
      prisma,
      fixture.schoolA.school.id,
      overdueDelivery,
      bothReasons,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      inactiveDelivery,
      bothReasons,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      overdueDelivery,
      oneOverdue,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      overdueDelivery,
      submittedOnTime,
      new Date(fixedNow.getTime() - 30 * day),
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      overdueDelivery,
      submittedLate,
      new Date(fixedNow.getTime() - 30 * day),
    );
    const enrolledAfterDueAt = new Date(fixedNow.getTime() - day);
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      overdueDelivery,
      enrolledAfterDue,
      enrolledAfterDueAt,
    );

    const dueOneDayAgo = new Date(fixedNow.getTime() - day);
    const dueTwoDaysAgo = new Date(fixedNow.getTime() - 2 * day);
    const beforeEnrollmentDue = new Date(fixedNow.getTime() - 31 * day);
    const futureDue = new Date(fixedNow.getTime() + day);
    const dueJustBeforeEnrollment = new Date(enrolledAfterDueAt.getTime() - 1);
    const dueExactlyAtEnrollment = enrolledAfterDueAt;
    const overdueAssignments = await Promise.all([
      createPublishedAssignment(
        overdueDelivery,
        'Attention due one day ago',
        textBlueprint,
        dueOneDayAgo.toISOString(),
      ),
      createPublishedAssignment(
        overdueDelivery,
        'Attention due two days ago',
        textBlueprint,
        dueTwoDaysAgo.toISOString(),
      ),
      createPublishedAssignment(
        overdueDelivery,
        'Attention due before enrollment',
        textBlueprint,
        beforeEnrollmentDue.toISOString(),
      ),
      createPublishedAssignment(
        overdueDelivery,
        'Attention due in future',
        textBlueprint,
        futureDue.toISOString(),
      ),
      createPublishedAssignment(
        overdueDelivery,
        'Attention due just before enrollment',
        textBlueprint,
        dueJustBeforeEnrollment.toISOString(),
      ),
      createPublishedAssignment(
        overdueDelivery,
        'Attention due exactly at enrollment',
        textBlueprint,
        dueExactlyAtEnrollment.toISOString(),
      ),
    ]);
    const draftId = await createDraftAssignment(overdueDelivery, 'Ignored overdue draft');
    await prisma.assignment.update({
      where: { id: draftId },
      data: { dueAt: dueOneDayAgo },
    });
    const unpublishedId = await createPublishedAssignment(
      overdueDelivery,
      'Ignored unpublished overdue assignment',
      textBlueprint,
      dueOneDayAgo.toISOString(),
    );
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${overdueDelivery}/assignments/${unpublishedId}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);

    await prisma.submission.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: overdueDelivery,
          assignmentId: overdueAssignments[1]!,
          studentId: oneOverdue,
        },
        ...[overdueAssignments[0]!, overdueAssignments[1]!].map((assignmentId, index) => ({
          schoolId: fixture.schoolA.school.id,
          deliveryId: overdueDelivery,
          assignmentId,
          studentId: submittedOnTime,
          submittedAt: new Date((index === 0 ? dueOneDayAgo : dueTwoDaysAgo).getTime() - 60_000),
        })),
        ...[overdueAssignments[0]!, overdueAssignments[1]!].map((assignmentId, index) => ({
          schoolId: fixture.schoolA.school.id,
          deliveryId: overdueDelivery,
          assignmentId,
          studentId: submittedLate,
          status: SubmissionStatus.GRADED,
          submittedAt: new Date((index === 0 ? dueOneDayAgo : dueTwoDaysAgo).getTime() + 60_000),
          gradePercent: new Prisma.Decimal(80),
          gradedAt: fixedNow,
          gradedById: fixture.schoolA.teacher.id,
        })),
        ...[bothReasons, oneOverdue, submittedOnTime, submittedLate].flatMap((studentId) =>
          [overdueAssignments[4]!, overdueAssignments[5]!].map((assignmentId) => ({
            schoolId: fixture.schoolA.school.id,
            deliveryId: overdueDelivery,
            assignmentId,
            studentId,
          })),
        ),
      ],
    });
    await prisma.lessonCompletion.createMany({
      data: [submittedOnTime, submittedLate].map((studentId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId: overdueDelivery,
        studentId,
        lessonId: firstLessonId,
        courseId: primaryCourseId,
        completedAt: new Date(fixedNow.getTime() - day),
      })),
    });

    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.peerOnly,
      otherTeacherStudent,
      oldActivity,
    );
    await addRelease(
      prisma,
      deliveries.peerOnly,
      firstLessonId,
      fixture.schoolA.school.id,
      primaryCourseId,
    );
    await addRelease(
      prisma,
      deliveries.foreign,
      firstLessonId,
      fixture.schoolB.school.id,
      primaryCourseId,
    );
    await enroll(
      prisma,
      fixture.schoolB.school.id,
      deliveries.foreign,
      foreignStudent,
      oldActivity,
    );
    await addRelease(
      prisma,
      deliveries.removedStint,
      firstLessonId,
      fixture.schoolA.school.id,
      primaryCourseId,
    );

    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.ACTIVE },
    });
    await addRelease(
      prisma,
      deliveries.inactiveDelivery,
      firstLessonId,
      fixture.schoolA.school.id,
      primaryCourseId,
    );
    const ignoredByRemovedStint = await createStudent(studentContext, 'Removed stint student');
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.removedStint,
      ignoredByRemovedStint,
      oldActivity,
    );
    const ignoredByInactiveDelivery = await createStudent(
      studentContext,
      'Inactive delivery student',
    );
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.inactiveDelivery,
      ignoredByInactiveDelivery,
      oldActivity,
    );
    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.INACTIVE },
    });
    await prisma.deliveryEnrollment.updateMany({
      where: {
        deliveryId: deliveries.runningOut,
        studentId: { in: [inactiveStudent.id, endedStudent.id] },
      },
      data: { enrolledAt: new Date(fixedNow.getTime() - 30 * day) },
    });
    const exactBoundary = await createStudent(studentContext, 'Exactly fourteen days');
    await enroll(
      prisma,
      fixture.schoolA.school.id,
      deliveries.runningOut,
      exactBoundary,
      new Date(fixedNow.getTime() - 14 * day),
    );

    const response = await withFrozenClock(fixedNow, () =>
      request(app.getHttpServer())
        .get(url)
        .query({ teacherId: secondTeacher.id })
        .set('Cookie', teacherCookie)
        .expect(200),
    );

    const items = response.body.items as Array<{
      studentId: string;
      deliveryId: string;
      reason: string;
      lastActivityAt: string | null;
      overdueCount: number | null;
    }>;
    const findItem = (studentId: string, deliveryId: string) =>
      items.find((item) => item.studentId === studentId && item.deliveryId === deliveryId);
    expect(findItem(inactiveCompletionRecent, deliveries.allReleased)).toBeUndefined();
    expect(findItem(inactiveCompletionOld, deliveries.allReleased)).toMatchObject({
      reason: 'INACTIVE',
      lastActivityAt: oldActivity.toISOString(),
      overdueCount: null,
    });
    expect(findItem(inactiveEnrollmentRecent, deliveries.runningOut)).toBeUndefined();
    expect(findItem(inactiveEnrollmentOld, deliveries.runningOut)).toMatchObject({
      reason: 'INACTIVE',
      lastActivityAt: oldActivity.toISOString(),
    });
    expect(findItem(fullyComplete, deliveries.allReleased)).toBeUndefined();
    expect(findItem(zeroRelease, zeroReleaseDelivery)).toBeUndefined();
    expect(findItem(bothReasons, overdueDelivery)).toMatchObject({
      reason: 'OVERDUE_NOT_SUBMITTED',
      overdueCount: 2,
      lastActivityAt: null,
    });
    expect(findItem(bothReasons, inactiveDelivery)).toMatchObject({
      reason: 'INACTIVE',
      overdueCount: null,
      lastActivityAt: new Date(fixedNow.getTime() - 30 * day).toISOString(),
    });
    expect(findItem(oneOverdue, overdueDelivery)?.overdueCount).toBe(1);
    expect(findItem(submittedOnTime, overdueDelivery)).toBeUndefined();
    expect(findItem(submittedLate, overdueDelivery)).toBeUndefined();
    expect(findItem(enrolledAfterDue, overdueDelivery)).toBeUndefined();
    expect(findItem(exactBoundary, deliveries.runningOut)).toBeUndefined();
    expect(findItem(otherTeacherStudent, deliveries.peerOnly)).toBeUndefined();
    expect(findItem(foreignStudent, deliveries.foreign)).toBeUndefined();
    expect(findItem(ignoredByRemovedStint, deliveries.removedStint)).toBeUndefined();
    expect(findItem(ignoredByInactiveDelivery, deliveries.inactiveDelivery)).toBeUndefined();
    expect(findItem(inactiveStudent.id, deliveries.runningOut)).toBeUndefined();
    expect(findItem(endedStudent.id, deliveries.runningOut)).toBeUndefined();
    expect(
      items.filter((item) => item.studentId === bothReasons).map((item) => item.deliveryId),
    ).toHaveLength(2);
    expect(
      items.filter((item) => item.reason === 'OVERDUE_NOT_SUBMITTED').map((item) => item.studentId),
    ).toEqual([bothReasons, oneOverdue]);
    const inactiveActivityTimes = items
      .filter((item) => item.reason === 'INACTIVE')
      .map((item) => item.lastActivityAt);
    expect(inactiveActivityTimes).toEqual(
      [...inactiveActivityTimes].sort((left, right) => (left ?? '').localeCompare(right ?? '')),
    );

    const peerResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', secondTeacherCookie)
      .expect(200);
    expect(peerResponse.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          studentId: otherTeacherStudent,
          deliveryId: deliveries.peerOnly,
        }),
      ]),
    );
    const foreignResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', foreignTeacherCookie)
      .expect(200);
    expect(foreignResponse.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ studentId: foreignStudent, deliveryId: deliveries.foreign }),
      ]),
    );
  });

  it('does not flag students as overdue for assignments they cannot see', async () => {
    const day = 24 * 60 * 60 * 1000;
    const schoolId = fixture.schoolA.school.id;
    const studentContext = {
      prisma,
      school: fixture.schoolA,
      passwordHash: await new PasswordService().hash(TENANCY_TEST_PASSWORD),
      createdStudentIds,
    };
    const [releasedLesson, unreleasedLesson] = await prisma.lesson.findMany({
      where: {
        courseId: primaryCourseId,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      orderBy: { position: 'asc' },
      select: { id: true },
      take: 2,
    });
    const deliveryId = await createDelivery(schoolId, primaryCourseId, 'Hidden overdue');
    await prisma.deliveryTeacher.create({
      data: { schoolId, deliveryId, teacherId: fixture.schoolA.teacher.id },
    });
    await addRelease(prisma, deliveryId, releasedLesson!.id, schoolId, primaryCourseId);
    const student = await createStudent(studentContext, 'Hidden overdue student');
    await enroll(prisma, schoolId, deliveryId, student, new Date(Date.now() - 30 * day));
    await prisma.lessonCompletion.create({
      data: {
        schoolId,
        deliveryId,
        studentId: student,
        lessonId: releasedLesson!.id,
        courseId: primaryCourseId,
      },
    });
    const hidden = await prisma.assignment.create({
      data: {
        schoolId,
        deliveryId,
        courseId: primaryCourseId,
        lessonId: unreleasedLesson!.id,
        title: 'Anchored to an unreleased lesson',
        status: AssignmentStatus.PUBLISHED,
        publishedAt: new Date(Date.now() - 2 * day),
        dueAt: new Date(Date.now() - day),
      },
      select: { id: true },
    });
    assignmentIds.push(hidden.id);
    assignmentDeliveryIds.set(hidden.id, deliveryId);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/teacher/students-attention')
      .set('Cookie', teacherCookie)
      .expect(200);
    const items = (response.body as TeacherStudentsAttentionResponseDto).items;
    expect(items.filter((item) => item.studentId === student)).toEqual([]);
  });

  it('leaves assignments students cannot see out of due-soon and overdue', async () => {
    const day = 24 * 60 * 60 * 1000;
    const schoolId = fixture.schoolA.school.id;
    const [releasedLesson, unreleasedLesson] = await prisma.lesson.findMany({
      where: {
        courseId: primaryCourseId,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      orderBy: { position: 'asc' },
      select: { id: true },
      take: 2,
    });
    const deliveryId = await createDelivery(schoolId, primaryCourseId, 'Hidden deadlines');
    await prisma.deliveryTeacher.create({
      data: { schoolId, deliveryId, teacherId: fixture.schoolA.teacher.id },
    });
    await addRelease(prisma, deliveryId, releasedLesson!.id, schoolId, primaryCourseId);
    await enroll(
      prisma,
      schoolId,
      deliveryId,
      fixture.schoolA.student.id,
      new Date(Date.now() - 30 * day),
    );

    const create = async (title: string, dueAt: Date, lessonId: string) => {
      const assignment = await prisma.assignment.create({
        data: {
          schoolId,
          deliveryId,
          courseId: primaryCourseId,
          lessonId,
          title,
          status: AssignmentStatus.PUBLISHED,
          publishedAt: new Date(Date.now() - 2 * day),
          dueAt,
        },
        select: { id: true },
      });
      assignmentIds.push(assignment.id);
      assignmentDeliveryIds.set(assignment.id, deliveryId);
      return assignment.id;
    };
    const soon = new Date(Date.now() + day);
    const past = new Date(Date.now() - day);
    const visibleSoon = await create('Visible soon', soon, releasedLesson!.id);
    const visiblePast = await create('Visible past', past, releasedLesson!.id);
    const hiddenSoon = await create('Hidden soon', soon, unreleasedLesson!.id);
    const hiddenPast = await create('Hidden past', past, unreleasedLesson!.id);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/teacher/assignments')
      .set('Cookie', teacherCookie)
      .expect(200);
    const body = response.body as TeacherAssignmentsResponseDto;
    const dueSoonIds = body.dueSoon.items.map(({ assignmentId }) => assignmentId);
    const overdueIds = body.overdue.items.map(({ assignmentId }) => assignmentId);
    expect(dueSoonIds).toContain(visibleSoon);
    expect(dueSoonIds).not.toContain(hiddenSoon);
    expect(overdueIds).toContain(visiblePast);
    expect(overdueIds).not.toContain(hiddenPast);
  });

  it('orders inactive students by oldest activity and returns ten items with the full total', async () => {
    const fixedNow = new Date();
    const day = 24 * 60 * 60 * 1000;
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const students = await Promise.all(
      Array.from({ length: 11 }, async (_, index) => {
        const student = await prisma.$transaction((tx) =>
          createTestStudent(
            tx,
            fixture.schoolA.school.id,
            fixture.schoolA.section.id,
            passwordHash,
            `Attention cap ${String(index).padStart(2, '0')}`,
          ),
        );
        createdStudentIds.push(student.id);
        await prisma.deliveryEnrollment.create({
          data: {
            schoolId: fixture.schoolA.school.id,
            deliveryId: deliveries.allReleased,
            studentId: student.id,
            enrolledAt: new Date(fixedNow.getTime() - (20 + index) * day),
          },
        });
        return student.id;
      }),
    );

    const response = await withFrozenClock(fixedNow, () =>
      request(app.getHttpServer())
        .get('/api/v1/dashboard/teacher/students-attention')
        .set('Cookie', teacherCookie)
        .expect(200),
    );
    expect(response.body.total).toBe(11);
    expect(response.body.items).toHaveLength(10);
    expect(response.body.items.map((item: { studentId: string }) => item.studentId)).toEqual(
      students.slice(1).reverse(),
    );
  });

  it('returns only active students submissions in active teacher deliveries, ordered and capped', async () => {
    const toGradeUrl = '/api/v1/dashboard/teacher/to-grade';
    const assignmentsUrl = '/api/v1/dashboard/teacher/assignments';
    for (const url of [toGradeUrl, assignmentsUrl]) {
      await request(app.getHttpServer()).get(url).expect(401);
      await request(app.getHttpServer()).get(url).set('Cookie', adminCookie).expect(403);
      await request(app.getHttpServer()).get(url).set('Cookie', studentCookie).expect(403);
    }

    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.runningOut,
        teacherId: secondTeacher.id,
      },
    });

    const fixedNow = new Date();
    const resubmissionAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Late resubmission',
      resubmissionBlueprint,
      new Date(fixedNow.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    );
    const resubmissionItem = await prisma.assignmentItem.findFirstOrThrow({
      where: { assignmentId: resubmissionAssignmentId },
      select: { id: true },
    });
    await prisma.assignment.update({
      where: { id: resubmissionAssignmentId },
      data: { dueAt: new Date(fixedNow.getTime() - 60 * 60 * 1000) },
    });
    const submissionUrl = `/api/v1/learning/deliveries/${deliveries.runningOut}/assignments/${resubmissionAssignmentId}/submission`;
    await request(app.getHttpServer())
      .put(submissionUrl)
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .send({ answers: [{ itemId: resubmissionItem.id, answerText: 'First.' }] })
      .expect(200);
    const firstSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: resubmissionAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { submittedAt: true },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    await request(app.getHttpServer())
      .put(submissionUrl)
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .send({ answers: [{ itemId: resubmissionItem.id, answerText: 'Second.' }] })
      .expect(200);

    const unpublishedAssignmentId = await createPublishedAssignment(
      deliveries.runningOut,
      'Unpublished submission',
      textBlueprint,
    );
    await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.runningOut,
        assignmentId: unpublishedAssignmentId,
        studentId: fixture.schoolA.student.id,
      },
    });
    await request(app.getHttpServer())
      .post(
        `/api/v1/deliveries/${deliveries.runningOut}/assignments/${unpublishedAssignmentId}/unpublish`,
      )
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);

    const cappedAssignmentIds = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        createPublishedAssignment(
          deliveries.runningOut,
          `Capped assignment ${index} ${randomUUID()}`,
          textBlueprint,
        ),
      ),
    );
    await prisma.submission.createMany({
      data: cappedAssignmentIds.map((assignmentId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.runningOut,
        assignmentId,
        studentId: fixture.schoolA.student.id,
      })),
    });

    const peerOnlySubmissionId = await createScopedSubmission(
      deliveries.peerOnly,
      fixture.schoolA.school.id,
      fixture.schoolA.student.id,
      secondTeacherCookie,
    );
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.removedStint,
        teacherId: secondTeacher.id,
      },
    });
    const removedStintSubmissionId = await createScopedSubmission(
      deliveries.removedStint,
      fixture.schoolA.school.id,
      fixture.schoolA.student.id,
      secondTeacherCookie,
    );

    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.ACTIVE },
    });
    const inactiveDeliverySubmissionId = await createScopedSubmission(
      deliveries.inactiveDelivery,
      fixture.schoolA.school.id,
      fixture.schoolA.student.id,
      teacherCookie,
    );
    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.INACTIVE },
    });

    const foreignSubmissionId = await createScopedSubmission(
      deliveries.foreign,
      fixture.schoolB.school.id,
      fixture.schoolB.student.id,
      foreignTeacherCookie,
    );

    const response = await request(app.getHttpServer())
      .get(toGradeUrl)
      .query({ teacherId: secondTeacher.id })
      .set('Cookie', teacherCookie)
      .expect(200);
    expect(response.body.total).toBe(11);
    expect(response.body.items).toHaveLength(10);
    const excludedSubmissionIds = [
      peerOnlySubmissionId,
      removedStintSubmissionId,
      inactiveDeliverySubmissionId,
      foreignSubmissionId,
    ];
    const returnedSubmissionIds = response.body.items.map(
      (item: { submissionId: string }) => item.submissionId,
    );
    expect(
      returnedSubmissionIds.filter((id: string) => excludedSubmissionIds.includes(id)),
    ).toEqual([]);
    expect(response.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ assignmentId: unpublishedAssignmentId }),
        expect.objectContaining({
          assignmentId: resubmissionAssignmentId,
          isLate: true,
        }),
        expect.objectContaining({
          assignmentId: textAssignmentId,
          isLate: false,
        }),
      ]),
    );
    const excludedAssignmentIds = [gradedAssignmentId, mcqAssignmentId];
    const returnedAssignmentIds = response.body.items.map(
      (item: { assignmentId: string }) => item.assignmentId,
    );
    expect(
      returnedAssignmentIds.filter((id: string) => excludedAssignmentIds.includes(id)),
    ).toEqual([]);

    const latestResubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: resubmissionAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true, submittedAt: true },
    });
    expect(latestResubmission.submittedAt.getTime()).toBeGreaterThan(
      firstSubmission.submittedAt.getTime(),
    );
    const latestResubmissionItem = response.body.items.find(
      (item: { assignmentId: string }) => item.assignmentId === resubmissionAssignmentId,
    ) as { submissionId: string; submittedAt: string };
    expect(latestResubmissionItem).toMatchObject({
      submissionId: latestResubmission.id,
      submittedAt: latestResubmission.submittedAt.toISOString(),
    });

    const expectedSubmissionIds = await prisma.submission.findMany({
      where: {
        deliveryId: deliveries.runningOut,
        studentId: fixture.schoolA.student.id,
        status: SubmissionStatus.SUBMITTED,
      },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    expect(response.body.items.map((item: { submissionId: string }) => item.submissionId)).toEqual(
      expectedSubmissionIds.slice(0, 10).map(({ id }) => id),
    );

    const coTeacherResponse = await request(app.getHttpServer())
      .get(toGradeUrl)
      .set('Cookie', secondTeacherCookie)
      .expect(200);
    expect(coTeacherResponse.body.total).toBe(13);

    const foreignTeacherResponse = await request(app.getHttpServer())
      .get(toGradeUrl)
      .set('Cookie', foreignTeacherCookie)
      .expect(200);
    expect(foreignTeacherResponse.body.total).toBe(1);
    expect(foreignTeacherResponse.body.items[0].submissionId).toBe(foreignSubmissionId);
  });

  it('returns assignment cutoff lists, grouped active-student counts, and capped drafts', async () => {
    const fixedNow = new Date();
    const day = 24 * 60 * 60 * 1000;
    const dueSoonIncludedAt = new Date(fixedNow.getTime() + 6 * day + 23 * 60 * 60 * 1000);
    const dueSoonExcludedAt = new Date(fixedNow.getTime() + 7 * day + 60 * 60 * 1000);
    const overdueIncludedAt = new Date(fixedNow.getTime() - 13 * day - 23 * 60 * 60 * 1000);
    const overdueExcludedAt = new Date(fixedNow.getTime() - 14 * day - 60 * 60 * 1000);

    await prisma.assignment.update({
      where: { id: textAssignmentId },
      data: { dueAt: dueSoonIncludedAt },
    });
    const updatedDueSoonAssignment = await prisma.assignment.findUniqueOrThrow({
      where: { id: textAssignmentId },
      select: { dueAt: true, status: true },
    });
    expect(updatedDueSoonAssignment).toMatchObject({
      dueAt: dueSoonIncludedAt,
      status: 'PUBLISHED',
    });
    const dueSoonExcludedId = await createPublishedAssignment(
      deliveries.runningOut,
      'Due just outside the window',
      textBlueprint,
      dueSoonExcludedAt.toISOString(),
    );
    const gradedDueSoonId = await createPublishedAssignment(
      deliveries.allReleased,
      'Graded due-soon assignment',
      textBlueprint,
      new Date(fixedNow.getTime() + 6 * day + 22 * 60 * 60 * 1000).toISOString(),
    );
    const gradedDueSoonSubmission = await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.allReleased,
        assignmentId: gradedDueSoonId,
        studentId: fixture.schoolA.student.id,
      },
      select: { id: true },
    });
    await prisma.submission.update({
      where: { id: gradedDueSoonSubmission.id },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(75),
        gradedAt: fixedNow,
        gradedById: fixture.schoolA.teacher.id,
      },
    });
    const overdueIncludedId = await createPublishedAssignment(
      deliveries.runningOut,
      'Overdue within the window',
      textBlueprint,
      overdueIncludedAt.toISOString(),
    );
    const recentOverdueId = await createPublishedAssignment(
      deliveries.runningOut,
      'Recently overdue',
      textBlueprint,
      new Date(fixedNow.getTime() - 2 * day).toISOString(),
    );
    const overdueExcludedId = await createPublishedAssignment(
      deliveries.runningOut,
      'Overdue outside the window',
      textBlueprint,
      overdueExcludedAt.toISOString(),
    );
    const fullySubmittedOverdueId = await createPublishedAssignment(
      deliveries.runningOut,
      'Overdue but complete',
      textBlueprint,
      overdueIncludedAt.toISOString(),
    );
    await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.runningOut,
        assignmentId: fullySubmittedOverdueId,
        studentId: fixture.schoolA.student.id,
      },
    });

    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.noStudents,
        teacherId: fixture.schoolA.teacher.id,
      },
    });
    const zeroEnrollmentOverdueId = await createPublishedAssignment(
      deliveries.noStudents,
      'Overdue without enrollments',
      textBlueprint,
      overdueIncludedAt.toISOString(),
    );

    const draftIds = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        createDraftAssignment(deliveries.runningOut, `Dashboard draft ${index} ${randomUUID()}`),
      ),
    );
    const draftCreatedAts = draftIds.map(
      (_, index) => new Date(fixedNow.getTime() - index * 60 * 60 * 1000),
    );
    await Promise.all(
      draftIds.map((id, index) =>
        prisma.assignment.update({
          where: { id },
          data: { createdAt: draftCreatedAts[index] },
        }),
      ),
    );
    const unpublishedId = await createPublishedAssignment(
      deliveries.runningOut,
      'Assignment hidden from dashboard',
      textBlueprint,
    );
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveries.runningOut}/assignments/${unpublishedId}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/teacher/assignments')
      .set('Cookie', teacherCookie)
      .expect(200);
    expect(response.body.dueSoon.total).toBe(2);
    expect(response.body.dueSoon.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          assignmentId: textAssignmentId,
          submittedCount: 1,
          enrolledCount: 1,
          dueAt: dueSoonIncludedAt.toISOString(),
        }),
        expect.objectContaining({
          assignmentId: gradedDueSoonId,
          submittedCount: 1,
          enrolledCount: 2,
        }),
      ]),
    );
    expect(
      response.body.dueSoon.items.map((item: { assignmentId: string }) => item.assignmentId),
    ).toEqual([gradedDueSoonId, textAssignmentId]);
    expect(
      response.body.dueSoon.items.map((item: { assignmentId: string }) => item.assignmentId),
    ).not.toContain(dueSoonExcludedId);
    expect(response.body.overdue.total).toBe(2);
    expect(
      response.body.overdue.items.map((item: { assignmentId: string }) => item.assignmentId),
    ).toEqual([recentOverdueId, overdueIncludedId]);
    const excludedOverdueIds = [
      overdueExcludedId,
      fullySubmittedOverdueId,
      zeroEnrollmentOverdueId,
    ];
    const returnedOverdueIds = response.body.overdue.items.map(
      (item: { assignmentId: string }) => item.assignmentId,
    );
    expect(returnedOverdueIds.filter((id: string) => excludedOverdueIds.includes(id))).toEqual([]);
    expect(response.body.drafts.total).toBe(6);
    expect(response.body.drafts.items).toHaveLength(5);
    expect(
      response.body.drafts.items.map((item: { assignmentId: string }) => item.assignmentId),
    ).toEqual(draftIds.slice(0, 5));
    expect(response.body.drafts.items[0].createdAt).toBe(draftCreatedAts[0]!.toISOString());
    expect(
      response.body.drafts.items.map((item: { assignmentId: string }) => item.assignmentId),
    ).not.toContain(unpublishedId);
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
    blueprint: typeof textBlueprint | typeof choiceBlueprint | typeof resubmissionBlueprint,
    dueAt = '2099-12-31T23:59:59.000Z',
    cookie = teacherCookie,
  ): Promise<string> {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ title, dueAt, blueprint })
      .expect(201);
    assignmentIds.push(created.body.id);
    assignmentDeliveryIds.set(created.body.id as string, deliveryId);
    assignmentCookies.set(created.body.id as string, cookie);
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${created.body.id}/publish`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .expect(200);
    return created.body.id as string;
  }

  async function createDraftAssignment(deliveryId: string, title: string): Promise<string> {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({ title, blueprint: textBlueprint })
      .expect(201);
    assignmentIds.push(created.body.id);
    assignmentDeliveryIds.set(created.body.id as string, deliveryId);
    assignmentCookies.set(created.body.id as string, teacherCookie);
    return created.body.id as string;
  }

  async function createScopedSubmission(
    deliveryId: string,
    schoolId: string,
    studentId: string,
    cookie: string,
  ): Promise<string> {
    await prisma.deliveryEnrollment.create({
      data: { schoolId, deliveryId, studentId },
    });
    const assignmentId = await createPublishedAssignment(
      deliveryId,
      `Scoped submission ${randomUUID()}`,
      textBlueprint,
      undefined,
      cookie,
    );
    const submission = await prisma.submission.create({
      data: { schoolId, deliveryId, assignmentId, studentId },
      select: { id: true },
    });
    return submission.id;
  }
});

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
