/** Student dashboard: own courses, open assignments and recent grades. Each test starts from an empty database. */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import type { StudentAssignmentsResponseDto } from '../../src/dashboard/dto/student-assignments-response.dto.js';
import type { StudentCourseResponseDto } from '../../src/dashboard/dto/student-course-response.dto.js';
import type { StudentRecentGradesResponseDto } from '../../src/dashboard/dto/student-recent-grades-response.dto.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createStudentIn,
  createSubscribedCourse,
  endSubscription,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import {
  completeLesson,
  createAssignmentRow,
  createDeliveryRef,
  createLessonRow,
  createModuleRow,
  createSubmissionRow,
  endEnrollment,
  enrollStudent,
  releaseLesson,
  unreleaseLesson,
  type DeliveryRef,
} from '../support/factories/learning.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { resetTestDatabase } from '../support/setup/reset-test-database.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe('Student dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let studentCookie: string;
  let schoolId: string;
  let studentId: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetTestDatabase();
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    studentId = fixture.schoolA.student.id;
    studentCookie = await loginAsCookie(app, fixture.schoolA.student);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function getDashboard<T>(path: string): Promise<T> {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/dashboard/student/${path}`)
      // The route takes no ids; a spoofed one must change nothing.
      .query({ studentId: fixture.schoolB.student.id })
      .set('Cookie', studentCookie)
      .expect(200);
    return response.body as T;
  }

  /** A fresh subscribed course with one delivery the caller is enrolled in. */
  async function enrolledDelivery(
    options: { title?: string; label?: string } = {},
  ): Promise<DeliveryRef & { subscriptionId: string }> {
    const { courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolId, {
      title: options.title,
    });
    const delivery = await createDeliveryRef(prisma, schoolId, courseId, options.label);
    await enrollStudent(prisma, delivery, studentId);
    return { ...delivery, subscriptionId };
  }

  async function createPeer(delivery: DeliveryRef): Promise<string> {
    const peer = await createStudentIn(prisma, schoolId, fixture.schoolA.section.id);
    await enrollStudent(prisma, delivery, peer.id);
    return peer.id;
  }

  async function deactivateDelivery(delivery: DeliveryRef): Promise<void> {
    await prisma.delivery.update({
      where: { id: delivery.deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
  }

  /** A school-B delivery its own student is enrolled in: must never reach a school-A student. */
  async function foreignDelivery(): Promise<DeliveryRef> {
    const foreignSchoolId = fixture.schoolB.school.id;
    const { courseId } = await createSubscribedCourse(prisma, foreignSchoolId);
    const delivery = await createDeliveryRef(prisma, foreignSchoolId, courseId);
    await enrollStudent(prisma, delivery, fixture.schoolB.student.id);
    return delivery;
  }

  // ─────────────────────────────────────────
  // GET /dashboard/student/courses
  // ─────────────────────────────────────────
  describe('courses', () => {
    it('lists only active enrollments in active deliveries, by course title then label', async () => {
      const { courseId } = await createSubscribedCourse(prisma, schoolId, { title: 'A course' });
      const second = await createDeliveryRef(prisma, schoolId, courseId, 'Two');
      const first = await createDeliveryRef(prisma, schoolId, courseId, 'One');
      await enrollStudent(prisma, second, studentId);
      await enrollStudent(prisma, first, studentId);
      const otherCourse = await enrolledDelivery({ title: 'B course' });
      const ended = await enrolledDelivery();
      await endEnrollment(prisma, ended, studentId, fixture.admin.id);
      await deactivateDelivery(await enrolledDelivery());
      await createDeliveryRef(prisma, schoolId, courseId, 'Not enrolled');
      await foreignDelivery();

      const cards = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(cards.map(({ deliveryId }) => deliveryId)).toEqual([
        first.deliveryId,
        second.deliveryId,
        otherCourse.deliveryId,
      ]);
    });

    it("puts the course with the caller's latest lesson completion first", async () => {
      const notStarted = await enrolledDelivery({ title: 'A course' });
      const older = await enrolledDelivery({ title: 'B course' });
      const latest = await enrolledDelivery({ title: 'C course' });
      const peerId = await createPeer(notStarted);
      const now = Date.now();
      const completeOne = async (delivery: DeliveryRef, byStudentId: string, completedAt: Date) => {
        const { courseId } = delivery;
        const moduleId = await createModuleRow(prisma, courseId, 1);
        const lessonId = await createLessonRow(prisma, { courseId, moduleId, position: 1 });
        await releaseLesson(prisma, delivery, lessonId);
        await completeLesson(prisma, delivery, byStudentId, lessonId, completedAt);
      };
      await completeOne(latest, studentId, new Date(now - HOUR_MS));
      await completeOne(older, studentId, new Date(now - DAY_MS));
      // Newest of all, but another student's.
      await completeOne(notStarted, peerId, new Date(now));

      const cards = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(cards.map(({ deliveryId }) => deliveryId)).toEqual([
        latest.deliveryId,
        older.deliveryId,
        notStarted.deliveryId,
      ]);
    });

    it("counts only released student-visible lessons and the caller's own completions", async () => {
      const delivery = await enrolledDelivery();
      const peerId = await createPeer(delivery);
      const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
      const lesson = (position: number) =>
        createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position });
      const done = await lesson(1);
      const peerDone = await lesson(2);
      const unreleasedLater = await lesson(3);
      const teacherOnly = await lesson(4);
      const archivedLater = await lesson(5);
      await lesson(6); // never released
      for (const lessonId of [done, peerDone, unreleasedLater, teacherOnly, archivedLater]) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      for (const lessonId of [done, unreleasedLater, archivedLater]) {
        await completeLesson(prisma, delivery, studentId, lessonId);
      }
      await completeLesson(prisma, delivery, peerId, peerDone);
      await unreleaseLesson(prisma, delivery, unreleasedLater);
      await prisma.lesson.update({
        where: { id: teacherOnly },
        data: { audience: LessonAudience.TEACHER_ONLY },
      });
      await prisma.lesson.update({
        where: { id: archivedLater },
        data: { status: ContentStatus.ARCHIVED },
      });

      const [card] = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(card).toMatchObject({
        state: 'IN_PROGRESS',
        completedLessons: 2,
        releasedLessons: 3,
        progressPercent: 67,
        nextLesson: { lessonId: peerDone },
      });
    });

    it('picks the next lesson by module position, then lesson position', async () => {
      const delivery = await enrolledDelivery();
      const laterModule = await createModuleRow(prisma, delivery.courseId, 2);
      const firstModule = await createModuleRow(prisma, delivery.courseId, 1);
      const lesson = (moduleId: string, position: number) =>
        createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position });
      // Created out of order so insertion order cannot pass for the rule.
      const laterModuleFirst = await lesson(laterModule, 1);
      const third = await lesson(firstModule, 3);
      const second = await lesson(firstModule, 2);
      const first = await lesson(firstModule, 1);
      for (const lessonId of [laterModuleFirst, third, second, first]) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      await completeLesson(prisma, delivery, studentId, first);

      const [card] = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(card?.nextLesson).toMatchObject({ lessonId: second, moduleId: firstModule });
    });

    it('counts visible work the caller has not submitted, per course, with its earliest due date', async () => {
      const overdue = new Date(Date.now() - DAY_MS);
      const upcoming = new Date(Date.now() + DAY_MS);
      const longOverdue = new Date(Date.now() - 5 * DAY_MS);
      const delivery = await enrolledDelivery({ title: 'A course' });
      const peerId = await createPeer(delivery);
      const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
      const unreleasedLesson = await createLessonRow(prisma, {
        courseId: delivery.courseId,
        moduleId,
        position: 1,
      });
      await createAssignmentRow(prisma, delivery, { dueAt: upcoming });
      const peerSubmitted = await createAssignmentRow(prisma, delivery, { dueAt: overdue });
      await createSubmissionRow(prisma, delivery, peerSubmitted, peerId);
      // None of these count. They are due first, so counting one would also change nextDueAt.
      const submitted = await createAssignmentRow(prisma, delivery, { dueAt: longOverdue });
      await createSubmissionRow(prisma, delivery, submitted, studentId);
      await createAssignmentRow(prisma, delivery, {
        dueAt: longOverdue,
        status: AssignmentStatus.UNPUBLISHED,
      });
      await createAssignmentRow(prisma, delivery, {
        dueAt: longOverdue,
        lessonId: unreleasedLesson,
      });
      const noWork = await enrolledDelivery({ title: 'B course' });

      const cards = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(cards).toMatchObject([
        {
          deliveryId: delivery.deliveryId,
          assignmentsToDo: 2,
          nextDueAt: overdue.toISOString(),
        },
        { deliveryId: noWork.deliveryId, assignmentsToDo: 0, nextDueAt: null },
      ]);
    });

    it('hides progress and open work once the course subscription has ended', async () => {
      const delivery = await enrolledDelivery();
      await createAssignmentRow(prisma, delivery, { dueAt: new Date(Date.now() + DAY_MS) });
      const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
      const lessons = await Promise.all(
        [1, 2].map((position) =>
          createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position }),
        ),
      );
      for (const lessonId of lessons) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      await completeLesson(prisma, delivery, studentId, lessons[0]!);
      await endSubscription(prisma, delivery.subscriptionId);

      const [card] = await getDashboard<StudentCourseResponseDto[]>('courses');

      expect(card).toMatchObject({
        deliveryId: delivery.deliveryId,
        state: 'ACCESS_ENDED',
        completedLessons: 0,
        releasedLessons: 0,
        progressPercent: 0,
        nextLesson: null,
        assignmentsToDo: 0,
        nextDueAt: null,
      });
    });
  });

  // ─────────────────────────────────────────
  // GET /dashboard/student/assignments
  // ─────────────────────────────────────────
  describe('assignments', () => {
    it('orders open work overdue, then due within 7 days, then pending, each by due date', async () => {
      const delivery = await enrolledDelivery();
      const now = Date.now();
      const create = (offsetMs: number) =>
        createAssignmentRow(prisma, delivery, { dueAt: new Date(now + offsetMs) });
      const pendingFar = await create(30 * DAY_MS);
      const dueSoonLast = await create(6 * DAY_MS + 23 * HOUR_MS);
      const overdueRecent = await create(-HOUR_MS);
      const pendingNear = await create(7 * DAY_MS + HOUR_MS);
      const dueSoonFirst = await create(DAY_MS);
      const overdueOld = await create(-10 * DAY_MS);

      const { total, items } = await getDashboard<StudentAssignmentsResponseDto>('assignments');

      expect(total).toBe(6);
      expect(items.map(({ assignmentId, status }) => [assignmentId, status])).toEqual([
        [overdueOld, 'OVERDUE'],
        [overdueRecent, 'OVERDUE'],
        [dueSoonFirst, 'DUE_SOON'],
        [dueSoonLast, 'DUE_SOON'],
        [pendingNear, 'PENDING'],
        [pendingFar, 'PENDING'],
      ]);
    });

    it('returns at most 10 assignments with the full total', async () => {
      const delivery = await enrolledDelivery();
      const dueAt = new Date(Date.now() + DAY_MS);
      for (let index = 0; index < 11; index += 1) {
        await createAssignmentRow(prisma, delivery, { dueAt });
      }

      const { total, items } = await getDashboard<StudentAssignmentsResponseDto>('assignments');

      expect(total).toBe(11);
      expect(items).toHaveLength(10);
    });

    it('lists only published work the caller can open and has not submitted yet', async () => {
      const dueAt = new Date(Date.now() + DAY_MS);
      const delivery = await enrolledDelivery();
      const peerId = await createPeer(delivery);
      const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
      const lesson = (position: number, status?: ContentStatus) =>
        createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position, status });
      const releasedLesson = await lesson(1);
      const unreleasedLesson = await lesson(2);
      const draftLesson = await lesson(3, ContentStatus.DRAFT);
      await releaseLesson(prisma, delivery, releasedLesson);
      const create = (options: { status?: AssignmentStatus; lessonId?: string } = {}) =>
        createAssignmentRow(prisma, delivery, { dueAt, ...options });

      const visible = [
        await create(),
        await create({ lessonId: releasedLesson }),
        await create(), // submitted by a peer only
      ];
      await createSubmissionRow(prisma, delivery, visible[2]!, peerId);
      await create({ status: AssignmentStatus.DRAFT });
      await create({ status: AssignmentStatus.UNPUBLISHED });
      await create({ lessonId: unreleasedLesson });
      await create({ lessonId: draftLesson });
      await createSubmissionRow(prisma, delivery, await create(), studentId);
      const notEnrolled = await createDeliveryRef(prisma, schoolId, delivery.courseId);
      await createAssignmentRow(prisma, notEnrolled, { dueAt });
      await hideBehindEveryOtherScopeRule(async (other) => {
        await createAssignmentRow(prisma, other, { dueAt });
      });

      const { items } = await getDashboard<StudentAssignmentsResponseDto>('assignments');

      expect(items.map(({ assignmentId }) => assignmentId).sort()).toEqual(visible.sort());
    });

    it('lists module-anchored work only while that module has a released lesson', async () => {
      const delivery = await enrolledDelivery();
      const dueAt = new Date(Date.now() + DAY_MS);
      const releasedModule = await createModuleRow(prisma, delivery.courseId, 1);
      const hiddenModule = await createModuleRow(prisma, delivery.courseId, 2);
      const releasedLesson = await createLessonRow(prisma, {
        courseId: delivery.courseId,
        moduleId: releasedModule,
        position: 1,
      });
      await createLessonRow(prisma, {
        courseId: delivery.courseId,
        moduleId: hiddenModule,
        position: 1,
      });
      await releaseLesson(prisma, delivery, releasedLesson);
      const lessonAnchored = await createAssignmentRow(prisma, delivery, {
        dueAt,
        lessonId: releasedLesson,
      });
      const moduleAnchored = await createAssignmentRow(prisma, delivery, {
        dueAt,
        moduleId: releasedModule,
      });
      const hiddenModuleAnchored = await createAssignmentRow(prisma, delivery, {
        dueAt,
        moduleId: hiddenModule,
      });

      const { items } = await getDashboard<StudentAssignmentsResponseDto>('assignments');
      const anchors = new Map(
        items.map(({ assignmentId, moduleId, lessonId }) => [assignmentId, { moduleId, lessonId }]),
      );

      expect(anchors.get(lessonAnchored)).toEqual({
        moduleId: releasedModule,
        lessonId: releasedLesson,
      });
      expect(anchors.get(moduleAnchored)).toEqual({ moduleId: releasedModule, lessonId: null });
      expect(anchors.has(hiddenModuleAnchored)).toBe(false);
    });
  });

  // ─────────────────────────────────────────
  // GET /dashboard/student/recent-grades
  // ─────────────────────────────────────────
  describe('recent grades', () => {
    it("returns the caller's five most recently graded submissions, newest first", async () => {
      const delivery = await enrolledDelivery();
      const peerId = await createPeer(delivery);
      const dueAt = new Date(Date.now() + DAY_MS);
      const teacherId = fixture.schoolA.teacher.id;
      const now = Date.now();
      const graded: string[] = [];
      for (let index = 0; index < 6; index += 1) {
        const assignmentId = await createAssignmentRow(prisma, delivery, {
          // An auto-graded score is listed only after the due date.
          dueAt: index === 1 ? new Date(now - DAY_MS) : dueAt,
        });
        graded.push(
          await createSubmissionRow(prisma, delivery, assignmentId, studentId, {
            percent: 87.5,
            // The second newest is auto-graded (no grader).
            gradedById: index === 1 ? null : teacherId,
            gradedAt: new Date(now - index * HOUR_MS),
          }),
        );
      }
      const peerAssignment = await createAssignmentRow(prisma, delivery, { dueAt });
      await createSubmissionRow(prisma, delivery, peerAssignment, peerId, {
        percent: 100,
        gradedById: teacherId,
        gradedAt: new Date(now + HOUR_MS),
      });
      const ungraded = await createAssignmentRow(prisma, delivery, { dueAt });
      await createSubmissionRow(prisma, delivery, ungraded, studentId);

      const { items } = await getDashboard<StudentRecentGradesResponseDto>('recent-grades');

      expect(items.map(({ submissionId }) => submissionId)).toEqual(graded.slice(0, 5));
      expect(items.map(({ isAutoGraded }) => isAutoGraded)).toEqual([
        false,
        true,
        false,
        false,
        false,
      ]);
      expect(items[0]).toMatchObject({ gradePercent: 87.5, level: '4', letter: 'A' });
      // No rubric levels, answers or answer keys.
      expect(Object.keys(items[0] ?? {}).sort()).toEqual([
        'assignmentId',
        'assignmentTitle',
        'courseTitle',
        'deliveryId',
        'feedbackPreview',
        'gradePercent',
        'gradedAt',
        'isAutoGraded',
        'letter',
        'level',
        'submissionId',
      ]);
    });

    it('hides grades of assignments the caller can no longer open', async () => {
      const dueAt = new Date(Date.now() + DAY_MS);
      const grade = { percent: 75, gradedById: fixture.schoolA.teacher.id };
      const delivery = await enrolledDelivery();
      const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
      const lessonId = await createLessonRow(prisma, {
        courseId: delivery.courseId,
        moduleId,
        position: 1,
      });
      await releaseLesson(prisma, delivery, lessonId);
      const gradedAssignment = async (options: { lessonId?: string } = {}) => {
        const assignmentId = await createAssignmentRow(prisma, delivery, { dueAt, ...options });
        await createSubmissionRow(prisma, delivery, assignmentId, studentId, grade);
        return assignmentId;
      };
      const visible = await gradedAssignment();
      const unpublished = await gradedAssignment();
      await gradedAssignment({ lessonId });
      await prisma.assignment.update({
        where: { id: unpublished },
        data: { status: AssignmentStatus.UNPUBLISHED },
      });
      await unreleaseLesson(prisma, delivery, lessonId);
      await hideBehindEveryOtherScopeRule(async (other) => {
        const assignmentId = await createAssignmentRow(prisma, other, { dueAt });
        const owner = other.schoolId === schoolId ? studentId : fixture.schoolB.student.id;
        await createSubmissionRow(prisma, other, assignmentId, owner, grade);
      });

      const { items } = await getDashboard<StudentRecentGradesResponseDto>('recent-grades');

      expect(items.map(({ assignmentId }) => assignmentId)).toEqual([visible]);
    });
  });

  /**
   * Runs `seed` in deliveries the caller must not see work from (enrollment ended, delivery
   * inactive, subscription ended, another school), then applies each rule after seeding.
   */
  async function hideBehindEveryOtherScopeRule(
    seed: (delivery: DeliveryRef) => Promise<void>,
  ): Promise<void> {
    const endedEnrollment = await enrolledDelivery();
    const inactiveDelivery = await enrolledDelivery();
    const endedAccess = await enrolledDelivery();
    const foreign = await foreignDelivery();
    for (const delivery of [endedEnrollment, inactiveDelivery, endedAccess, foreign]) {
      await seed(delivery);
    }
    await endEnrollment(prisma, endedEnrollment, studentId, fixture.admin.id);
    await deactivateDelivery(inactiveDelivery);
    await endSubscription(prisma, endedAccess.subscriptionId);
  }
});
