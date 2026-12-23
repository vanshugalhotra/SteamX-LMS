/**
 * Student assignment reads (list, detail, grades, progress) and teacher review reads on one fixture
 * delivery. Tests only read the fixture or restore what they change. Submit and grading writes live
 * in assignment-submissions.e2e-spec.ts; role and tenant codes per route in the access matrix.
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
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  Prisma,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestStudent,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const futureDueDate = '2099-12-31T23:59:59.000Z';

describe('Student assignment reads (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let otherStudent: TestUserFixture;
  let unenrolledStudent: TestUserFixture;
  let origin: string;
  let studentCookie: string;
  let unenrolledCookie: string;
  let teacherCookie: string;
  let foreignTeacherCookie: string;
  let foreignStudentCookie: string;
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
  const courseIds: string[] = [];
  const deliveryIds: string[] = [];
  const assignmentIds: string[] = [];
  const createdStudentIds: string[] = [];

  let moduleAssignmentId: string;
  let submittedAssignmentId: string;
  let gradedAssignmentId: string;
  let mcqAssignmentId: string;
  let lateAssignmentId: string;
  let lateNoSubmissionAssignmentId: string;
  let unpublishedAssignmentId: string;
  let draftAssignmentId: string;
  let unreleasedAssignmentId: string;
  let unreleasedModuleAssignmentId: string;
  let archivedAssignmentId: string;
  let otherDeliveryAssignmentId: string;
  let courseAssignmentId: string;
  let foreignAssignmentId: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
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

    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: fixture.schoolA.student.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
    });
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: otherStudent.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
    });

    [studentCookie, unenrolledCookie, teacherCookie, foreignTeacherCookie, foreignStudentCookie] =
      await Promise.all([
        loginAsCookie(app, fixture.schoolA.student),
        loginAsCookie(app, unenrolledStudent),
        loginAsCookie(app, fixture.schoolA.teacher),
        loginAsCookie(app, fixture.schoolB.teacher),
        loginAsCookie(app, fixture.schoolB.student),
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
    const unreleasedModule = await prisma.module.create({
      data: {
        courseId,
        title: `Unreleased module ${randomUUID()}`,
        position: 2,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    unreleasedModuleAssignmentId = await createPublishedAssignment({
      title: 'Unreleased module assignment',
      moduleId: unreleasedModule.id,
      dueAt: futureDueDate,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Hidden until a lesson is released.' }],
        rubric: null,
      },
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
    // Multiple-choice results open at the due date; the reads below cover the open state.
    await prisma.assignment.update({
      where: { id: mcqAssignmentId },
      data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
    });
    await createSubmission(lateAssignmentId, fixture.schoolA.student.id);
    await createSubmission(unpublishedAssignmentId, fixture.schoolA.student.id);
    await createSubmission(moduleAssignmentId, otherStudent.id);
    // Unpublished after the student submitted: it must stay hidden even with a submission.
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${unpublishedAssignmentId}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(200);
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
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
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

  function ownSubmission(assignmentId: string) {
    return prisma.submission.findUniqueOrThrow({
      where: { assignmentId_studentId: { assignmentId, studentId: fixture.schoolA.student.id } },
      select: { id: true },
    });
  }

  /** A valid overall grade for the submission's current state, as a teacher would echo it. */
  async function currentGradeBody(submissionId: string) {
    const detail = await getReviewDetail(submittedAssignmentId, submissionId).expect(200);
    return { submittedAt: detail.body.submission.submittedAt as string, level: '3' };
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
    // Visible: module, course, submitted, graded, MCQ, late, late-unsubmitted, archived-lesson.
    expect(response.body.assignments).toEqual({
      total: 8,
      pending: 4,
      submitted: 2,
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
    expect(byId.has(unreleasedModuleAssignmentId)).toBe(false);
    expect(byId.has(draftAssignmentId)).toBe(false);
    expect(byId.has(unpublishedAssignmentId)).toBe(false);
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

  it.each([
    ['a draft assignment', () => draftAssignmentId],
    ['an assignment on an unreleased lesson', () => unreleasedAssignmentId],
    ['an assignment on a module with no released lesson', () => unreleasedModuleAssignmentId],
    ['an unpublished assignment', () => unpublishedAssignmentId],
    ['another delivery’s assignment', () => otherDeliveryAssignmentId],
  ])('rejects a submit to %s with 404, matching student reads', async (_case, assignmentId) => {
    expectError(await submitAssignment(assignmentId(), []), 404, 'NOT_FOUND');
  });

  it('hides drafts, unpublished assignments, other deliveries’ assignments, and unreleased anchors', async () => {
    for (const hiddenId of [
      draftAssignmentId,
      unpublishedAssignmentId,
      otherDeliveryAssignmentId,
      foreignAssignmentId,
      unreleasedAssignmentId,
      unreleasedModuleAssignmentId,
    ]) {
      expectError(await getAssignment(hiddenId), 404, 'NOT_FOUND');
    }
  });

  it('shows an archived-lesson assignment only while its lesson stays released', async () => {
    expect((await getAssignment(archivedAssignmentId).expect(200)).body.id).toBe(
      archivedAssignmentId,
    );
    await prisma.deliveryLessonRelease.deleteMany({
      where: { deliveryId, lessonId: archivedLessonId },
    });
    try {
      expectError(await getAssignment(archivedAssignmentId), 404, 'NOT_FOUND');
    } finally {
      // Only ACTIVE lessons can be released, so the fixture's archived lesson is re-released the
      // way it was set up: release while ACTIVE, then archive.
      await prisma.lesson.update({
        where: { id: archivedLessonId },
        data: { status: ContentStatus.ACTIVE },
      });
      await prisma.deliveryLessonRelease.create({
        data: {
          deliveryId,
          lessonId: archivedLessonId,
          schoolId: fixture.schoolA.school.id,
          courseId,
        },
      });
      await prisma.lesson.update({
        where: { id: archivedLessonId },
        data: { status: ContentStatus.ARCHIVED },
      });
    }
  });

  it('lists every active enrollment with its submission state, ordered and paginated', async () => {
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
  });

  it('lists only students actively enrolled in the requested delivery', async () => {
    expect(
      (
        await getReviewList(otherDeliveryAssignmentId, {}, teacherCookie, otherDeliveryId).expect(
          200,
        )
      ).body.items,
    ).toEqual([]);
    const otherEnrollment = await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: otherDeliveryId,
        studentId: unenrolledStudent.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
      select: { id: true },
    });
    const peerEnrollment = await prisma.deliveryEnrollment.findFirstOrThrow({
      where: { deliveryId, studentId: otherStudent.id },
      select: { id: true },
    });
    await prisma.deliveryEnrollment.update({
      where: { id: peerEnrollment.id },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });
    try {
      const otherDeliveryRows = (
        await getReviewList(otherDeliveryAssignmentId, {}, teacherCookie, otherDeliveryId).expect(
          200,
        )
      ).body.items;
      expect(otherDeliveryRows.map((row: { studentId: string }) => row.studentId)).toEqual([
        unenrolledStudent.id,
      ]);
      const rows = (await getReviewList(submittedAssignmentId).expect(200)).body.items;
      expect(rows.map((row: { studentId: string }) => row.studentId)).toEqual([
        fixture.schoolA.student.id,
      ]);
    } finally {
      await prisma.deliveryEnrollment.update({
        where: { id: peerEnrollment.id },
        data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
      });
      await prisma.deliveryEnrollment.delete({ where: { id: otherEnrollment.id } });
    }
  });

  it('returns teacher-safe submission detail without answer keys or storage data', async () => {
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

  it('hides the delivery’s assignments from unenrolled and other-school students', async () => {
    expectError(await getAssignments({}, unenrolledCookie), 404, 'NOT_FOUND');
    expectError(await getAssignment(moduleAssignmentId, unenrolledCookie), 404, 'NOT_FOUND');
    expectError(await getAssignments({}, foreignStudentCookie), 404, 'NOT_FOUND');
  });

  it('returns 404 for a submission requested through another delivery’s assignment', async () => {
    const submission = await ownSubmission(submittedAssignmentId);
    expectError(await getReviewList(otherDeliveryAssignmentId), 404, 'NOT_FOUND');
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
  });

  it('keeps teacher review reads but hides student reads and blocks grading while the delivery is inactive', async () => {
    const submission = await ownSubmission(submittedAssignmentId);
    const gradeBody = await currentGradeBody(submission.id);
    await prisma.delivery.update({
      where: { id: deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    try {
      expectError(await getAssignments(), 404, 'NOT_FOUND');
      expectError(await getAssignment(moduleAssignmentId), 404, 'NOT_FOUND');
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
    } finally {
      await prisma.delivery.update({
        where: { id: deliveryId },
        data: { status: DeliveryStatus.ACTIVE },
      });
    }
  });

  it('keeps teacher review reads but answers 403 to student reads and grading once the subscription ends', async () => {
    const submission = await ownSubmission(submittedAssignmentId);
    const gradeBody = await currentGradeBody(submission.id);
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 2, end_date = business_today() - 1
      WHERE id = ${subscriptionId}::uuid
    `;
    try {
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
    } finally {
      await prisma.$executeRaw`
        UPDATE subscriptions
        SET start_date = business_today() - 1, end_date = business_today() + 30
        WHERE id = ${subscriptionId}::uuid
      `;
    }
  });
});
