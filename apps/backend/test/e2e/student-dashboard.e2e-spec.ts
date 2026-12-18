import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  ItemType,
  LessonAudience,
  SchoolStatus,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import type { StudentCourseResponseDto } from '../../src/dashboard/dto/student-course-response.dto.js';
import type { StudentAssignmentItemDto } from '../../src/dashboard/dto/student-assignments-response.dto.js';
import type { StudentRecentGradeItemDto } from '../../src/dashboard/dto/student-recent-grades-response.dto.js';
import { StudentDashboardRepository } from '../../src/dashboard/student/student-dashboard.repository.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestStudent,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe('Student dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let emptyStudentCookie: string;
  let foreignStudentCookie: string;
  let peer: TestUserFixture;
  let emptyStudent: TestUserFixture;
  const courseIds: string[] = [];
  const deliveryIds: string[] = [];
  const assignmentIds: string[] = [];
  const createdStudentIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Student dashboard e2e tests require a configured CORS_ORIGINS entry.');
    }
  });

  beforeEach(async () => {
    fixture = await createTwoSchoolFixture(prisma);
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    [peer, emptyStudent] = await Promise.all([
      prisma.$transaction((tx) =>
        createTestStudent(
          tx,
          fixture.schoolA.school.id,
          fixture.schoolA.section.id,
          passwordHash,
          'Student dashboard peer',
        ),
      ),
      prisma.$transaction((tx) =>
        createTestStudent(
          tx,
          fixture.schoolA.school.id,
          fixture.schoolA.section.id,
          passwordHash,
          'Student dashboard empty',
        ),
      ),
    ]);
    createdStudentIds.push(peer.id, emptyStudent.id);

    [adminCookie, teacherCookie, studentCookie, emptyStudentCookie, foreignStudentCookie] =
      await Promise.all([
        loginAsCookie(app, fixture.admin),
        loginAsCookie(app, fixture.schoolA.teacher),
        loginAsCookie(app, fixture.schoolA.student),
        loginAsCookie(app, emptyStudent),
        loginAsCookie(app, fixture.schoolB.student),
      ]);
  });

  afterEach(async () => {
    if (fixture) {
      await prisma.$transaction(async (tx) => {
        await tx.submissionAnswer.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submission.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignment.updateMany({
          where: { id: { in: assignmentIds }, status: AssignmentStatus.PUBLISHED },
          data: { status: AssignmentStatus.UNPUBLISHED },
        });
        await tx.assignmentItemOption.deleteMany({
          where: { item: { assignmentId: { in: assignmentIds } } },
        });
        await tx.assignmentItem.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
        await tx.lessonCompletion.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryEnrollment.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryLessonRelease.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
        await tx.subscription.deleteMany({
          where: {
            schoolId: { in: [fixture.schoolA.school.id, fixture.schoolB.school.id] },
            courseId: { in: courseIds },
          },
        });
        await tx.lesson.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.module.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.course.deleteMany({ where: { id: { in: courseIds } } });
        await tx.school.update({
          where: { id: fixture.schoolB.school.id },
          data: { status: SchoolStatus.ACTIVE },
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
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    courseIds.length = 0;
    deliveryIds.length = 0;
    assignmentIds.length = 0;
    createdStudentIds.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('protects both student dashboard assignment endpoints by role', async () => {
    for (const endpoint of [
      '/api/v1/dashboard/student/assignments',
      '/api/v1/dashboard/student/recent-grades',
    ]) {
      await request(app.getHttpServer()).get(endpoint).expect(401);
      await request(app.getHttpServer()).get(endpoint).set('Cookie', adminCookie).expect(403);
      await request(app.getHttpServer()).get(endpoint).set('Cookie', teacherCookie).expect(403);
    }
  });

  describe('assignments', () => {
    it('returns only unsubmitted published assignments in valid scoped deliveries', async () => {
      const fixedNow = new Date();
      const courseId = await createCourse(fixture.schoolA.school.id, 'Student assignments');
      const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Main');
      await Promise.all([
        enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id),
        enroll(deliveryId, fixture.schoolA.school.id, peer.id),
      ]);

      const moduleId = await createModule(courseId, 'Anchored module', 1);
      const lesson = await createLesson(courseId, moduleId, 'Anchored lesson', 1);
      const dueOffsets = [
        -HOUR_MS,
        -120 * DAY_MS,
        -10 * DAY_MS,
        -60 * DAY_MS,
        6 * DAY_MS + 23 * HOUR_MS,
        4 * DAY_MS,
        3 * DAY_MS,
        DAY_MS,
        2 * DAY_MS,
        7 * DAY_MS + HOUR_MS,
        8 * DAY_MS,
      ];
      const hiddenModuleId = await createModule(courseId, 'Unreleased module', 2);
      const teacherOnlyLesson = await createLesson(
        courseId,
        hiddenModuleId,
        'Teacher-only lesson',
        1,
      );
      const draftLesson = await createLesson(
        courseId,
        hiddenModuleId,
        'Draft lesson',
        2,
        ContentStatus.DRAFT,
      );
      await release(deliveryId, teacherOnlyLesson.id, fixture.schoolA.school.id, courseId);
      await prisma.lesson.update({
        where: { id: teacherOnlyLesson.id },
        data: { audience: LessonAudience.TEACHER_ONLY },
      });
      await release(deliveryId, lesson.id, fixture.schoolA.school.id, courseId);
      const assignments = await Promise.all(
        dueOffsets.map((offset, index) =>
          createDashboardAssignment(
            deliveryId,
            fixture.schoolA.school.id,
            courseId,
            `Assignment ${index}`,
            new Date(fixedNow.getTime() + offset),
            index === 4
              ? { lessonId: lesson.id }
              : index === 5
                ? { moduleId: hiddenModuleId }
                : index === 6
                  ? // A TEACHER_ONLY anchor cannot be published (DB trigger); use another hidden anchor.
                    { moduleId: hiddenModuleId }
                  : index === 7
                    ? { lessonId: draftLesson.id }
                    : index === 9
                      ? { moduleId }
                      : undefined,
          ),
        ),
      );

      await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          assignmentId: assignments[0]!,
          studentId: peer.id,
        },
      });

      const submittedAssignment = await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Submitted',
        new Date(fixedNow.getTime() - HOUR_MS),
      );
      const gradedAssignment = await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Already graded',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          assignmentId: submittedAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.SUBMITTED,
        },
      });
      await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          assignmentId: gradedAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 84,
          gradedAt: fixedNow,
          gradedById: fixture.schoolA.teacher.id,
        },
      });
      await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Draft',
        new Date(fixedNow.getTime() + DAY_MS),
        undefined,
        AssignmentStatus.DRAFT,
      );
      await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Unpublished',
        new Date(fixedNow.getTime() + DAY_MS),
        undefined,
        AssignmentStatus.UNPUBLISHED,
      );

      const unassignedCourse = await createCourse(fixture.schoolA.school.id, 'Other delivery');
      const unassignedDelivery = await createDelivery(
        fixture.schoolA.school.id,
        unassignedCourse,
        'Not enrolled',
      );
      await createDashboardAssignment(
        unassignedDelivery,
        fixture.schoolA.school.id,
        unassignedCourse,
        'Other delivery assignment',
        new Date(fixedNow.getTime() + DAY_MS),
      );

      const endedCourse = await createCourse(fixture.schoolA.school.id, 'Ended enrollment');
      const endedDelivery = await createDelivery(fixture.schoolA.school.id, endedCourse, 'Ended');
      await enroll(endedDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      await prisma.deliveryEnrollment.update({
        where: {
          deliveryId_studentId: {
            deliveryId: endedDelivery,
            studentId: fixture.schoolA.student.id,
          },
        },
        data: {
          status: EnrollmentStatus.REMOVED,
          endedAt: new Date(),
          endedById: fixture.admin.id,
        },
      });
      await createDashboardAssignment(
        endedDelivery,
        fixture.schoolA.school.id,
        endedCourse,
        'Ended enrollment assignment',
        new Date(fixedNow.getTime() + DAY_MS),
      );

      const inactiveCourse = await createCourse(fixture.schoolA.school.id, 'Inactive delivery');
      const inactiveDelivery = await createDelivery(
        fixture.schoolA.school.id,
        inactiveCourse,
        'Inactive',
      );
      await enroll(inactiveDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      await createDashboardAssignment(
        inactiveDelivery,
        fixture.schoolA.school.id,
        inactiveCourse,
        'Inactive delivery assignment',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      await prisma.delivery.update({
        where: { id: inactiveDelivery },
        data: { status: DeliveryStatus.INACTIVE },
      });

      const expiredCourse = await createCourse(fixture.schoolA.school.id, 'Expired access');
      const expiredDelivery = await createDelivery(
        fixture.schoolA.school.id,
        expiredCourse,
        'Expired',
      );
      await enroll(expiredDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      await createDashboardAssignment(
        expiredDelivery,
        fixture.schoolA.school.id,
        expiredCourse,
        'Expired access assignment',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      await prisma.subscription.updateMany({
        where: { schoolId: fixture.schoolA.school.id, courseId: expiredCourse },
        data: { endDate: dateValue('2000-01-01') },
      });

      const foreignCourse = await createCourse(fixture.schoolB.school.id, 'Other school');
      const foreignDelivery = await createDelivery(
        fixture.schoolB.school.id,
        foreignCourse,
        'Foreign',
      );
      await enroll(foreignDelivery, fixture.schoolB.school.id, fixture.schoolB.student.id);
      const foreignAssignment = await createDashboardAssignment(
        foreignDelivery,
        fixture.schoolB.school.id,
        foreignCourse,
        'Other school assignment',
        new Date(fixedNow.getTime() + DAY_MS),
      );

      const response = await request(app.getHttpServer())
        .get('/api/v1/dashboard/student/assignments')
        .set('Cookie', studentCookie)
        .expect(200);
      const body = response.body as { total: number; items: StudentAssignmentItemDto[] };
      expect(body.total).toBe(10);
      expect(body.items.map(({ assignmentId }) => assignmentId)).toEqual([
        assignments[1],
        assignments[3],
        assignments[2],
        assignments[0],
        assignments[8],
        assignments[6],
        assignments[5],
        assignments[4],
        assignments[9],
        assignments[10],
      ]);
      expect(body.items.map(({ status }) => status)).toEqual([
        'OVERDUE',
        'OVERDUE',
        'OVERDUE',
        'OVERDUE',
        'DUE_SOON',
        'DUE_SOON',
        'DUE_SOON',
        'DUE_SOON',
        'PENDING',
        'PENDING',
      ]);
      // A lesson anchor students cannot open (here a DRAFT lesson) hides the assignment.
      expect(body.items.map(({ assignmentId }) => assignmentId)).not.toContain(assignments[7]);
      expect(body.items[5]).toMatchObject({
        moduleId: null,
        lessonId: null,
      });
      expect(body.items[6]).toMatchObject({
        moduleId: null,
        lessonId: null,
      });
      expect(body.items[7]).toMatchObject({
        moduleId,
        lessonId: lesson.id,
      });
      expect(body.items[8]).toMatchObject({
        moduleId,
        lessonId: null,
        dueAt: new Date(fixedNow.getTime() + 7 * DAY_MS + HOUR_MS).toISOString(),
      });
      expect(body.items.map(({ assignmentId }) => assignmentId)).not.toContain(submittedAssignment);
      expect(body.items.map(({ assignmentId }) => assignmentId)).not.toContain(gradedAssignment);

      const foreignResponse = await request(app.getHttpServer())
        .get('/api/v1/dashboard/student/assignments')
        .set('Cookie', foreignStudentCookie)
        .expect(200);
      expect(
        (foreignResponse.body as { items: StudentAssignmentItemDto[] }).items.map(
          ({ assignmentId }) => assignmentId,
        ),
      ).toEqual([foreignAssignment]);
    });

    it('lists only assignments the learning view lets the student open', async () => {
      const schoolId = fixture.schoolA.school.id;
      const overdue = new Date(Date.now() - HOUR_MS);
      const courseId = await createCourse(schoolId, 'Assignment visibility');
      const deliveryId = await createDelivery(schoolId, courseId, 'Visibility');
      await enroll(deliveryId, schoolId, fixture.schoolA.student.id);
      const moduleId = await createModule(courseId, 'Visibility module', 1);
      const releasedLesson = await createLesson(courseId, moduleId, 'Released', 1);
      const unreleasedLesson = await createLesson(courseId, moduleId, 'Unreleased', 2);
      const draftLesson = await createLesson(courseId, moduleId, 'Draft', 3, ContentStatus.DRAFT);
      const withdrawnLesson = await createLesson(courseId, moduleId, 'Release withdrawn', 4);
      await release(deliveryId, releasedLesson.id, schoolId, courseId);
      await release(deliveryId, withdrawnLesson.id, schoolId, courseId);

      const create = (title: string, anchor?: { moduleId?: string; lessonId?: string }) =>
        createDashboardAssignment(deliveryId, schoolId, courseId, title, overdue, anchor);
      const visible = [
        await create('Unanchored'),
        await create('Module anchored', { moduleId }),
        await create('Released lesson', { lessonId: releasedLesson.id }),
      ];
      await create('Unreleased lesson', { lessonId: unreleasedLesson.id });
      await create('Draft lesson', { lessonId: draftLesson.id });
      await create('Withdrawn release', { lessonId: withdrawnLesson.id });
      await prisma.deliveryLessonRelease.delete({
        where: { deliveryId_lessonId: { deliveryId, lessonId: withdrawnLesson.id } },
      });

      const [dashboard, learning] = await Promise.all([
        request(app.getHttpServer())
          .get('/api/v1/dashboard/student/assignments')
          .set('Cookie', studentCookie)
          .expect(200),
        request(app.getHttpServer())
          .get(`/api/v1/learning/deliveries/${deliveryId}/assignments`)
          .set('Cookie', studentCookie)
          .expect(200),
      ]);
      const dashboardBody = dashboard.body as { total: number; items: StudentAssignmentItemDto[] };
      const learningIds = (learning.body as { items: { id: string }[] }).items.map(({ id }) => id);
      const dashboardIds = dashboardBody.items.map(({ assignmentId }) => assignmentId);
      expect(dashboardBody.total).toBe(visible.length);
      expect([...dashboardIds].sort()).toEqual([...visible].sort());
      expect([...learningIds].sort()).toEqual([...visible].sort());
    });
  });

  describe('recent grades', () => {
    it('hides grades of assignments the student can no longer open', async () => {
      const schoolId = fixture.schoolA.school.id;
      const courseId = await createCourse(schoolId, 'Hidden grades');
      const deliveryId = await createDelivery(schoolId, courseId, 'Hidden grades');
      await enroll(deliveryId, schoolId, fixture.schoolA.student.id);
      const moduleId = await createModule(courseId, 'Grades module', 1);
      const lesson = await createLesson(courseId, moduleId, 'Later unreleased', 1);
      await release(deliveryId, lesson.id, schoolId, courseId);
      const dueAt = new Date(Date.now() + DAY_MS);
      const visible = await createDashboardAssignment(
        deliveryId,
        schoolId,
        courseId,
        'Visible',
        dueAt,
      );
      const unpublished = await createDashboardAssignment(
        deliveryId,
        schoolId,
        courseId,
        'Unpublished after grading',
        dueAt,
      );
      const unreleased = await createDashboardAssignment(
        deliveryId,
        schoolId,
        courseId,
        'Lesson unreleased after grading',
        dueAt,
        { lessonId: lesson.id },
      );
      for (const assignmentId of [visible, unpublished, unreleased]) {
        await prisma.submission.create({
          data: {
            schoolId,
            deliveryId,
            assignmentId,
            studentId: fixture.schoolA.student.id,
            status: SubmissionStatus.GRADED,
            gradePercent: 75,
            gradedAt: new Date(),
            gradedById: fixture.schoolA.teacher.id,
            overallFeedback: 'Hidden feedback',
          },
        });
      }
      await prisma.assignment.update({
        where: { id: unpublished },
        data: { status: AssignmentStatus.UNPUBLISHED },
      });
      await prisma.deliveryLessonRelease.delete({
        where: { deliveryId_lessonId: { deliveryId, lessonId: lesson.id } },
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/dashboard/student/recent-grades')
        .set('Cookie', studentCookie)
        .expect(200);
      const items = (response.body as { items: StudentRecentGradeItemDto[] }).items;
      expect(items.map(({ assignmentId }) => assignmentId)).toEqual([visible]);
    });

    it('returns only the caller recent graded submissions with safe previews', async () => {
      const fixedNow = new Date();
      const courseId = await createCourse(fixture.schoolA.school.id, 'Recent grades');
      const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Grades');
      await Promise.all([
        enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id),
        enroll(deliveryId, fixture.schoolA.school.id, peer.id),
      ]);
      const feedbacks = [
        'a'.repeat(120),
        'b'.repeat(121),
        null,
        'Teacher feedback',
        'Older feedback',
      ];
      const gradedSubmissionIds: string[] = [];
      for (const [index, feedback] of feedbacks.entries()) {
        const assignmentId = await createDashboardAssignment(
          deliveryId,
          fixture.schoolA.school.id,
          courseId,
          `Grade ${index}`,
          new Date(fixedNow.getTime() + DAY_MS),
        );
        const submission = await prisma.submission.create({
          data: {
            schoolId: fixture.schoolA.school.id,
            deliveryId,
            assignmentId,
            studentId: fixture.schoolA.student.id,
            status: SubmissionStatus.GRADED,
            gradePercent: 87.5,
            gradedAt: new Date(fixedNow.getTime() - index * HOUR_MS),
            gradedById: fixture.schoolA.teacher.id,
            overallFeedback: feedback,
          },
          select: { id: true },
        });
        gradedSubmissionIds.push(submission.id);
      }

      const mcqDraftId = await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Auto-graded choice',
        new Date(fixedNow.getTime() + DAY_MS),
        undefined,
        AssignmentStatus.DRAFT,
      );
      const item = await prisma.assignmentItem.create({
        data: {
          assignmentId: mcqDraftId,
          position: 1,
          type: ItemType.SINGLE_CHOICE,
          prompt: 'Choose the correct option.',
        },
        select: { id: true },
      });
      const options = await prisma.assignmentItemOption.createManyAndReturn({
        data: [
          { itemId: item.id, position: 1, text: 'Correct', isCorrect: true },
          { itemId: item.id, position: 2, text: 'Incorrect', isCorrect: false },
        ],
        select: { id: true, isCorrect: true },
      });
      await prisma.assignment.update({
        where: { id: mcqDraftId },
        data: {
          status: AssignmentStatus.PUBLISHED,
          publishedAt: fixedNow,
        },
      });
      await request(app.getHttpServer())
        .put(`/api/v1/learning/deliveries/${deliveryId}/assignments/${mcqDraftId}/submission`)
        .set('Origin', origin)
        .set('Cookie', studentCookie)
        .send({
          answers: [
            { itemId: item.id, selectedOptionId: options.find(({ isCorrect }) => isCorrect)?.id },
          ],
        })
        .expect(200);
      const mcqSubmission = await prisma.submission.findUniqueOrThrow({
        where: {
          assignmentId_studentId: {
            assignmentId: mcqDraftId,
            studentId: fixture.schoolA.student.id,
          },
        },
        select: { id: true, status: true, gradedById: true },
      });
      expect(mcqSubmission.status).toBe(SubmissionStatus.GRADED);
      expect(mcqSubmission.gradedById).toBeNull();
      await prisma.submission.update({
        where: { id: mcqSubmission.id },
        data: { gradedAt: new Date(fixedNow.getTime() - 2.5 * HOUR_MS) },
      });
      gradedSubmissionIds.splice(3, 0, mcqSubmission.id);

      const submittedOnlyAssignment = await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Not graded',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          assignmentId: submittedOnlyAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.SUBMITTED,
        },
      });

      const peerAssignment = await createDashboardAssignment(
        deliveryId,
        fixture.schoolA.school.id,
        courseId,
        'Peer grade',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId,
          assignmentId: peerAssignment,
          studentId: peer.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 100,
          gradedAt: new Date(fixedNow.getTime() + HOUR_MS),
          gradedById: fixture.schoolA.teacher.id,
        },
        select: { id: true },
      });

      const endedCourse = await createCourse(fixture.schoolA.school.id, 'Ended grade enrollment');
      const endedDelivery = await createDelivery(
        fixture.schoolA.school.id,
        endedCourse,
        'Ended grade enrollment',
      );
      await enroll(endedDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      const endedAssignment = await createDashboardAssignment(
        endedDelivery,
        fixture.schoolA.school.id,
        endedCourse,
        'Ended enrollment grade',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      const endedSubmission = await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId: endedDelivery,
          assignmentId: endedAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 100,
          gradedAt: new Date(fixedNow.getTime() + 2 * HOUR_MS),
          gradedById: fixture.schoolA.teacher.id,
        },
        select: { id: true },
      });
      await prisma.deliveryEnrollment.update({
        where: {
          deliveryId_studentId: {
            deliveryId: endedDelivery,
            studentId: fixture.schoolA.student.id,
          },
        },
        data: {
          status: EnrollmentStatus.REMOVED,
          endedAt: new Date(),
          endedById: fixture.admin.id,
        },
      });

      const inactiveCourse = await createCourse(
        fixture.schoolA.school.id,
        'Inactive grade delivery',
      );
      const inactiveDelivery = await createDelivery(
        fixture.schoolA.school.id,
        inactiveCourse,
        'Inactive grade delivery',
      );
      await enroll(inactiveDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      const inactiveAssignment = await createDashboardAssignment(
        inactiveDelivery,
        fixture.schoolA.school.id,
        inactiveCourse,
        'Inactive delivery grade',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      const inactiveSubmission = await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId: inactiveDelivery,
          assignmentId: inactiveAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 100,
          gradedAt: new Date(fixedNow.getTime() + 2 * HOUR_MS),
          gradedById: fixture.schoolA.teacher.id,
        },
        select: { id: true },
      });
      await prisma.delivery.update({
        where: { id: inactiveDelivery },
        data: { status: DeliveryStatus.INACTIVE },
      });

      const expiredCourse = await createCourse(fixture.schoolA.school.id, 'Expired grades');
      const expiredDelivery = await createDelivery(
        fixture.schoolA.school.id,
        expiredCourse,
        'Expired',
      );
      await enroll(expiredDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id);
      const expiredAssignment = await createDashboardAssignment(
        expiredDelivery,
        fixture.schoolA.school.id,
        expiredCourse,
        'Expired grade',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      const expiredSubmission = await prisma.submission.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId: expiredDelivery,
          assignmentId: expiredAssignment,
          studentId: fixture.schoolA.student.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 100,
          gradedAt: new Date(fixedNow.getTime() + HOUR_MS),
          gradedById: fixture.schoolA.teacher.id,
        },
        select: { id: true },
      });
      await prisma.subscription.updateMany({
        where: { schoolId: fixture.schoolA.school.id, courseId: expiredCourse },
        data: { endDate: dateValue('2000-01-01') },
      });

      const foreignCourse = await createCourse(fixture.schoolB.school.id, 'Foreign grades');
      const foreignDelivery = await createDelivery(
        fixture.schoolB.school.id,
        foreignCourse,
        'Foreign grades',
      );
      await enroll(foreignDelivery, fixture.schoolB.school.id, fixture.schoolB.student.id);
      const foreignAssignment = await createDashboardAssignment(
        foreignDelivery,
        fixture.schoolB.school.id,
        foreignCourse,
        'Foreign grade',
        new Date(fixedNow.getTime() + DAY_MS),
      );
      const foreignSubmission = await prisma.submission.create({
        data: {
          schoolId: fixture.schoolB.school.id,
          deliveryId: foreignDelivery,
          assignmentId: foreignAssignment,
          studentId: fixture.schoolB.student.id,
          status: SubmissionStatus.GRADED,
          gradePercent: 100,
          gradedAt: new Date(fixedNow.getTime() + 3 * HOUR_MS),
          gradedById: fixture.schoolB.teacher.id,
        },
        select: { id: true },
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/dashboard/student/recent-grades')
        .set('Cookie', studentCookie)
        .expect(200);
      const body = response.body as { items: StudentRecentGradeItemDto[] };
      expect(body.items).toHaveLength(5);
      expect(body.items.map(({ submissionId }) => submissionId)).toEqual(
        gradedSubmissionIds.slice(0, 5),
      );
      expect(body.items[0]?.feedbackPreview).toBe('a'.repeat(120));
      expect(body.items[1]?.feedbackPreview).toBe(`${'b'.repeat(120)}…`);
      expect(body.items[2]?.feedbackPreview).toBeNull();
      expect(body.items[3]).toMatchObject({
        submissionId: mcqSubmission.id,
        isAutoGraded: true,
      });
      expect(body.items[0]?.level).toBe('4');
      expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(
        [
          'assignmentId',
          'assignmentTitle',
          'courseTitle',
          'feedbackPreview',
          'gradePercent',
          'gradedAt',
          'isAutoGraded',
          'level',
          'submissionId',
          'deliveryId',
        ].sort(),
      );
      expect(body.items.map(({ submissionId }) => submissionId)).not.toContain(
        expiredSubmission.id,
      );
      expect(body.items.map(({ submissionId }) => submissionId)).not.toContain(endedSubmission.id);
      expect(body.items.map(({ submissionId }) => submissionId)).not.toContain(
        inactiveSubmission.id,
      );
      expect(body.items.map(({ submissionId }) => submissionId)).not.toContain(
        foreignSubmission.id,
      );

      const foreignResponse = await request(app.getHttpServer())
        .get('/api/v1/dashboard/student/recent-grades')
        .set('Cookie', foreignStudentCookie)
        .expect(200);
      expect(
        (foreignResponse.body as { items: StudentRecentGradeItemDto[] }).items.map(
          ({ submissionId }) => submissionId,
        ),
      ).toEqual([foreignSubmission.id]);
      await prisma.school.update({
        where: { id: fixture.schoolB.school.id },
        data: { status: SchoolStatus.INACTIVE },
      });
      expect(
        await app
          .get(StudentDashboardRepository)
          .findStudentRecentGrades(
            fixture.schoolB.student.id,
            fixture.schoolB.school.id,
            new Date(),
          ),
      ).toEqual([]);
    });
  });

  it('returns the caller progress for released student-visible lessons', async () => {
    const courseA = await createCourse(fixture.schoolA.school.id, 'A Course');
    const courseB = await createCourse(fixture.schoolA.school.id, 'B Course');
    const expiredCourse = await createCourse(fixture.schoolA.school.id, 'C Expired Course');
    const deliveries = {
      empty: await createDelivery(fixture.schoolA.school.id, courseA, 'A Nothing'),
      complete: await createDelivery(fixture.schoolA.school.id, courseA, 'Z Up-to-date'),
      inProgress: await createDelivery(fixture.schoolA.school.id, courseB, 'B In-progress'),
      expired: await createDelivery(fixture.schoolA.school.id, expiredCourse, 'Expired'),
    };

    await Promise.all(
      Object.values(deliveries).map((deliveryId) =>
        enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id),
      ),
    );
    await enroll(deliveries.inProgress, fixture.schoolA.school.id, peer.id);
    await prisma.deliveryTeacher.createMany({
      data: [deliveries.inProgress, deliveries.complete].map((deliveryId) => ({
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        teacherId: fixture.schoolA.teacher.id,
      })),
    });

    const moduleOne = await createModule(courseB, 'Module 1', 1);
    const moduleTwo = await createModule(courseB, 'Module 2', 2);
    const lessonOne = await createLesson(courseB, moduleOne, 'Lesson 1', 1);
    const lessonTwo = await createLesson(courseB, moduleOne, 'Lesson 2', 2);
    const lessonThree = await createLesson(courseB, moduleOne, 'Lesson 3', 3);
    const lessonFour = await createLesson(courseB, moduleTwo, 'Lesson 1', 1);
    const teacherOnlyLesson = await createLesson(courseB, moduleOne, 'Teacher-only', 4);
    const draftLesson = await createLesson(courseB, moduleOne, 'Draft', 5, ContentStatus.DRAFT);
    await createLesson(courseB, moduleOne, 'Unreleased', 6);

    for (const lesson of [lessonOne, lessonTwo, lessonThree, lessonFour, teacherOnlyLesson]) {
      await release(deliveries.inProgress, lesson.id, fixture.schoolA.school.id, courseB);
    }
    await prisma.lesson.update({
      where: { id: teacherOnlyLesson.id },
      data: { audience: LessonAudience.TEACHER_ONLY },
    });
    await prisma.lesson.update({
      where: { id: lessonFour.id },
      data: { status: ContentStatus.ARCHIVED },
    });
    // The database trigger forbids creating a release for a DRAFT lesson.
    await expect(
      release(deliveries.inProgress, draftLesson.id, fixture.schoolA.school.id, courseB),
    ).rejects.toThrow();
    await Promise.all(
      [lessonOne, lessonTwo].map((lesson) =>
        complete(
          deliveries.inProgress,
          fixture.schoolA.school.id,
          fixture.schoolA.student.id,
          lesson.id,
          courseB,
        ),
      ),
    );
    await Promise.all(
      [lessonThree, lessonFour].map((lesson) =>
        complete(deliveries.inProgress, fixture.schoolA.school.id, peer.id, lesson.id, courseB),
      ),
    );

    const completeModule = await createModule(courseA, 'Complete module', 1);
    const completeLessonOne = await createLesson(courseA, completeModule, 'Complete lesson 1', 1);
    const completeLessonTwo = await createLesson(courseA, completeModule, 'Complete lesson 2', 2);
    for (const lesson of [completeLessonOne, completeLessonTwo]) {
      await release(deliveries.complete, lesson.id, fixture.schoolA.school.id, courseA);
      await complete(
        deliveries.complete,
        fixture.schoolA.school.id,
        fixture.schoolA.student.id,
        lesson.id,
        courseA,
      );
    }
    const expiredModule = await createModule(expiredCourse, 'Expired module', 1);
    const expiredLesson = await createLesson(expiredCourse, expiredModule, 'Expired lesson', 1);
    await release(deliveries.expired, expiredLesson.id, fixture.schoolA.school.id, expiredCourse);
    await prisma.subscription.updateMany({
      where: { schoolId: fixture.schoolA.school.id, courseId: expiredCourse },
      data: { endDate: dateValue('2000-01-01') },
    });
    await prisma.module.update({
      where: { id: completeModule },
      data: { status: ContentStatus.ARCHIVED },
    });
    await prisma.course.update({
      where: { id: courseA },
      data: { status: ContentStatus.ARCHIVED },
    });

    const url = '/api/v1/dashboard/student/courses';
    const response = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', studentCookie)
      .expect(200);
    const cards = response.body as StudentCourseResponseDto[];
    expect(cards.map(({ courseTitle, deliveryLabel }) => [courseTitle, deliveryLabel])).toEqual([
      ['A Course', 'A Nothing'],
      ['A Course', 'Z Up-to-date'],
      ['B Course', 'B In-progress'],
      ['C Expired Course', 'Expired'],
    ]);
    expect(cards).toEqual([
      expect.objectContaining({
        deliveryId: deliveries.empty,
        state: 'NOTHING_RELEASED',
        completedLessons: 0,
        releasedLessons: 0,
        progressPercent: 0,
        nextLesson: null,
      }),
      expect.objectContaining({
        deliveryId: deliveries.complete,
        state: 'UP_TO_DATE',
        completedLessons: 2,
        releasedLessons: 2,
        progressPercent: 100,
        nextLesson: null,
      }),
      expect.objectContaining({
        deliveryId: deliveries.inProgress,
        state: 'IN_PROGRESS',
        completedLessons: 2,
        releasedLessons: 4,
        progressPercent: 50,
        nextLesson: {
          lessonId: lessonThree.id,
          moduleId: moduleOne,
          title: 'Lesson 3',
          moduleTitle: 'Module 1',
        },
      }),
      expect.objectContaining({
        deliveryId: deliveries.expired,
        state: 'ACCESS_ENDED',
        completedLessons: 0,
        releasedLessons: 0,
        progressPercent: 0,
        nextLesson: null,
      }),
    ]);
    const teacherResponse = await request(app.getHttpServer())
      .get('/api/v1/dashboard/teacher/deliveries')
      .set('Cookie', teacherCookie)
      .expect(200);
    expect(teacherResponse.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          deliveryId: deliveries.complete,
          releasedLessons: 2,
          totalLessons: 2,
        }),
        expect.objectContaining({
          deliveryId: deliveries.inProgress,
          releasedLessons: 4,
          totalLessons: 5,
        }),
      ]),
    );
  });

  it('advances to the next incomplete lesson in module and lesson order', async () => {
    const courseId = await createCourse(fixture.schoolA.school.id, 'Ordered course');
    const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Ordered');
    await enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id);
    const moduleOneId = await createModule(courseId, 'Module 1', 1);
    const moduleTwoId = await createModule(courseId, 'Module 2', 2);
    const first = await createLesson(courseId, moduleOneId, 'Lesson 1', 1);
    const second = await createLesson(courseId, moduleOneId, 'Lesson 2', 2);
    const third = await createLesson(courseId, moduleOneId, 'Lesson 3', 3);
    const nextModuleLesson = await createLesson(courseId, moduleTwoId, 'Lesson 1', 1);
    const lessons = [first, second, third, nextModuleLesson];
    await Promise.all(
      lessons.map((lesson) => release(deliveryId, lesson.id, fixture.schoolA.school.id, courseId)),
    );
    await Promise.all(
      [first, second].map((lesson) =>
        complete(
          deliveryId,
          fixture.schoolA.school.id,
          fixture.schoolA.student.id,
          lesson.id,
          courseId,
        ),
      ),
    );

    const beforeCompletion = await request(app.getHttpServer())
      .get('/api/v1/dashboard/student/courses')
      .set('Cookie', studentCookie)
      .expect(200);
    expect((beforeCompletion.body as StudentCourseResponseDto[])[0]?.nextLesson).toMatchObject({
      lessonId: third.id,
      moduleId: moduleOneId,
    });

    await request(app.getHttpServer())
      .put(`/api/v1/learning/deliveries/${deliveryId}/lessons/${third.id}/completion`)
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .expect(200);
    const afterCompletion = await request(app.getHttpServer())
      .get('/api/v1/dashboard/student/courses')
      .set('Cookie', studentCookie)
      .expect(200);
    expect((afterCompletion.body as StudentCourseResponseDto[])[0]?.nextLesson).toMatchObject({
      lessonId: nextModuleLesson.id,
      moduleId: moduleTwoId,
    });
  });

  it('excludes a completed lesson after its release is removed', async () => {
    const courseId = await createCourse(fixture.schoolA.school.id, 'Release removal');
    const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Release removal');
    await enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id);
    const moduleId = await createModule(courseId, 'Module', 1);
    const first = await createLesson(courseId, moduleId, 'Lesson 1', 1);
    const second = await createLesson(courseId, moduleId, 'Lesson 2', 2);
    const third = await createLesson(courseId, moduleId, 'Lesson 3', 3);
    for (const lesson of [first, second, third]) {
      await release(deliveryId, lesson.id, fixture.schoolA.school.id, courseId);
    }
    for (const lesson of [first, second]) {
      await complete(
        deliveryId,
        fixture.schoolA.school.id,
        fixture.schoolA.student.id,
        lesson.id,
        courseId,
      );
    }
    await prisma.deliveryLessonRelease.delete({
      where: { deliveryId_lessonId: { deliveryId, lessonId: second.id } },
    });

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/student/courses')
      .set('Cookie', studentCookie)
      .expect(200);
    const [card] = response.body as StudentCourseResponseDto[];
    expect(card).toMatchObject({
      completedLessons: 1,
      releasedLessons: 2,
      state: 'IN_PROGRESS',
      nextLesson: { lessonId: third.id },
    });
    expect(card?.completedLessons).toBeLessThanOrEqual(card?.releasedLessons ?? 0);
  });

  it('keeps a completed lesson accessible and counted after it is archived', async () => {
    const courseId = await createCourse(fixture.schoolA.school.id, 'Archive after completion');
    const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Archived lesson');
    await enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id);
    const moduleId = await createModule(courseId, 'Module', 1);
    const kept = await createLesson(courseId, moduleId, 'Kept lesson', 1);
    const archived = await createLesson(courseId, moduleId, 'Archived lesson', 2);
    for (const lesson of [kept, archived]) {
      await release(deliveryId, lesson.id, fixture.schoolA.school.id, courseId);
      await request(app.getHttpServer())
        .put(`/api/v1/learning/deliveries/${deliveryId}/lessons/${lesson.id}/completion`)
        .set('Origin', origin)
        .set('Cookie', studentCookie)
        .expect(200);
    }

    await prisma.lesson.update({
      where: { id: archived.id },
      data: { status: ContentStatus.ARCHIVED },
    });

    await request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/lessons/${archived.id}/content`)
      .set('Cookie', studentCookie)
      .expect(200);
    const progress = await request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/progress`)
      .set('Cookie', studentCookie)
      .expect(200);
    expect(progress.body).toMatchObject({ totalLessons: 2, completedLessons: 2 });
    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/student/courses')
      .set('Cookie', studentCookie)
      .expect(200);
    const [card] = response.body as StudentCourseResponseDto[];
    expect(card).toMatchObject({
      deliveryId,
      state: 'UP_TO_DATE',
      completedLessons: 2,
      releasedLessons: 2,
      progressPercent: 100,
    });
  });

  it('filters ended and inaccessible enrollments, deliveries, schools, and courses', async () => {
    const activeCourse = await createCourse(fixture.schoolA.school.id, 'A Active course');
    const expiredCourse = await createCourse(fixture.schoolA.school.id, 'B Expired course');
    const draftCourse = await prisma.course.create({
      data: { title: 'C Draft course', status: ContentStatus.DRAFT },
      select: { id: true },
    });
    courseIds.push(draftCourse.id);
    const foreignCourse = await createCourse(fixture.schoolB.school.id, 'D Foreign course');
    const deliveries = {
      active: await createDelivery(fixture.schoolA.school.id, activeCourse, 'Active'),
      endedEnrollment: await createDelivery(
        fixture.schoolA.school.id,
        activeCourse,
        'Ended enrollment',
      ),
      inactiveDelivery: await createDelivery(
        fixture.schoolA.school.id,
        activeCourse,
        'Inactive delivery',
      ),
      expired: await createDelivery(fixture.schoolA.school.id, expiredCourse, 'Expired'),
      foreign: await createDelivery(fixture.schoolB.school.id, foreignCourse, 'Foreign'),
    };
    await Promise.all([
      enroll(deliveries.active, fixture.schoolA.school.id, fixture.schoolA.student.id),
      enroll(deliveries.endedEnrollment, fixture.schoolA.school.id, fixture.schoolA.student.id),
      enroll(deliveries.inactiveDelivery, fixture.schoolA.school.id, fixture.schoolA.student.id),
      enroll(deliveries.expired, fixture.schoolA.school.id, fixture.schoolA.student.id),
      enroll(deliveries.foreign, fixture.schoolB.school.id, fixture.schoolB.student.id),
    ]);
    await expect(
      prisma.subscription.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          courseId: draftCourse.id,
          startDate: dateValue('2000-01-01'),
          endDate: dateValue('2099-12-31'),
          maxDeliveries: 10,
        },
      }),
    ).rejects.toThrow();
    await expect(
      createDelivery(fixture.schoolA.school.id, draftCourse.id, 'Draft course'),
    ).rejects.toThrow();
    await prisma.subscription.updateMany({
      where: { schoolId: fixture.schoolA.school.id, courseId: expiredCourse },
      data: { endDate: dateValue('2000-01-01') },
    });
    await prisma.deliveryEnrollment.update({
      where: {
        deliveryId_studentId: {
          deliveryId: deliveries.endedEnrollment,
          studentId: fixture.schoolA.student.id,
        },
      },
      data: {
        status: EnrollmentStatus.REMOVED,
        endedAt: new Date(),
        endedById: fixture.admin.id,
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries.inactiveDelivery },
      data: { status: DeliveryStatus.INACTIVE },
    });

    const url = '/api/v1/dashboard/student/courses';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Cookie', adminCookie).expect(403);
    await request(app.getHttpServer()).get(url).set('Cookie', teacherCookie).expect(403);

    const response = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', studentCookie)
      .expect(200);
    expect(
      (response.body as StudentCourseResponseDto[]).map(({ deliveryId }) => deliveryId),
    ).toEqual([deliveries.active, deliveries.expired]);
    expect(response.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ deliveryId: deliveries.expired, state: 'ACCESS_ENDED' }),
      ]),
    );

    const foreignResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', foreignStudentCookie)
      .expect(200);
    expect(
      (foreignResponse.body as StudentCourseResponseDto[]).map(({ deliveryId }) => deliveryId),
    ).toEqual([deliveries.foreign]);
    const emptyResponse = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', emptyStudentCookie)
      .expect(200);
    expect(emptyResponse.body).toEqual([]);

    const dashboardRepository = app.get(StudentDashboardRepository);
    const activeSchoolRows = await dashboardRepository.findStudentCourses(
      fixture.schoolB.student.id,
      fixture.schoolB.school.id,
    );
    expect(activeSchoolRows.map(({ deliveryId }) => deliveryId)).toEqual([deliveries.foreign]);
    await prisma.school.update({
      where: { id: fixture.schoolB.school.id },
      data: { status: SchoolStatus.INACTIVE },
    });
    // The auth guard rejects inactive-school users, so query the repository to isolate this filter.
    const inactiveSchoolRows = await dashboardRepository.findStudentCourses(
      fixture.schoolB.student.id,
      fixture.schoolB.school.id,
    );
    expect(inactiveSchoolRows).toEqual([]);
  });

  it('does not round an incomplete course to 100 percent', async () => {
    const courseId = await createCourse(fixture.schoolA.school.id, 'Rounding boundary');
    const deliveryId = await createDelivery(fixture.schoolA.school.id, courseId, 'Almost complete');
    await enroll(deliveryId, fixture.schoolA.school.id, fixture.schoolA.student.id);
    const moduleId = await createModule(courseId, 'Boundary module', 1);
    const lessons = await prisma.lesson.createManyAndReturn({
      data: Array.from({ length: 200 }, (_, index) => ({
        courseId,
        moduleId,
        title: `Boundary lesson ${index + 1}`,
        position: index + 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      })),
      select: { id: true, position: true },
    });
    await prisma.deliveryLessonRelease.createMany({
      data: lessons.map(({ id }) => ({
        deliveryId,
        lessonId: id,
        schoolId: fixture.schoolA.school.id,
        courseId,
      })),
    });
    await prisma.lessonCompletion.createMany({
      data: lessons.slice(0, 199).map(({ id }) => ({
        deliveryId,
        lessonId: id,
        schoolId: fixture.schoolA.school.id,
        studentId: fixture.schoolA.student.id,
        courseId,
      })),
    });

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/student/courses')
      .set('Cookie', studentCookie)
      .expect(200);
    const [card] = response.body as StudentCourseResponseDto[];
    expect(card).toMatchObject({
      state: 'IN_PROGRESS',
      completedLessons: 199,
      releasedLessons: 200,
      progressPercent: 99,
    });
    expect(card?.progressPercent).toBeLessThan(100);
    expect(card?.nextLesson?.lessonId).toBe(lessons.find(({ position }) => position === 200)?.id);
  });

  async function createCourse(schoolId: string, title: string): Promise<string> {
    const course = await prisma.course.create({
      data: { title, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(course.id);
    await prisma.subscription.create({
      data: {
        schoolId,
        courseId: course.id,
        startDate: dateValue('2000-01-01'),
        endDate: dateValue('2099-12-31'),
        maxDeliveries: 10,
      },
    });
    return course.id;
  }

  async function createDashboardAssignment(
    deliveryId: string,
    schoolId: string,
    courseId: string,
    title: string,
    dueAt: Date,
    anchor?: { moduleId?: string; lessonId?: string },
    status: AssignmentStatus = AssignmentStatus.PUBLISHED,
  ): Promise<string> {
    const assignment = await prisma.assignment.create({
      data: {
        schoolId,
        deliveryId,
        courseId,
        title,
        status,
        dueAt,
        publishedAt: status === AssignmentStatus.DRAFT ? null : new Date(),
        moduleId: anchor?.moduleId,
        lessonId: anchor?.lessonId,
      },
      select: { id: true },
    });
    assignmentIds.push(assignment.id);
    return assignment.id;
  }

  async function createDelivery(
    schoolId: string,
    courseId: string,
    label: string,
  ): Promise<string> {
    const delivery = await prisma.delivery.create({
      data: { schoolId, courseId, label, academicYear: '2026-27' },
      select: { id: true },
    });
    deliveryIds.push(delivery.id);
    return delivery.id;
  }

  async function createModule(courseId: string, title: string, position: number): Promise<string> {
    const createdModule = await prisma.module.create({
      data: { courseId, title, position, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    return createdModule.id;
  }

  async function createLesson(
    courseId: string,
    moduleId: string,
    title: string,
    position: number,
    status: ContentStatus = ContentStatus.ACTIVE,
    audience: LessonAudience = LessonAudience.STUDENT,
  ): Promise<{ id: string }> {
    return prisma.lesson.create({
      data: {
        courseId,
        moduleId,
        title,
        position,
        status,
        audience,
      },
      select: { id: true },
    });
  }

  async function enroll(deliveryId: string, schoolId: string, studentId: string): Promise<void> {
    await prisma.deliveryEnrollment.create({ data: { deliveryId, schoolId, studentId } });
  }

  async function release(
    deliveryId: string,
    lessonId: string,
    schoolId: string,
    courseId: string,
  ): Promise<void> {
    await prisma.deliveryLessonRelease.create({
      data: { deliveryId, lessonId, schoolId, courseId },
    });
  }

  async function complete(
    deliveryId: string,
    schoolId: string,
    studentId: string,
    lessonId: string,
    courseId: string,
  ): Promise<void> {
    await prisma.lessonCompletion.create({
      data: { deliveryId, schoolId, studentId, lessonId, courseId },
    });
  }
});

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
