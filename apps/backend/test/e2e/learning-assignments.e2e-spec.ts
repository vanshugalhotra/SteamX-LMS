/** Covers student assignment visibility, own-submission reads, and access ordering. */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { vi } from 'vitest';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  AssignmentStatus,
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
import { createTestApp, getTestStorageService } from '../support/create-test-app.js';
import { InMemoryStorageService } from '../support/in-memory-storage.service.js';
import { StudentSubmissionsRepository } from '../../src/learning/assignments/submissions/student-submissions.repository.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';

const futureDueDate = '2099-12-31T23:59:59.000Z';

describe('Student assignment reads (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: InMemoryStorageService;
  let setupClient: PrismaClient;
  let setupPool: Pool;
  let fixture: TwoSchoolFixture;
  let otherStudent: TestUserFixture;
  let unenrolledStudent: TestUserFixture;
  let origin: string;
  let studentCookie: string;
  let unenrolledCookie: string;
  let teacherCookie: string;
  let foreignTeacherCookie: string;
  let foreignStudentCookie: string;
  let adminCookie: string;
  let deliveryId: string;
  let otherDeliveryId: string;
  let courseId: string;
  let moduleId: string;
  let lessonId: string;
  let archivedLessonId: string;
  let unreleasedLessonId: string;
  let teacherOnlyLessonId: string;
  let subscriptionId: string;
  let foreignSubscriptionId: string;
  let foreignDeliveryId: string;
  let revokePermissions: (() => Promise<void>) | undefined;
  let ownEnrollmentId: string;
  const courseIds: string[] = [];
  const deliveryIds: string[] = [];
  const assignmentIds: string[] = [];
  const createdStudentIds: string[] = [];
  const createdTeacherIds: string[] = [];

  let moduleAssignmentId: string;
  let submittedAssignmentId: string;
  let gradedAssignmentId: string;
  let mcqAssignmentId: string;
  let lateAssignmentId: string;
  let lateNoSubmissionAssignmentId: string;
  let unpublishedAssignmentId: string;
  let draftAssignmentId: string;
  let unreleasedAssignmentId: string;
  let archivedAssignmentId: string;
  let otherDeliveryAssignmentId: string;
  let courseAssignmentId: string;
  let foreignAssignmentId: string;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('Student assignment e2e tests require DATABASE_URL.');
    }
    setupPool = new Pool({ connectionString: databaseUrl });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    await setupClient.$connect();
    const [teacherPermissions, adminPermissions] = await Promise.all([
      grantPermissions(setupClient, 'teacher', [
        PERMISSION.ASSIGNMENT_MANAGE,
        PERMISSION.LEARNING_READ,
        PERMISSION.SUBMISSION_GRADE,
      ]),
      grantPermissions(setupClient, 'admin', [PERMISSION.LEARNING_READ]),
    ]);
    revokePermissions = async () => {
      await Promise.all([teacherPermissions.revoke(), adminPermissions.revoke()]);
    };

    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    storage = getTestStorageService(app);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Student assignment e2e tests require a configured CORS_ORIGINS entry.');
    }
    fixture = await createTwoSchoolFixture(prisma);

    const course = await prisma.course.create({
      data: { title: `Student assignment ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseId = course.id;
    courseIds.push(courseId);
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
    deliveryId = await createDelivery(fixture.schoolA.school.id);
    otherDeliveryId = await createDelivery(fixture.schoolA.school.id);
    const foreignCourse = await prisma.course.create({
      data: { title: `Foreign student assignment ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(foreignCourse.id);
    const foreignSubscription = await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolB.school.id,
        courseId: foreignCourse.id,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 100,
      },
      select: { id: true },
    });
    foreignSubscriptionId = foreignSubscription.id;
    const foreignDelivery = await prisma.delivery.create({
      data: {
        schoolId: fixture.schoolB.school.id,
        courseId: foreignCourse.id,
        label: `Foreign assignment delivery ${randomUUID()}`,
        academicYear: '2502-03',
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    foreignDeliveryId = foreignDelivery.id;
    deliveryIds.push(foreignDeliveryId);

    const module = await prisma.module.create({
      data: {
        courseId,
        title: `Student assignment module ${randomUUID()}`,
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
        {
          courseId,
          moduleId,
          title: `Unreleased lesson ${randomUUID()}`,
          position: 3,
          status: ContentStatus.ACTIVE,
          audience: LessonAudience.STUDENT,
        },
        {
          courseId,
          moduleId,
          title: `Teacher-only lesson ${randomUUID()}`,
          position: 4,
          status: ContentStatus.ACTIVE,
          audience: LessonAudience.STUDENT,
        },
      ],
      select: { id: true },
    });
    lessonId = lessons[0]!.id;
    archivedLessonId = lessons[1]!.id;
    unreleasedLessonId = lessons[2]!.id;
    teacherOnlyLessonId = lessons[3]!.id;
    await prisma.deliveryLessonRelease.createMany({
      data: [lessonId, archivedLessonId, teacherOnlyLessonId].map((releasedLessonId) => ({
        deliveryId,
        lessonId: releasedLessonId,
        schoolId: fixture.schoolA.school.id,
        courseId,
      })),
    });
    await prisma.deliveryTeacher.createMany({
      data: [deliveryId, otherDeliveryId].map((targetDeliveryId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId: targetDeliveryId,
        teacherId: fixture.schoolA.teacher.id,
      })),
    });
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolB.school.id,
        deliveryId: foreignDeliveryId,
        teacherId: fixture.schoolB.teacher.id,
      },
    });

    const hash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    otherStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        hash,
        'Student assignment peer',
      ),
    );
    unenrolledStudent = await prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        hash,
        'Unenrolled assignment student',
      ),
    );
    createdStudentIds.push(otherStudent.id, unenrolledStudent.id);

    const enrollment = await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: fixture.schoolA.student.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
      select: { id: true },
    });
    ownEnrollmentId = enrollment.id;
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: otherStudent.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
    });

    [
      studentCookie,
      unenrolledCookie,
      teacherCookie,
      foreignTeacherCookie,
      foreignStudentCookie,
      adminCookie,
    ] = await Promise.all([
      loginAsCookie(app, fixture.schoolA.student),
      loginAsCookie(app, unenrolledStudent),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolB.teacher),
      loginAsCookie(app, fixture.schoolB.student),
      loginAsCookie(app, fixture.admin),
    ]);

    await prisma.lesson.update({
      where: { id: archivedLessonId },
      data: { status: ContentStatus.ARCHIVED },
    });
    moduleAssignmentId = await createPublishedAssignment({
      title: 'Module anchor assignment',
      moduleId,
      dueAt: '2099-12-28T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'Module response.' }], rubric: null },
    });
    courseAssignmentId = await createPublishedAssignment({
      title: 'Course-level assignment',
      dueAt: '2099-12-26T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'Course-wide response.' }], rubric: null },
    });
    submittedAssignmentId = await createPublishedAssignment({
      title: 'Submitted assignment',
      lessonId,
      dueAt: '2099-12-29T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'Answer one.' }], rubric: null },
    });
    gradedAssignmentId = await createPublishedAssignment({
      title: 'Graded assignment',
      lessonId,
      dueAt: '2099-12-30T00:00:00.000Z',
      blueprint: {
        allowResubmission: true,
        items: [
          { type: 'TEXT', prompt: 'First prompt.' },
          {
            type: 'FILE_UPLOAD',
            prompt: 'Upload your work.',
            config: { maxFiles: 2, maxSizeMb: 10, allowedTypes: ['PDF'] },
          },
        ],
        rubric: [
          { name: 'Knowledge', description: 'Shows subject knowledge.' },
          { name: 'Thinking', description: 'Explains reasoning.' },
          { name: 'Application', description: 'Applies concepts.' },
          { name: 'Communication', description: 'Communicates clearly.' },
        ],
      },
    });
    mcqAssignmentId = await createPublishedAssignment({
      title: 'Choice assignment',
      lessonId,
      dueAt: '2099-12-27T00:00:00.000Z',
      blueprint: {
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose one.',
            options: [
              { text: 'First option', isCorrect: true },
              { text: 'Second option', isCorrect: false },
            ],
          },
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose another.',
            options: [
              { text: 'Third option', isCorrect: false },
              { text: 'Fourth option', isCorrect: true },
            ],
          },
        ],
        rubric: null,
      },
    });
    lateAssignmentId = await createPublishedAssignment({
      title: 'Late assignment',
      dueAt: '2000-01-01T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'Late response.' }], rubric: null },
    });
    lateNoSubmissionAssignmentId = await createPublishedAssignment({
      title: 'Late and not submitted',
      dueAt: '2000-01-01T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'No response yet.' }], rubric: null },
    });
    unpublishedAssignmentId = await createPublishedAssignment({
      title: 'Will be unpublished',
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Hidden later.' }], rubric: null },
    });
    draftAssignmentId = await createDraftAssignment();
    unreleasedAssignmentId = await createPublishedAssignment({
      title: 'Unreleased lesson assignment',
      lessonId: unreleasedLessonId,
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Hidden until released.' }], rubric: null },
    });
    archivedAssignmentId = await createPublishedAssignment({
      title: 'Archived lesson assignment',
      lessonId: archivedLessonId,
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Archived lesson.' }], rubric: null },
    });
    // A published assignment cannot anchor a TEACHER_ONLY lesson (DB trigger), so none is created here.
    await prisma.lesson.update({
      where: { id: teacherOnlyLessonId },
      data: { audience: LessonAudience.TEACHER_ONLY },
    });
    otherDeliveryAssignmentId = await createPublishedAssignment(
      {
        title: 'Other delivery assignment',
        dueAt: futureDueDate,
        blueprint: { items: [{ type: 'TEXT', prompt: 'Other delivery.' }], rubric: null },
      },
      otherDeliveryId,
    );
    foreignAssignmentId = await createPublishedAssignment(
      {
        title: 'Foreign school assignment',
        dueAt: futureDueDate,
        blueprint: { items: [{ type: 'TEXT', prompt: 'Foreign assignment.' }], rubric: null },
      },
      foreignDeliveryId,
      foreignTeacherCookie,
    );

    await createSubmission(submittedAssignmentId, fixture.schoolA.student.id);
    await createSubmission(gradedAssignmentId, fixture.schoolA.student.id, {
      graded: true,
      answers: [{ itemIndex: 0, answerText: 'My explanation.' }],
      fileItemIndex: 1,
    });
    await createSubmission(mcqAssignmentId, fixture.schoolA.student.id, {
      answers: [{ itemIndex: 0, selectedOptionIndex: 0 }],
      autoGraded: true,
    });
    await createSubmission(lateAssignmentId, fixture.schoolA.student.id);
    await createSubmission(unpublishedAssignmentId, fixture.schoolA.student.id);
    await createSubmission(moduleAssignmentId, otherStudent.id);
  });

  afterAll(async () => {
    if (prisma && deliveryIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        const allAssignmentIds = assignmentIds;
        await tx.submissionAnswer.deleteMany({
          where: { submission: { assignmentId: { in: allAssignmentIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { assignmentId: { in: allAssignmentIds } } },
        });
        await tx.submission.deleteMany({ where: { assignmentId: { in: allAssignmentIds } } });
        await tx.assignment.updateMany({
          where: { id: { in: allAssignmentIds }, status: AssignmentStatus.PUBLISHED },
          data: { status: AssignmentStatus.UNPUBLISHED },
        });
        await tx.assignmentItemOption.deleteMany({
          where: { item: { is: { assignmentId: { in: allAssignmentIds } } } },
        });
        await tx.assignmentItem.deleteMany({ where: { assignmentId: { in: allAssignmentIds } } });
        await tx.assignment.deleteMany({ where: { id: { in: allAssignmentIds } } });
        await tx.deliveryLessonRelease.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryEnrollment.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
        await tx.subscription.deleteMany({
          where: { id: { in: [subscriptionId, foreignSubscriptionId] } },
        });
        await tx.lesson.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.module.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.course.deleteMany({ where: { id: { in: courseIds } } });
      });
    }
    if (fixture) {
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
    await revokePermissions?.();
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  function createDelivery(schoolId: string): Promise<string> {
    return prisma.delivery
      .create({
        data: {
          schoolId,
          courseId,
          label: `Student assignment ${randomUUID()}`,
          academicYear: `${2500 + deliveryIds.length}-01`,
          status: DeliveryStatus.ACTIVE,
        },
        select: { id: true },
      })
      .then(({ id }) => {
        deliveryIds.push(id);
        return id;
      });
  }

  async function createPublishedAssignment(
    body: Record<string, unknown>,
    targetDeliveryId = deliveryId,
    cookie = teacherCookie,
  ): Promise<string> {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${targetDeliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    assignmentIds.push(created.body.id);
    const published = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${targetDeliveryId}/assignments/${created.body.id}/publish`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .expect(200);
    expect(published.body.status).toBe(AssignmentStatus.PUBLISHED);
    return created.body.id as string;
  }

  async function createDraftAssignment(): Promise<string> {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send({ title: 'Draft assignment' })
      .expect(201);
    assignmentIds.push(created.body.id);
    return created.body.id as string;
  }

  async function createSubmission(
    assignmentId: string,
    studentId: string,
    options: {
      graded?: boolean;
      answers?: {
        itemIndex: number;
        answerText?: string;
        selectedOptionIndex?: number;
      }[];
      fileItemIndex?: number;
      autoGraded?: boolean;
    } = {},
  ): Promise<void> {
    const submission = await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        assignmentId,
        studentId,
      },
      select: { id: true },
    });
    const items = await prisma.assignmentItem.findMany({
      where: { assignmentId },
      orderBy: { position: 'asc' },
      select: { id: true, options: { orderBy: { position: 'asc' }, select: { id: true } } },
    });
    if (options.answers) {
      for (const answer of options.answers) {
        const item = items[answer.itemIndex]!;
        await prisma.submissionAnswer.create({
          data: {
            schoolId: fixture.schoolA.school.id,
            submissionId: submission.id,
            assignmentId,
            itemId: item.id,
            answerText: answer.answerText ?? null,
            selectedOptionId:
              answer.selectedOptionIndex === undefined
                ? null
                : item.options[answer.selectedOptionIndex]!.id,
          },
        });
      }
      if (options.autoGraded) {
        await prisma.submission.update({
          where: { id: submission.id },
          data: {
            status: SubmissionStatus.GRADED,
            gradePercent: new Prisma.Decimal(50),
            gradedAt: new Date(),
            gradedById: null,
          },
        });
      }
    }
    if (options.fileItemIndex !== undefined) {
      const fileItem = items[options.fileItemIndex]!;
      await prisma.submissionFile.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          submissionId: submission.id,
          assignmentId,
          itemId: fileItem.id,
          storageKey: `submissions/${fixture.schoolA.school.id}/test/${randomUUID()}`,
          filename: 'student-work.pdf',
          mimeType: 'application/pdf',
          sizeBytes: BigInt(2048),
        },
      });
    }
    if (options.graded) {
      await prisma.submission.update({
        where: { id: submission.id },
        data: {
          status: SubmissionStatus.GRADED,
          gradePercent: new Prisma.Decimal(91.25),
          rubricLevels: ['4', '4-', '3+', '4'],
          overallFeedback: 'Well reasoned and clearly presented.',
          gradedAt: new Date(),
          gradedById: fixture.schoolA.teacher.id,
        },
      });
    }
  }

  function getAssignments(
    query: Record<string, string | number> = {},
    cookie = studentCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${targetDeliveryId}/assignments`)
      .set('Cookie', cookie)
      .query(query);
  }

  function getAssignment(
    assignmentId: string,
    cookie = studentCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${targetDeliveryId}/assignments/${assignmentId}`)
      .set('Cookie', cookie);
  }

  function getStudentRecentGrades(cookie = studentCookie) {
    return request(app.getHttpServer())
      .get('/api/v1/dashboard/student/recent-grades')
      .set('Cookie', cookie);
  }

  function getGrades(cookie = studentCookie, targetDeliveryId = deliveryId) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${targetDeliveryId}/grades`)
      .set('Cookie', cookie);
  }

  function submitAssignment(
    assignmentId: string,
    answers: Array<{
      itemId: string;
      selectedOptionId?: string;
      answerText?: string;
    }>,
    cookie = studentCookie,
    targetDeliveryId = deliveryId,
    files?: Array<{ itemId: string; files: Array<{ pendingKey: string; filename: string }> }>,
  ) {
    return request(app.getHttpServer())
      .put(`/api/v1/learning/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submission`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({ answers, ...(files === undefined ? {} : { files }) });
  }

  function initSubmissionUpload(
    assignmentId: string,
    itemId: string,
    body: { filename: string; mimeType: string; sizeBytes: number },
    cookie = studentCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .post(
        `/api/v1/learning/deliveries/${targetDeliveryId}/assignments/${assignmentId}/items/${itemId}/submission-files`,
      )
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  }

  function getStudentFileDownload(
    assignmentId: string,
    fileId: string,
    cookie = studentCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(
        `/api/v1/learning/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submission/files/${fileId}/download`,
      )
      .set('Cookie', cookie);
  }

  function getTeacherFileDownload(
    assignmentId: string,
    submissionId: string,
    fileId: string,
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(
        `/api/v1/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submissions/${submissionId}/files/${fileId}/download`,
      )
      .set('Cookie', cookie);
  }

  /** Requests the teacher's scoped submission list for an assignment. */
  function getReviewList(
    assignmentId: string,
    query: Record<string, string | number> = {},
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(`/api/v1/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submissions`)
      .set('Cookie', cookie)
      .query(query);
  }

  /** Requests one teacher-visible submission detail. */
  function getReviewDetail(
    assignmentId: string,
    submissionId: string,
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .get(
        `/api/v1/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submissions/${submissionId}`,
      )
      .set('Cookie', cookie);
  }

  /** Sends a complete teacher grade replacement request. */
  function gradeReview(
    assignmentId: string,
    submissionId: string,
    body: Record<string, unknown>,
    cookie = teacherCookie,
    targetDeliveryId = deliveryId,
  ) {
    return request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${targetDeliveryId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
      )
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  }

  function getAssignmentItems(assignmentId: string) {
    return prisma.assignmentItem.findMany({
      where: { assignmentId },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        options: { orderBy: { position: 'asc' }, select: { id: true } },
      },
    });
  }

  function allJsonKeys(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value.flatMap(allJsonKeys);
    }
    if (value !== null && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, child]) => [key, ...allJsonKeys(child)]);
    }
    return [];
  }

  function allJsonKeyPaths(value: unknown, parent = ''): string[] {
    if (Array.isArray(value)) {
      return value.flatMap((child, index) => allJsonKeyPaths(child, `${parent}.${index}`));
    }
    if (value !== null && typeof value === 'object') {
      return Object.entries(value).flatMap(([key, child]) => {
        const path = parent ? `${parent}.${key}` : key;
        return [path, ...allJsonKeyPaths(child, path)];
      });
    }
    return [];
  }

  it('counts assignment states in progress using the student-visible assignment set', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/progress`)
      .set('Cookie', studentCookie)
      .expect(200);
    expect(response.body.assignments).toEqual({
      total: 9,
      pending: 4,
      submitted: 3,
      graded: 2,
    });
  });

  it('lists only this student’s visible graded work and computes an equal-weight average', async () => {
    const response = await getGrades().expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body.average).toEqual({
      percent: 70.63,
      level: '3-',
      letter: 'B-',
      gradedCount: 2,
    });
    expect(response.body.items).toHaveLength(2);
    expect(response.body.items.map((item: { assignmentId: string }) => item.assignmentId)).toEqual(
      expect.arrayContaining([gradedAssignmentId, mcqAssignmentId]),
    );
    const gradedAt = response.body.items.map(
      (item: { grade: { gradedAt: string } }) => item.grade.gradedAt,
    );
    expect(gradedAt).toEqual(
      gradedAt.slice().sort((left: string, right: string) => right.localeCompare(left)),
    );
    expect(response.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          assignmentId: gradedAssignmentId,
          title: 'Graded assignment',
          lessonId,
          grade: {
            percent: 91.25,
            level: '4',
            letter: 'A',
            rubricLevels: ['4', '4-', '3+', '4'],
            feedback: 'Well reasoned and clearly presented.',
            gradedAt: expect.any(String),
          },
        }),
      ]),
    );
    expect(allJsonKeys(response.body)).not.toContain('gradedBy');
    expect(allJsonKeys(response.body)).not.toContain('isCorrect');
    await getGrades(teacherCookie).expect(403);
    await getGrades(studentCookie, otherDeliveryId).expect(404);
  });

  it('lists only own submission states with filters, grade mapping, ordering, and pagination', async () => {
    const response = await getAssignments().expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    const byId = new Map(response.body.items.map((item: { id: string }) => [item.id, item]));
    expect(byId.get(moduleAssignmentId)).toMatchObject({
      submissionState: 'NOT_SUBMITTED',
      submittedAt: null,
      grade: null,
      canSubmit: true,
      isLate: false,
    });
    expect(byId.get(submittedAssignmentId)).toMatchObject({
      submissionState: 'SUBMITTED',
      grade: null,
      canSubmit: false,
      isLate: false,
    });
    expect(byId.get(gradedAssignmentId)).toMatchObject({
      submissionState: 'GRADED',
      grade: { percent: 91.25, level: '4', letter: 'A' },
      canSubmit: true,
      isLate: false,
    });
    expect(byId.get(lateAssignmentId)).toMatchObject({ isLate: true });
    expect(byId.get(lateNoSubmissionAssignmentId)).toMatchObject({
      submissionState: 'NOT_SUBMITTED',
      isLate: true,
    });
    expect(byId.has(unreleasedAssignmentId)).toBe(false);
    expect(byId.has(draftAssignmentId)).toBe(false);
    expect(byId.has(unpublishedAssignmentId)).toBe(true);
    expect(byId.has(courseAssignmentId)).toBe(true);
    expect(byId.has(archivedAssignmentId)).toBe(true);
    const dueDates = response.body.items.map((item: { dueAt: string }) => item.dueAt) as string[];
    expect(dueDates).toEqual(dueDates.slice().sort((left, right) => left.localeCompare(right)));

    const states = await Promise.all([
      getAssignments({ state: 'NOT_SUBMITTED' }).expect(200),
      getAssignments({ state: 'SUBMITTED' }).expect(200),
      getAssignments({ state: 'GRADED' }).expect(200),
    ]);
    expect(states[0]!.body.items.map((item: { id: string }) => item.id)).toContain(
      moduleAssignmentId,
    );
    expect(states[1]!.body.items.map((item: { id: string }) => item.id)).toContain(
      submittedAssignmentId,
    );
    expect(states[2]!.body.items.map((item: { id: string }) => item.id)).toEqual(
      expect.arrayContaining([gradedAssignmentId, mcqAssignmentId]),
    );
    expect(states[2]!.body.items).toHaveLength(2);
    expect(states[0]!.body.items.map((item: { id: string }) => item.id)).not.toContain(
      unpublishedAssignmentId,
    );

    const lessonFilter = await getAssignments({ lessonId }).expect(200);
    expect(
      lessonFilter.body.items.every((item: { lessonId: string }) => item.lessonId === lessonId),
    ).toBe(true);
    const moduleFilter = await getAssignments({ moduleId }).expect(200);
    expect(moduleFilter.body.items.map((item: { id: string }) => item.id)).toEqual([
      moduleAssignmentId,
    ]);
    const first = await getAssignments({ page: 1, limit: 1 }).expect(200);
    const second = await getAssignments({ page: 2, limit: 1 }).expect(200);
    expect(first.body).toMatchObject({ page: 1, limit: 1, total: response.body.total });
    expect(second.body.total).toBe(response.body.total);
    expect(first.body.items[0].dueAt <= second.body.items[0].dueAt).toBe(true);
  });

  it('returns ordered student-safe detail with only own answers, files, and grade details', async () => {
    const response = await getAssignment(gradedAssignmentId).expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body).toMatchObject({
      id: gradedAssignmentId,
      title: 'Graded assignment',
      canSubmit: true,
      rubric: [
        { name: 'Knowledge', description: 'Shows subject knowledge.' },
        { name: 'Thinking', description: 'Explains reasoning.' },
        { name: 'Application', description: 'Applies concepts.' },
        { name: 'Communication', description: 'Communicates clearly.' },
      ],
      items: [
        { position: 1, type: 'TEXT', prompt: 'First prompt.' },
        { position: 2, type: 'FILE_UPLOAD', prompt: 'Upload your work.' },
      ],
      submission: {
        state: 'GRADED',
        answers: [{ answerText: 'My explanation.' }],
        files: [
          {
            filename: 'student-work.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 2048,
          },
        ],
        grade: {
          percent: 91.25,
          level: '4',
          letter: 'A',
          rubricLevels: ['4', '4-', '3+', '4'],
          feedback: 'Well reasoned and clearly presented.',
        },
      },
    });
    expect(response.body.items.map((item: { position: number }) => item.position)).toEqual([1, 2]);
    expect(response.body.items[0].options).toEqual([]);
    expect(response.body.submission.files[0]).toHaveProperty('id');
    expect(response.body.submission.files[0]).toHaveProperty('itemId');
    expect(response.body.submission.grade.gradedAt).toBeTruthy();

    const mcq = await getAssignment(mcqAssignmentId).expect(200);
    expect(mcq.body.items.map((item: { position: number }) => item.position)).toEqual([1, 2]);
    expect(mcq.body.submission.answers[0]).toMatchObject({
      selectedOptionId: expect.any(String),
      isCorrect: true,
    });
    expect(
      mcq.body.items[0].options.map((option: { position: number }) => option.position),
    ).toEqual([1, 2]);
    for (const option of mcq.body.items.flatMap((item: { options: unknown[] }) => item.options)) {
      expect(Object.keys(option).sort()).toEqual(['id', 'position', 'text']);
    }
    const correctnessPaths = allJsonKeyPaths(mcq.body).filter(
      (path) => path.endsWith('.isCorrect') || path.endsWith('.is_correct'),
    );
    expect(correctnessPaths).toEqual(['submission.answers.0.isCorrect']);
    const hiddenKeys = [
      'is_correct',
      'blueprint',
      'sourceTemplateId',
      'createdById',
      'gradedById',
      'schoolId',
      'storageKey',
      'status',
    ];
    for (const body of [mcq.body, (await getAssignments()).body]) {
      expect(allJsonKeys(body).filter((key) => hiddenKeys.includes(key))).toEqual([]);
      expect(
        allJsonKeyPaths(body)
          .filter((path) => path.endsWith('.isCorrect') || path.endsWith('.is_correct'))
          .every((path) => /^submission\.answers\.\d+\.isCorrect$/.test(path)),
      ).toBe(true);
    }
    const otherStudentRead = await getAssignment(moduleAssignmentId).expect(200);
    expect(otherStudentRead.body.submission).toBeNull();
    expect(otherStudentRead.body.canSubmit).toBe(true);
    expect((await getAssignment(submittedAssignmentId).expect(200)).body.canSubmit).toBe(false);
    expect((await getAssignment(lateAssignmentId).expect(200)).body).toMatchObject({
      submission: { isLate: true },
    });
    expect((await getAssignment(lateNoSubmissionAssignmentId).expect(200)).body.isLate).toBe(true);
  });

  it('hides MCQ correctness until a resubmission-enabled assignment passes its deadline', async () => {
    const title = `Reveal correctness after the deadline ${randomUUID()}`;
    const assignmentId = await createPublishedAssignment({
      title,
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: true,
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose one.',
            options: [
              { text: 'Correct option', isCorrect: true },
              { text: 'Incorrect option', isCorrect: false },
            ],
          },
        ],
        rubric: null,
      },
    });
    const [item] = await getAssignmentItems(assignmentId);
    const submitted = await submitAssignment(assignmentId, [
      { itemId: item!.id, selectedOptionId: item!.options[1]!.id },
    ]).expect(200);
    // The score is graded but hidden: with resubmission open it would reveal answers one change at a time.
    expect(submitted.body).toMatchObject({ state: 'GRADED', grade: null });

    const beforeDeadline = await getAssignment(assignmentId).expect(200);
    expect(beforeDeadline.body.submission).toMatchObject({ state: 'GRADED', grade: null });
    expect(beforeDeadline.body.submission.answers).toEqual([
      expect.objectContaining({ itemId: item!.id, isCorrect: null }),
    ]);
    const listedBefore = await getAssignments({ limit: 100 }).expect(200);
    expect(listedBefore.body.items).toContainEqual(
      expect.objectContaining({ id: assignmentId, submissionState: 'GRADED', grade: null }),
    );
    const gradesBefore = await getGrades().expect(200);
    expect(gradesBefore.body.items).not.toContainEqual(expect.objectContaining({ assignmentId }));
    const recentBefore = await getStudentRecentGrades().expect(200);
    expect(recentBefore.body.items).not.toContainEqual(expect.objectContaining({ assignmentId }));

    await prisma.assignment.update({
      where: { id: assignmentId },
      data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
    });
    const afterDeadline = await getAssignment(assignmentId).expect(200);
    expect(afterDeadline.body.submission.answers).toEqual([
      expect.objectContaining({ itemId: item!.id, isCorrect: false }),
    ]);
    expect(afterDeadline.body.submission.grade).toMatchObject({ percent: 0 });
    const listedAfter = await getAssignments({ limit: 100 }).expect(200);
    expect(listedAfter.body.items).toContainEqual(
      expect.objectContaining({ id: assignmentId, grade: expect.objectContaining({ percent: 0 }) }),
    );
    const gradesAfter = await getGrades().expect(200);
    expect(gradesAfter.body.items).toContainEqual(
      expect.objectContaining({
        assignmentId,
        title,
        grade: expect.objectContaining({ percent: 0 }),
      }),
    );
    const recentAfter = await getStudentRecentGrades().expect(200);
    expect(recentAfter.body.items).toContainEqual(
      expect.objectContaining({ assignmentId, gradePercent: 0 }),
    );
    expect(
      allJsonKeyPaths(afterDeadline.body)
        .filter((path) => path.endsWith('.isCorrect') || path.endsWith('.is_correct'))
        .every((path) => /^submission\.answers\.\d+\.isCorrect$/.test(path)),
    ).toBe(true);
    for (const option of afterDeadline.body.items[0].options) {
      expect(Object.keys(option).sort()).toEqual(['id', 'position', 'text']);
    }
  });

  it('submits TEXT answers and reports lateness from the database due-date snapshot', async () => {
    const regularId = await createPublishedAssignment({
      title: 'First text submit',
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Explain.' }], rubric: null },
    });
    const lateId = await createPublishedAssignment({
      title: 'Late text submit',
      dueAt: '2000-01-01T00:00:00.000Z',
      blueprint: { items: [{ type: 'TEXT', prompt: 'Explain.' }], rubric: null },
    });
    const [regularItem, lateItem] = await Promise.all([
      getAssignmentItems(regularId),
      getAssignmentItems(lateId),
    ]);

    const regular = await submitAssignment(regularId, [
      { itemId: regularItem[0]!.id, answerText: '  My response.  ' },
    ]).expect(200);
    expect(regular.headers['cache-control']).toBe('private, no-store');
    expect(regular.body).toMatchObject({
      state: 'SUBMITTED',
      isLate: false,
      answers: [{ itemId: regularItem[0]!.id, answerText: 'My response.', selectedOptionId: null }],
      files: [],
      grade: null,
    });
    expect(
      await prisma.submission.count({
        where: { assignmentId: regularId, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);

    const late = await submitAssignment(lateId, [
      { itemId: lateItem[0]!.id, answerText: 'Past due.' },
    ]).expect(200);
    const stored = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: lateId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { dueAtAtSubmission: true },
    });
    expect(late.body.isLate).toBe(true);
    expect(stored.dueAtAtSubmission?.toISOString()).toBe(
      new Date('2000-01-01T00:00:00.000Z').toISOString(),
    );
  });

  it('auto-grades MCQ answers and rejects unanswered and foreign options', async () => {
    const assignmentId = await createPublishedAssignment({
      title: 'Three question auto grade',
      dueAt: futureDueDate,
      blueprint: {
        items: Array.from({ length: 3 }, (_, index) => ({
          type: 'SINGLE_CHOICE',
          prompt: `Question ${index + 1}`,
          options: [
            { text: 'Correct', isCorrect: true },
            { text: 'Incorrect', isCorrect: false },
          ],
        })),
        rubric: null,
      },
    });
    const items = await getAssignmentItems(assignmentId);
    expectError(await submitAssignment(assignmentId, []), 422, 'SUBMISSION_INVALID');
    const foreignOption = items[1]!.options[0]!.id;
    expectError(
      await submitAssignment(assignmentId, [
        { itemId: items[0]!.id, selectedOptionId: foreignOption },
        { itemId: items[1]!.id, selectedOptionId: items[1]!.options[0]!.id },
        { itemId: items[2]!.id, selectedOptionId: items[2]!.options[0]!.id },
      ]),
      422,
      'SUBMISSION_INVALID',
    );
    const response = await submitAssignment(
      assignmentId,
      items.map((item) => ({
        itemId: item.id,
        selectedOptionId: item.options[0]!.id,
      })),
    ).expect(200);
    expect(response.body).toMatchObject({
      state: 'GRADED',
      grade: { percent: 100, level: '4+', letter: 'A+', rubricLevels: null, feedback: null },
    });
    expect(allJsonKeys(response.body)).not.toContain('isCorrect');
    const stored = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { status: true, gradePercent: true, gradedById: true },
    });
    expect(stored).toMatchObject({
      status: SubmissionStatus.GRADED,
      gradePercent: new Prisma.Decimal(100),
      gradedById: null,
    });
  });

  it('rejects different content when resubmission is off and keeps identical retries unchanged', async () => {
    const assignmentId = await createPublishedAssignment({
      title: 'Idempotent MCQ submit',
      dueAt: futureDueDate,
      blueprint: {
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose.',
            options: [
              { text: 'Correct', isCorrect: true },
              { text: 'Incorrect', isCorrect: false },
            ],
          },
        ],
        rubric: null,
      },
    });
    const [item] = await getAssignmentItems(assignmentId);
    const correct = { itemId: item!.id, selectedOptionId: item!.options[0]!.id };
    const first = await submitAssignment(assignmentId, [correct]).expect(200);
    const before = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { submittedAt: true, gradePercent: true },
    });

    await prisma.assignment.update({
      where: { id: assignmentId },
      data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
    });
    const retry = await submitAssignment(assignmentId, [correct]).expect(200);
    expect(retry.body).toEqual(first.body);
    expectError(
      await submitAssignment(assignmentId, [
        { itemId: item!.id, selectedOptionId: item!.options[1]!.id },
      ]),
      409,
      'SUBMISSION_ALREADY_EXISTS',
    );
    const after = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { submittedAt: true, gradePercent: true },
    });
    expect(after.submittedAt).toEqual(before.submittedAt);
    expect(after.gradePercent).toEqual(before.gradePercent);
    expect(retry.body.isLate).toBe(false);
  });

  it('replaces answers, clears teacher grading, and re-grades MCQ resubmissions', async () => {
    const textId = await createPublishedAssignment({
      title: 'Text replacement',
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: true,
        items: [{ type: 'TEXT', prompt: 'Explain.' }],
        rubric: null,
      },
    });
    const [textItem] = await getAssignmentItems(textId);
    await submitAssignment(textId, [{ itemId: textItem!.id, answerText: 'First.' }]).expect(200);
    const textSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: textId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true, submittedAt: true },
    });
    await prisma.submission.update({
      where: { id: textSubmission.id },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(80),
        gradedAt: new Date(),
        gradedById: fixture.schoolA.teacher.id,
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const replaced = await submitAssignment(textId, [
      { itemId: textItem!.id, answerText: 'Second.' },
    ]).expect(200);
    expect(replaced.body).toMatchObject({
      state: 'SUBMITTED',
      answers: [{ itemId: textItem!.id, answerText: 'Second.' }],
      grade: null,
    });
    const cleared = await prisma.submission.findUniqueOrThrow({
      where: { id: textSubmission.id },
      select: {
        submittedAt: true,
        status: true,
        gradePercent: true,
        rubricLevels: true,
        overallFeedback: true,
        gradedById: true,
        gradedAt: true,
      },
    });
    expect(cleared.submittedAt.getTime()).toBeGreaterThan(textSubmission.submittedAt.getTime());
    expect(cleared).toMatchObject({
      status: SubmissionStatus.SUBMITTED,
      gradePercent: null,
      rubricLevels: null,
      overallFeedback: null,
      gradedById: null,
      gradedAt: null,
    });

    const mcqId = await createPublishedAssignment({
      title: 'MCQ replacement',
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: true,
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose.',
            options: [
              { text: 'Correct', isCorrect: true },
              { text: 'Incorrect', isCorrect: false },
            ],
          },
        ],
        rubric: null,
      },
    });
    const [mcqItem] = await getAssignmentItems(mcqId);
    const mcqAnswer = (optionIndex: number) => ({
      itemId: mcqItem!.id,
      selectedOptionId: mcqItem!.options[optionIndex]!.id,
    });
    await submitAssignment(mcqId, [mcqAnswer(0)]).expect(200);
    const regraded = await submitAssignment(mcqId, [mcqAnswer(1)]).expect(200);
    // Resubmission is open before the deadline, so the new score is stored but not shown.
    expect(regraded.body).toMatchObject({ state: 'GRADED', grade: null });
    await expect(
      prisma.submission.findUniqueOrThrow({
        where: {
          assignmentId_studentId: { assignmentId: mcqId, studentId: fixture.schoolA.student.id },
        },
        select: { status: true, gradePercent: true, gradedById: true },
      }),
    ).resolves.toEqual({
      status: SubmissionStatus.GRADED,
      gradePercent: new Prisma.Decimal(0),
      gradedById: null,
    });
  });

  it('collects validation errors for each answer rule and requires file items', async () => {
    const textId = await createPublishedAssignment({
      title: 'Validation answers',
      dueAt: futureDueDate,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Short answer.', config: { maxLength: 4 } }],
        rubric: null,
      },
    });
    const otherTextId = await createPublishedAssignment({
      title: 'Foreign answer item',
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Other answer.' }], rubric: null },
    });
    const mcqId = await createPublishedAssignment({
      title: 'MCQ answer validation',
      dueAt: futureDueDate,
      blueprint: {
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'One.',
            options: [
              { text: 'A', isCorrect: true },
              { text: 'B', isCorrect: false },
            ],
          },
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Two.',
            options: [
              { text: 'C', isCorrect: true },
              { text: 'D', isCorrect: false },
            ],
          },
        ],
        rubric: null,
      },
    });
    const fileId = await createPublishedAssignment({
      title: 'File submit guard',
      dueAt: futureDueDate,
      blueprint: {
        items: [
          {
            type: 'FILE_UPLOAD',
            prompt: 'Upload.',
            config: { maxFiles: 1, maxSizeMb: 1, allowedTypes: ['PDF'] },
          },
        ],
        rubric: null,
      },
    });
    const [textItem] = await getAssignmentItems(textId);
    const [foreignItem] = await getAssignmentItems(otherTextId);
    const mcqItems = await getAssignmentItems(mcqId);
    const unknownItemId = randomUUID();
    const invalidCases: Array<{
      assignmentId: string;
      answers: Array<{ itemId: string; selectedOptionId?: string; answerText?: string }>;
      itemId: string;
      rule: string;
    }> = [
      {
        assignmentId: textId,
        answers: [{ itemId: unknownItemId, answerText: 'x' }],
        itemId: unknownItemId,
        rule: 'unknownItem',
      },
      {
        assignmentId: textId,
        answers: [{ itemId: foreignItem!.id, answerText: 'x' }],
        itemId: foreignItem!.id,
        rule: 'unknownItem',
      },
      {
        assignmentId: textId,
        answers: [
          { itemId: textItem!.id, answerText: 'one' },
          { itemId: textItem!.id, answerText: 'two' },
        ],
        itemId: textItem!.id,
        rule: 'duplicateItem',
      },
      {
        assignmentId: textId,
        answers: [],
        itemId: textItem!.id,
        rule: 'required',
      },
      {
        assignmentId: mcqId,
        answers: [
          { itemId: mcqItems[0]!.id, selectedOptionId: mcqItems[1]!.options[0]!.id },
          { itemId: mcqItems[1]!.id, selectedOptionId: mcqItems[1]!.options[0]!.id },
        ],
        itemId: mcqItems[0]!.id,
        rule: 'selectedOptionInvalid',
      },
      {
        assignmentId: mcqId,
        answers: [
          { itemId: mcqItems[0]!.id, answerText: 'text' },
          { itemId: mcqItems[1]!.id, selectedOptionId: mcqItems[1]!.options[0]!.id },
        ],
        itemId: mcqItems[0]!.id,
        rule: 'selectedOptionRequired',
      },
      {
        assignmentId: textId,
        answers: [{ itemId: textItem!.id, answerText: '  ' }],
        itemId: textItem!.id,
        rule: 'answerTextRequired',
      },
      {
        assignmentId: textId,
        answers: [{ itemId: textItem!.id, answerText: '12345' }],
        itemId: textItem!.id,
        rule: 'answerTextTooLong',
      },
    ];
    for (const testCase of invalidCases) {
      const response = await submitAssignment(testCase.assignmentId, testCase.answers);
      expectError(response, 422, 'SUBMISSION_INVALID');
      expect(response.body.details).toContainEqual({
        itemId: testCase.itemId,
        rule: testCase.rule,
      });
    }
    await request(app.getHttpServer())
      .put(`/api/v1/learning/deliveries/${deliveryId}/assignments/${textId}/submission`)
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .send({
        answers: [{ itemId: textItem!.id, answerText: 'ok', unknown: true }],
      })
      .expect(400);
    const [fileItem] = await getAssignmentItems(fileId);
    const missingFile = await submitAssignment(fileId, [], studentCookie, deliveryId, []).expect(
      422,
    );
    expectError(missingFile, 422, 'SUBMISSION_INVALID');
    expect(missingFile.body.details).toContainEqual({
      itemId: fileItem!.id,
      rule: 'fileRequired',
    });
  });

  it('uploads, validates, replaces, and downloads scoped submission files', async () => {
    const assignmentId = await createPublishedAssignment({
      title: 'Submission file lifecycle',
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: true,
        items: [
          {
            type: 'FILE_UPLOAD',
            prompt: 'Upload a PDF.',
            config: { maxFiles: 2, maxSizeMb: 1, allowedTypes: ['PDF'] },
          },
        ],
        rubric: null,
      },
    });
    const [item] = await getAssignmentItems(assignmentId);
    const itemId = item!.id;
    const initBody = { filename: 'student report.pdf', mimeType: 'application/pdf', sizeBytes: 32 };
    const ownPrefix = `submissions/${fixture.schoolA.school.id}/pending/${assignmentId}/${fixture.schoolA.student.id}/`;
    const pendingKey = (): string => `${ownPrefix}${randomUUID()}.pdf`;
    const submitFiles = (
      keys: string[],
      cookie = studentCookie,
      names = keys.map((_, index) => `report-${index}.pdf`),
    ) =>
      submitAssignment(assignmentId, [], cookie, deliveryId, [
        { itemId, files: keys.map((key, index) => ({ pendingKey: key, filename: names[index]! })) },
      ]);

    const initialized = await initSubmissionUpload(assignmentId, itemId, initBody).expect(201);
    expect(initialized.body.pendingKey).toMatch(new RegExp(`^${ownPrefix}`));
    expect(initialized.body.pendingKey).not.toContain(initBody.filename);
    expect(initialized.body.headers['x-amz-tagging']).toBe('submission-state=pending');
    expect(await prisma.submissionFile.count({ where: { assignmentId } })).toBe(0);

    const oversizedInit = await initSubmissionUpload(assignmentId, itemId, {
      ...initBody,
      sizeBytes: 1024 * 1024 + 1,
    }).expect(422);
    expectError(oversizedInit, 422, 'SUBMISSION_INVALID');
    const wrongInitType = await initSubmissionUpload(assignmentId, itemId, {
      ...initBody,
      mimeType: 'image/png',
    }).expect(422);
    expectError(wrongInitType, 422, 'SUBMISSION_INVALID');

    const invalidKeys = [
      `submissions/${fixture.schoolB.school.id}/pending/${assignmentId}/${fixture.schoolA.student.id}/${randomUUID()}.pdf`,
      `submissions/${fixture.schoolA.school.id}/pending/${assignmentId}/${otherStudent.id}/${randomUUID()}.pdf`,
      `submissions/${fixture.schoolA.school.id}/pending/${randomUUID()}/${fixture.schoolA.student.id}/${randomUUID()}.pdf`,
    ];
    for (const key of invalidKeys) {
      const invalid = await submitFiles([key]).expect(422);
      expectError(invalid, 422, 'SUBMISSION_INVALID');
      expect(invalid.body.details).toContainEqual({ itemId, rule: 'pendingKeyInvalid' });
    }

    const tooManyKeys = [pendingKey(), pendingKey(), pendingKey()];
    const tooMany = await submitFiles(tooManyKeys).expect(422);
    expect(tooMany.body.details).toContainEqual({ itemId, rule: 'tooManyFiles' });

    const missingKey = pendingKey();
    expectError(await submitFiles([missingKey]), 409, 'SUBMISSION_UPLOAD_NOT_COMPLETE');

    const actualOversizeKey = pendingKey();
    storage.simulateUpload(actualOversizeKey, {
      bytes: Buffer.from('large'),
      sizeBytes: 1024 * 1024 + 1,
      contentType: 'application/pdf',
    });
    const actualOversize = await submitFiles([actualOversizeKey]).expect(422);
    expect(actualOversize.body.details).toContainEqual({
      itemId,
      rule: 'uploadedFileTypeOrSizeInvalid',
    });

    const wrongHeadTypeKey = pendingKey();
    storage.simulateUpload(wrongHeadTypeKey, {
      bytes: Buffer.from('wrong type'),
      contentType: 'image/png',
    });
    const wrongHeadType = await submitFiles([wrongHeadTypeKey]).expect(422);
    expect(wrongHeadType.body.details).toContainEqual({
      itemId,
      rule: 'uploadedFileTypeOrSizeInvalid',
    });

    const mismatchedMagicKey = pendingKey();
    storage.simulateUpload(mismatchedMagicKey, {
      bytes: Buffer.from('<html><script>alert(1)</script></html>'),
      contentType: 'application/pdf',
    });
    const mismatchedMagic = await submitFiles([mismatchedMagicKey]).expect(422);
    expect(mismatchedMagic.body.details).toContainEqual({
      itemId,
      rule: 'uploadedFileTypeOrSizeInvalid',
    });

    storage.simulateUpload(initialized.body.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 test'),
      sizeBytes: initBody.sizeBytes,
      contentType: 'application/pdf',
    });
    const first = await submitFiles([initialized.body.pendingKey], studentCookie, [
      'first report.pdf',
    ]).expect(200);
    expect(first.body.files).toMatchObject([
      {
        itemId,
        filename: 'first report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: initBody.sizeBytes,
      },
    ]);
    expect(storage.has(initialized.body.pendingKey)).toBe(true);

    const submission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true, files: { select: { id: true, storageKey: true } } },
    });
    const oldFile = submission.files[0]!;
    expect(storage.has(oldFile.storageKey)).toBe(true);

    const ownDownload = await getStudentFileDownload(assignmentId, oldFile.id).expect(200);
    expect(ownDownload.headers['cache-control']).toBe('private, no-store');
    expect(ownDownload.body.url).toMatch(/^memory:\/\/download\//);
    expect(storage.downloadRequests.at(-1)).toMatchObject({
      key: oldFile.storageKey,
      disposition: 'attachment',
      filename: 'first report.pdf',
    });
    expectError(
      await getStudentFileDownload(
        assignmentId,
        oldFile.id,
        foreignStudentCookie,
        foreignDeliveryId,
      ),
      404,
      'NOT_FOUND',
    );
    expectError(
      await getTeacherFileDownload(
        assignmentId,
        submission.id,
        oldFile.id,
        teacherCookie,
        otherDeliveryId,
      ),
      404,
      'NOT_FOUND',
    );
    const teacherDownload = await getTeacherFileDownload(
      assignmentId,
      submission.id,
      oldFile.id,
    ).expect(200);
    expect(teacherDownload.body.url).toMatch(/^memory:\/\/download\//);

    const replacementUpload = await initSubmissionUpload(assignmentId, itemId, initBody).expect(
      201,
    );
    storage.simulateUpload(replacementUpload.body.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 replacement'),
      sizeBytes: initBody.sizeBytes,
      contentType: 'application/pdf',
    });
    const replacement = await submitFiles([replacementUpload.body.pendingKey], studentCookie, [
      'replacement.pdf',
    ]).expect(200);
    expect(replacement.body.files[0].filename).toBe('replacement.pdf');
    await expect(
      prisma.storageCleanupQueue.findFirst({ where: { objectKey: oldFile.storageKey } }),
    ).resolves.toMatchObject({ isPrefix: false, doneAt: null });
    await expect(
      prisma.storageCleanupQueue.count({
        where: { objectKey: oldFile.storageKey, doneAt: null },
      }),
    ).resolves.toBe(1);
    expect(storage.has(oldFile.storageKey)).toBe(true);

    const repository = app.get(StudentSubmissionsRepository);
    const failingUpload = await initSubmissionUpload(assignmentId, itemId, initBody).expect(201);
    storage.simulateUpload(failingUpload.body.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 transaction failure'),
      sizeBytes: initBody.sizeBytes,
      contentType: 'application/pdf',
    });
    const finalPrefix = `submissions/${fixture.schoolA.school.id}/${submission.id}/${itemId}/`;
    const previousKeys = new Set(storage.keys(finalPrefix));
    const submitSpy = vi
      .spyOn(repository, 'submit')
      .mockRejectedValueOnce(new Error('transaction failed'));
    try {
      await submitFiles([failingUpload.body.pendingKey], studentCookie, [
        'failed transaction.pdf',
      ]).expect(500);
    } finally {
      submitSpy.mockRestore();
    }
    const failedCopy = storage.keys(finalPrefix).find((key) => !previousKeys.has(key));
    expect(failedCopy).toBeTruthy();
    await expect(
      prisma.storageCleanupQueue.findFirst({ where: { objectKey: failedCopy } }),
    ).resolves.toMatchObject({ isPrefix: false, doneAt: null });
  });

  it('rejects upload initialization after a submission when resubmission is disabled', async () => {
    const assignmentId = await createPublishedAssignment({
      title: 'No resubmission upload init',
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: false,
        items: [
          {
            type: 'FILE_UPLOAD',
            prompt: 'Upload a PDF.',
            config: { maxFiles: 1, maxSizeMb: 1, allowedTypes: ['PDF'] },
          },
        ],
        rubric: null,
      },
    });
    const [item] = await getAssignmentItems(assignmentId);
    const firstUpload = await initSubmissionUpload(assignmentId, item!.id, {
      filename: 'first.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 32,
    }).expect(201);
    storage.simulateUpload(firstUpload.body.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 first'),
      sizeBytes: 32,
      contentType: 'application/pdf',
    });
    await submitAssignment(assignmentId, [], studentCookie, deliveryId, [
      {
        itemId: item!.id,
        files: [{ pendingKey: firstUpload.body.pendingKey, filename: 'first.pdf' }],
      },
    ]).expect(200);

    expectError(
      await initSubmissionUpload(assignmentId, item!.id, {
        filename: 'second.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 32,
      }),
      409,
      'SUBMISSION_ALREADY_EXISTS',
    );
  });

  it('serializes concurrent first submits and replacements without mixing answers', async () => {
    const identicalId = await createPublishedAssignment({
      title: 'Concurrent identical submit',
      dueAt: futureDueDate,
      blueprint: { items: [{ type: 'TEXT', prompt: 'Response.' }], rubric: null },
    });
    const [identicalItem] = await getAssignmentItems(identicalId);
    const identicalRequests = Array.from({ length: 5 }, () =>
      submitAssignment(identicalId, [{ itemId: identicalItem!.id, answerText: 'Same.' }]),
    );
    const identicalResponses = await Promise.all(identicalRequests);
    expect(identicalResponses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    expect(identicalResponses.map(({ body }) => body)).toEqual(
      Array.from({ length: 5 }, () => identicalResponses[0]!.body),
    );
    expect(
      await prisma.submission.count({
        where: { assignmentId: identicalId, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);

    const replaceId = await createPublishedAssignment({
      title: 'Concurrent replacement submit',
      dueAt: futureDueDate,
      blueprint: {
        allowResubmission: true,
        items: [{ type: 'TEXT', prompt: 'Response.' }],
        rubric: null,
      },
    });
    const [replaceItem] = await getAssignmentItems(replaceId);
    const values = ['First.', 'Second.', 'Third.', 'Fourth.', 'Fifth.'];
    const responses = await Promise.all(
      values.map((answerText) =>
        submitAssignment(replaceId, [{ itemId: replaceItem!.id, answerText }]),
      ),
    );
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    const final = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: replaceId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { answers: { select: { itemId: true, answerText: true } } },
    });
    expect(values).toContain(final.answers[0]!.answerText);
    expect(final.answers).toEqual([
      { itemId: replaceItem!.id, answerText: final.answers[0]!.answerText },
    ]);
    expect(
      await prisma.submission.count({
        where: { assignmentId: replaceId, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);
  });

  it.each([
    ['first submit', 'assignment is unpublished', false, 404, 'NOT_FOUND'],
    ['first submit', 'enrollment is removed', false, 404, 'NOT_FOUND'],
    ['first submit', 'subscription ends', false, 403, 'SUBSCRIPTION_EXPIRED'],
    ['resubmit', 'assignment is unpublished', true, 404, 'NOT_FOUND'],
    ['resubmit', 'enrollment is removed', true, 404, 'NOT_FOUND'],
    ['resubmit', 'subscription ends', true, 403, 'SUBSCRIPTION_EXPIRED'],
  ] as const)(
    'maps the submission trigger rejection on %s when the %s after the pre-checks',
    async (_path, change, resubmit, status, code) => {
      const assignmentId = await createPublishedAssignment({
        title: `Trigger race ${randomUUID()}`,
        dueAt: futureDueDate,
        blueprint: {
          allowResubmission: true,
          items: [{ type: 'TEXT', prompt: 'Explain.' }],
          rubric: null,
        },
      });
      const [item] = await getAssignmentItems(assignmentId);
      if (resubmit) {
        await submitAssignment(assignmentId, [{ itemId: item!.id, answerText: 'First.' }]).expect(
          200,
        );
      }
      const repository = app.get(StudentSubmissionsRepository);
      const submit = repository.submit.bind(repository);
      // The change commits after the app's checks, so only the DB trigger sees it.
      const race = vi.spyOn(repository, 'submit').mockImplementationOnce(async (input) => {
        if (change === 'assignment is unpublished') {
          await prisma.assignment.update({
            where: { id: assignmentId },
            data: { status: AssignmentStatus.UNPUBLISHED },
          });
        } else if (change === 'enrollment is removed') {
          await prisma.deliveryEnrollment.update({
            where: { id: ownEnrollmentId },
            data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
          });
        } else {
          await prisma.$executeRaw`
            UPDATE subscriptions
            SET start_date = business_today() - 2, end_date = business_today() - 1
            WHERE id = ${subscriptionId}::uuid
          `;
        }
        return submit(input);
      });

      try {
        expectError(
          await submitAssignment(assignmentId, [{ itemId: item!.id, answerText: 'Changed.' }]),
          status,
          code,
        );
      } finally {
        race.mockRestore();
        await prisma.deliveryEnrollment.update({
          where: { id: ownEnrollmentId },
          data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
        });
        await prisma.$executeRaw`
          UPDATE subscriptions
          SET start_date = business_today() - 1, end_date = business_today() + 30
          WHERE id = ${subscriptionId}::uuid
        `;
      }
    },
  );

  it('keeps peer submissions private and matches student read visibility and access failures', async () => {
    const peerBefore = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: moduleAssignmentId,
          studentId: otherStudent.id,
        },
      },
      select: { id: true, submittedAt: true },
    });
    const [moduleItem] = await getAssignmentItems(moduleAssignmentId);
    await submitAssignment(moduleAssignmentId, [
      { itemId: moduleItem!.id, answerText: 'My own answer.' },
    ]).expect(200);
    const peerAfter = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: moduleAssignmentId,
          studentId: otherStudent.id,
        },
      },
      select: { id: true, submittedAt: true },
    });
    expect(peerAfter).toEqual(peerBefore);
    expect(await prisma.submission.count({ where: { assignmentId: moduleAssignmentId } })).toBe(2);

    expectError(await submitAssignment(draftAssignmentId, []), 404, 'NOT_FOUND');
    expectError(await submitAssignment(unreleasedAssignmentId, []), 404, 'NOT_FOUND');
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${unpublishedAssignmentId}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);
    expectError(await submitAssignment(unpublishedAssignmentId, []), 404, 'NOT_FOUND');
    expectError(
      await submitAssignment(otherDeliveryAssignmentId, [], studentCookie, deliveryId),
      404,
      'NOT_FOUND',
    );
    expectError(
      await submitAssignment(otherDeliveryAssignmentId, [], studentCookie, otherDeliveryId),
      404,
      'NOT_FOUND',
    );
    expectError(
      await submitAssignment(foreignAssignmentId, [], foreignStudentCookie, foreignDeliveryId),
      404,
      'NOT_FOUND',
    );
    expectError(await submitAssignment(moduleAssignmentId, [], unenrolledCookie), 404, 'NOT_FOUND');
    expectError(
      await submitAssignment(moduleAssignmentId, [], teacherCookie),
      403,
      'PERMISSION_REQUIRED',
    );
    expectError(
      await submitAssignment(moduleAssignmentId, [], adminCookie),
      403,
      'PERMISSION_REQUIRED',
    );
    await submitAssignment(moduleAssignmentId, []).unset('Cookie').expect(401);

    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    expectError(await submitAssignment(moduleAssignmentId, []), 404, 'NOT_FOUND');
    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.ACTIVE },
    });
    await prisma.deliveryEnrollment.update({
      where: { id: ownEnrollmentId },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });
    expectError(await submitAssignment(moduleAssignmentId, []), 404, 'NOT_FOUND');
    await prisma.deliveryEnrollment.update({
      where: { id: ownEnrollmentId },
      data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
    });
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 2, end_date = business_today() - 1
      WHERE id = ${subscriptionId}::uuid
    `;
    expectError(await submitAssignment(moduleAssignmentId, []), 403, 'SUBSCRIPTION_EXPIRED');
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 1, end_date = business_today() + 30
      WHERE id = ${subscriptionId}::uuid
    `;
  });

  it('hides drafts, unpublished assignments, foreign delivery IDs, and unreleased lessons', async () => {
    expectError(await getAssignment(draftAssignmentId), 404, 'NOT_FOUND');
    expect((await getAssignment(archivedAssignmentId).expect(200)).body.id).toBe(
      archivedAssignmentId,
    );
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${unpublishedAssignmentId}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);
    expectError(await getAssignment(unpublishedAssignmentId), 404, 'NOT_FOUND');
    const remaining = await getAssignments().expect(200);
    expect(remaining.body.items.map((item: { id: string }) => item.id)).not.toContain(
      unpublishedAssignmentId,
    );
    expectError(await getAssignment(otherDeliveryAssignmentId), 404, 'NOT_FOUND');
    expectError(await getAssignment(foreignAssignmentId), 404, 'NOT_FOUND');
    expectError(await getAssignment(unreleasedAssignmentId), 404, 'NOT_FOUND');

    await prisma.deliveryLessonRelease.deleteMany({
      where: { deliveryId, lessonId: archivedLessonId },
    });
    expectError(await getAssignment(archivedAssignmentId), 404, 'NOT_FOUND');
  });

  it('lists submission states and returns teacher-safe submission detail', async () => {
    const listed = await getReviewList(submittedAssignmentId).expect(200);
    expect(listed.headers['cache-control']).toBe('private, no-store');
    expect(listed.body.total).toBe(2);
    const activeEnrollmentOrder = await prisma.deliveryEnrollment.findMany({
      where: { deliveryId, status: EnrollmentStatus.ACTIVE },
      orderBy: [{ student: { user: { name: 'asc' } } }, { studentId: 'asc' }],
      select: { student: { select: { user: { select: { name: true } } } } },
    });
    expect(listed.body.items.map((row: { name: string }) => row.name)).toEqual(
      activeEnrollmentOrder.map(({ student }) => student.user.name),
    );
    expect(listed.body.items.map((row: { state: string }) => row.state).sort()).toEqual([
      'NOT_SUBMITTED',
      'SUBMITTED',
    ]);
    expect(listed.body.items.every((row: Record<string, unknown>) => !('email' in row))).toBe(true);
    for (const row of listed.body.items as Record<string, unknown>[]) {
      expect(Object.keys(row).sort()).toEqual(
        [
          'studentId',
          'name',
          'steamxId',
          'submissionId',
          'state',
          'submittedAt',
          'isLate',
          'grade',
        ].sort(),
      );
    }
    expect(
      (await getReviewList(submittedAssignmentId, { state: 'NOT_SUBMITTED' }).expect(200)).body
        .total,
    ).toBe(1);
    expect(
      (await getReviewList(submittedAssignmentId, { state: 'SUBMITTED' }).expect(200)).body.total,
    ).toBe(1);
    expect(
      (await getReviewList(gradedAssignmentId, { state: 'GRADED' }).expect(200)).body.total,
    ).toBe(1);
    const gradedList = (await getReviewList(gradedAssignmentId).expect(200)).body;
    expect(
      gradedList.items.find(
        (row: { studentId: string }) => row.studentId === fixture.schoolA.student.id,
      ).grade,
    ).toEqual({
      percent: 91.25,
      level: '4',
      letter: 'A',
    });
    expect(
      (await getReviewList(lateNoSubmissionAssignmentId).expect(200)).body.items.every(
        (row: { state: string; isLate: boolean }) => row.state === 'NOT_SUBMITTED' && row.isLate,
      ),
    ).toBe(true);

    const firstPage = await getReviewList(submittedAssignmentId, { page: 1, limit: 1 }).expect(200);
    const secondPage = await getReviewList(submittedAssignmentId, { page: 2, limit: 1 }).expect(
      200,
    );
    expect(firstPage.body.total).toBe(2);
    expect(firstPage.body.items[0].name).toBe(listed.body.items[0].name);
    expect(secondPage.body.items[0].name).toBe(listed.body.items[1].name);
    expect(
      (
        await getReviewList(otherDeliveryAssignmentId, {}, teacherCookie, otherDeliveryId).expect(
          200,
        )
      ).body.items,
    ).toEqual([]);
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: otherDeliveryId,
        studentId: unenrolledStudent.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
    });
    const otherDeliveryRows = (
      await getReviewList(otherDeliveryAssignmentId, {}, teacherCookie, otherDeliveryId).expect(200)
    ).body.items;
    expect(otherDeliveryRows.map((row: { studentId: string }) => row.studentId)).toEqual([
      unenrolledStudent.id,
    ]);
    expect(listed.body.items.map((row: { studentId: string }) => row.studentId)).not.toContain(
      unenrolledStudent.id,
    );

    const peerEnrollment = await prisma.deliveryEnrollment.findFirstOrThrow({
      where: { deliveryId, studentId: otherStudent.id },
      select: { id: true },
    });
    await prisma.deliveryEnrollment.update({
      where: { id: peerEnrollment.id },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });
    expect((await getReviewList(submittedAssignmentId).expect(200)).body.total).toBe(1);
    await prisma.deliveryEnrollment.update({
      where: { id: peerEnrollment.id },
      data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
    });

    const gradedSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: gradedAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    const detail = await getReviewDetail(gradedAssignmentId, gradedSubmission.id).expect(200);
    expect(detail.headers['cache-control']).toBe('private, no-store');
    expect(detail.body).toMatchObject({
      student: {
        id: fixture.schoolA.student.id,
        steamxId: fixture.schoolA.student.steamxId,
      },
      assignment: {
        id: gradedAssignmentId,
        title: 'Graded assignment',
        rubric: [
          { name: 'Knowledge' },
          { name: 'Thinking' },
          { name: 'Application' },
          { name: 'Communication' },
        ],
        items: [{ type: 'TEXT' }, { type: 'FILE_UPLOAD' }],
      },
      submission: {
        state: 'GRADED',
        answers: [{ answerText: 'My explanation.' }],
        files: [{ filename: 'student-work.pdf', mimeType: 'application/pdf', sizeBytes: 2048 }],
        grade: { gradedBy: { id: fixture.schoolA.teacher.id } },
      },
    });
    expect(detail.body.submission.submittedAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
    expect(
      allJsonKeys(detail.body).filter((key) =>
        [
          'isCorrect',
          'is_correct',
          'blueprint',
          'sourceTemplateId',
          'storageKey',
          'gradedById',
          'passwordHash',
          'email',
        ].includes(key),
      ),
    ).toEqual([]);

    const mcqSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: mcqAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    const mcqDetail = await getReviewDetail(mcqAssignmentId, mcqSubmission.id).expect(200);
    expect(mcqDetail.body.submission.grade.gradedBy).toBeNull();
    expect(mcqDetail.body.assignment.items[0].options[0]).toEqual(
      expect.objectContaining({ text: 'First option' }),
    );
    expect(mcqDetail.body.assignment.items[0].options[0]).not.toHaveProperty('isCorrect');
  });

  it('validates, grades, and regrades only against the echoed submission timestamp', async () => {
    const submission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: submittedAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    const detail = await getReviewDetail(submittedAssignmentId, submission.id).expect(200);
    const submittedAt = detail.body.submission.submittedAt as string;
    expectError(
      await gradeReview(submittedAssignmentId, submission.id, {
        submittedAt: new Date(new Date(submittedAt).getTime() - 1000).toISOString(),
        level: '3',
      }),
      409,
      'SUBMISSION_CHANGED',
    );
    expect(
      await prisma.submission.findUniqueOrThrow({
        where: { id: submission.id },
        select: { status: true, gradePercent: true, gradedById: true },
      }),
    ).toMatchObject({ status: SubmissionStatus.SUBMITTED, gradePercent: null, gradedById: null });

    const missingLevel = await gradeReview(submittedAssignmentId, submission.id, {
      submittedAt,
    }).expect(422);
    expect(missingLevel.body).toMatchObject({
      code: 'SUBMISSION_GRADE_INVALID',
      details: [{ field: 'level', rule: 'required' }],
    });
    await gradeReview(submittedAssignmentId, submission.id, {
      submittedAt,
      level: '3',
      unknown: true,
    }).expect(400);
    const allProblems = await gradeReview(submittedAssignmentId, submission.id, {
      submittedAt: 'not-a-timestamp',
      rubricLevels: ['bad'],
    }).expect(422);
    expect(allProblems.body.details).toEqual(
      expect.arrayContaining([
        { field: 'level', rule: 'required' },
        { field: 'rubricLevels', rule: 'not_allowed_without_rubric' },
        { field: 'submittedAt', rule: 'must_match_iso_timestamp_with_milliseconds' },
      ]),
    );

    const graded = await gradeReview(submittedAssignmentId, submission.id, {
      submittedAt,
      level: '3',
      feedback: '  Clear explanation.  ',
    }).expect(200);
    expect(graded.headers['cache-control']).toBe('private, no-store');
    expect(graded.body.submission.grade).toMatchObject({
      percent: 74.5,
      level: '3',
      letter: 'B',
      rubricLevels: null,
      feedback: 'Clear explanation.',
      gradedBy: { id: fixture.schoolA.teacher.id },
    });
    expect(
      await prisma.submission.findUniqueOrThrow({
        where: { id: submission.id },
        select: { overallFeedback: true, gradedById: true },
      }),
    ).toEqual({
      overallFeedback: 'Clear explanation.',
      gradedById: fixture.schoolA.teacher.id,
    });

    const rubricSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: gradedAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    const rubricDetail = await getReviewDetail(gradedAssignmentId, rubricSubmission.id).expect(200);
    const rubricModeNotAllowed = await gradeReview(gradedAssignmentId, rubricSubmission.id, {
      submittedAt: rubricDetail.body.submission.submittedAt,
      level: '3',
    }).expect(422);
    expect(rubricModeNotAllowed.body.details).toEqual(
      expect.arrayContaining([
        { field: 'level', rule: 'not_allowed_for_rubric' },
        { field: 'rubricLevels', rule: 'required' },
      ]),
    );
    const wrongRubricLength = await gradeReview(gradedAssignmentId, rubricSubmission.id, {
      submittedAt: rubricDetail.body.submission.submittedAt,
      rubricLevels: ['4', '3'],
    }).expect(422);
    expect(wrongRubricLength.body.details).toEqual([
      { field: 'rubricLevels', rule: 'must_contain_exactly_4_levels' },
    ]);
    const invalidRubricLevel = await gradeReview(gradedAssignmentId, rubricSubmission.id, {
      submittedAt: rubricDetail.body.submission.submittedAt,
      rubricLevels: ['4', 'bad', '3', '3'],
    }).expect(422);
    expect(invalidRubricLevel.body.details).toEqual([
      { field: 'rubricLevels[1]', rule: 'invalid_level_code' },
    ]);
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const secondTeacher = await prisma.$transaction((tx) =>
      createTestTeacher(tx, fixture.schoolA.school.id, passwordHash, 'Second grading teacher'),
    );
    createdTeacherIds.push(secondTeacher.id);
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        teacherId: secondTeacher.id,
      },
    });
    const secondTeacherCookie = await loginAsCookie(app, secondTeacher);
    const regraded = await gradeReview(
      gradedAssignmentId,
      rubricSubmission.id,
      {
        submittedAt: rubricDetail.body.submission.submittedAt,
        rubricLevels: ['4', '4', '3', '3'],
        feedback: '  Revised rubric feedback.  ',
      },
      secondTeacherCookie,
    ).expect(200);
    expect(regraded.body.submission.grade).toMatchObject({
      percent: 82.25,
      level: '4-',
      letter: 'A-',
      rubricLevels: ['4', '4', '3', '3'],
      feedback: 'Revised rubric feedback.',
      gradedBy: { id: secondTeacher.id },
    });
    expect(
      (await getAssignment(gradedAssignmentId).expect(200)).body.submission.grade,
    ).toMatchObject({
      percent: 82.25,
      feedback: 'Revised rubric feedback.',
    });
    const secondTeacherAssignment = await prisma.deliveryTeacher.findFirstOrThrow({
      where: { deliveryId, teacherId: secondTeacher.id },
      select: { id: true },
    });
    await prisma.deliveryTeacher.update({
      where: { id: secondTeacherAssignment.id },
      data: { removedAt: new Date() },
    });
    expectError(
      await getReviewDetail(gradedAssignmentId, rubricSubmission.id, secondTeacherCookie),
      404,
      'NOT_FOUND',
    );

    const mcqSubmission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: mcqAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    expectError(
      await gradeReview(mcqAssignmentId, mcqSubmission.id, {
        submittedAt: detail.body.submission.submittedAt,
        level: '3',
      }),
      409,
      'ASSIGNMENT_AUTO_GRADED',
    );
  });

  it('serializes grading and resubmission without grading newly submitted answers', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const assignmentId = await createPublishedAssignment({
        title: `Concurrent grade ${attempt}`,
        dueAt: futureDueDate,
        blueprint: {
          allowResubmission: true,
          items: [{ type: 'TEXT', prompt: 'Explain.' }],
          rubric: null,
        },
      });
      const [item] = await getAssignmentItems(assignmentId);
      await submitAssignment(assignmentId, [
        { itemId: item!.id, answerText: 'Original answer.' },
      ]).expect(200);
      const submission = await prisma.submission.findUniqueOrThrow({
        where: {
          assignmentId_studentId: {
            assignmentId,
            studentId: fixture.schoolA.student.id,
          },
        },
        select: { id: true },
      });
      const detail = await getReviewDetail(assignmentId, submission.id).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const [gradeResponse] = await Promise.all([
        gradeReview(assignmentId, submission.id, {
          submittedAt: detail.body.submission.submittedAt,
          level: '4',
        }),
        submitAssignment(assignmentId, [{ itemId: item!.id, answerText: 'Resubmitted answer.' }]),
      ]);
      expect([200, 409]).toContain(gradeResponse.status);
      expectError(
        await gradeReview(assignmentId, submission.id, {
          submittedAt: detail.body.submission.submittedAt,
          level: '4',
        }),
        409,
        'SUBMISSION_CHANGED',
      );
      const final = await prisma.submission.findUniqueOrThrow({
        where: { id: submission.id },
        select: {
          status: true,
          answers: { select: { answerText: true } },
          gradePercent: true,
          gradedById: true,
        },
      });
      expect(final).toMatchObject({
        status: SubmissionStatus.SUBMITTED,
        answers: [{ answerText: 'Resubmitted answer.' }],
        gradePercent: null,
        gradedById: null,
      });
    }
  });

  it('enforces access scope and subscription checks before assignment reads', async () => {
    expectError(await getAssignments({}, unenrolledCookie), 404, 'NOT_FOUND');
    expectError(await getAssignment(moduleAssignmentId, unenrolledCookie), 404, 'NOT_FOUND');
    await prisma.deliveryEnrollment.update({
      where: { id: ownEnrollmentId },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });
    expectError(await getAssignments(), 404, 'NOT_FOUND');
    expectError(await getAssignment(moduleAssignmentId), 404, 'NOT_FOUND');
    await prisma.deliveryEnrollment.update({
      where: { id: ownEnrollmentId },
      data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
    });

    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    expectError(await getAssignments(), 404, 'NOT_FOUND');
    expectError(await getAssignment(moduleAssignmentId), 404, 'NOT_FOUND');
    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.ACTIVE },
    });

    expectError(await getAssignments({}, foreignStudentCookie), 404, 'NOT_FOUND');
    expectError(await getAssignments({}, teacherCookie), 403, 'FORBIDDEN');
    expectError(await getAssignment(moduleAssignmentId, teacherCookie), 403, 'FORBIDDEN');
    expectError(await getAssignments({}, adminCookie), 403, 'FORBIDDEN');
    expectError(await getAssignment(moduleAssignmentId, adminCookie), 403, 'FORBIDDEN');
    expectError(
      await getReviewList(submittedAssignmentId, {}, studentCookie),
      403,
      'PERMISSION_REQUIRED',
    );
    expectError(
      await getReviewList(submittedAssignmentId, {}, adminCookie),
      403,
      'PERMISSION_REQUIRED',
    );
    expectError(
      await getReviewList(submittedAssignmentId, {}, foreignTeacherCookie),
      404,
      'NOT_FOUND',
    );
    expectError(await getReviewList(otherDeliveryAssignmentId), 404, 'NOT_FOUND');
    const submission = await prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: submittedAssignmentId,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true },
    });
    expectError(
      await getReviewDetail(
        otherDeliveryAssignmentId,
        submission.id,
        teacherCookie,
        otherDeliveryId,
      ),
      404,
      'NOT_FOUND',
    );
    const teacherDetail = await getReviewDetail(submittedAssignmentId, submission.id).expect(200);
    const gradeBody = {
      submittedAt: teacherDetail.body.submission.submittedAt,
      level: '3',
    };
    const unassignedTeacher = await prisma.$transaction(async (tx) => {
      const hash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
      return createTestTeacher(tx, fixture.schoolA.school.id, hash, 'Unassigned grading teacher');
    });
    createdTeacherIds.push(unassignedTeacher.id);
    const unassignedTeacherCookie = await loginAsCookie(app, unassignedTeacher);
    expectError(
      await getReviewList(submittedAssignmentId, {}, unassignedTeacherCookie),
      404,
      'NOT_FOUND',
    );
    await getAssignments().unset('Cookie').expect(401);
    await getAssignment(moduleAssignmentId).unset('Cookie').expect(401);
    await getReviewList(submittedAssignmentId).unset('Cookie').expect(401);

    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    await getReviewList(submittedAssignmentId).expect(200);
    await getReviewDetail(submittedAssignmentId, submission.id).expect(200);
    expectError(
      await gradeReview(submittedAssignmentId, submission.id, gradeBody),
      409,
      'DELIVERY_NOT_ACTIVE',
    );
    // Delivery state is answered before the submission lookup, as in other assignment writes.
    expectError(
      await gradeReview(submittedAssignmentId, randomUUID(), gradeBody),
      409,
      'DELIVERY_NOT_ACTIVE',
    );
    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.ACTIVE },
    });
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 2, end_date = business_today() - 1
      WHERE id = ${subscriptionId}::uuid
    `;
    await getReviewList(submittedAssignmentId).expect(200);
    await getReviewDetail(submittedAssignmentId, submission.id).expect(200);
    expectError(
      await gradeReview(submittedAssignmentId, submission.id, gradeBody),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
    expectError(
      await gradeReview(submittedAssignmentId, randomUUID(), gradeBody),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
    expectError(await getAssignments(), 403, 'SUBSCRIPTION_EXPIRED');
    expectError(await getAssignment(moduleAssignmentId), 403, 'SUBSCRIPTION_EXPIRED');
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 1, end_date = business_today() + 30
      WHERE id = ${subscriptionId}::uuid
    `;
  });
});
