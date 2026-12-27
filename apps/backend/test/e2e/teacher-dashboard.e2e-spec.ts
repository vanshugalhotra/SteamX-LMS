/** Teacher dashboard: own deliveries, work to grade, deadlines and students needing attention. Each test starts from an empty database. */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import type { TeacherAssignmentsResponseDto } from '../../src/dashboard/dto/teacher-assignments-response.dto.js';
import type { TeacherDeliveryResponseDto } from '../../src/dashboard/dto/teacher-delivery-response.dto.js';
import type { TeacherStudentsAttentionResponseDto } from '../../src/dashboard/dto/teacher-students-attention-response.dto.js';
import type { TeacherToGradeResponseDto } from '../../src/dashboard/dto/teacher-to-grade-response.dto.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  addSubscription,
  assignTeacherRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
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
  type DeliveryRef,
} from '../support/factories/learning.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { resetTestDatabase } from '../support/setup/reset-test-database.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type CourseDelivery = DeliveryRef & { subscriptionId: string };

describe('Teacher dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let teacherCookie: string;
  let schoolId: string;
  let teacherId: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetTestDatabase();
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    teacherId = fixture.schoolA.teacher.id;
    teacherCookie = await loginAsCookie(app, fixture.schoolA.teacher);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function getDashboard<T>(path: string): Promise<T> {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/dashboard/teacher/${path}`)
      // The routes take no ids; spoofed ones must change nothing.
      .query({ teacherId: fixture.schoolB.teacher.id, schoolId: fixture.schoolB.school.id })
      .set('Cookie', teacherCookie)
      .expect(200);
    return response.body as T;
  }

  /** A delivery on a fresh subscribed course, taught by the caller unless `teacher` says otherwise. */
  async function teachingDelivery(
    options: {
      courseId?: string;
      title?: string;
      label?: string;
      school?: string;
      teacher?: string | null;
      subscription?: { to?: number };
    } = {},
  ): Promise<CourseDelivery> {
    const deliverySchool = options.school ?? schoolId;
    let courseId = options.courseId;
    let subscriptionId = '';
    if (!courseId) {
      const course = await createSubscribedCourse(prisma, deliverySchool, {
        title: options.title,
        ...options.subscription,
      });
      courseId = course.courseId;
      subscriptionId = course.subscriptionId;
    }
    const delivery = await createDeliveryRef(prisma, deliverySchool, courseId, options.label);
    const teacher = options.teacher === undefined ? teacherId : options.teacher;
    if (teacher) {
      await assignTeacherRow(prisma, {
        schoolId: deliverySchool,
        deliveryId: delivery.deliveryId,
        teacherId: teacher,
      });
    }
    return { ...delivery, subscriptionId };
  }

  /** A new active student of the delivery's school, enrolled in it. */
  async function enrolledStudent(delivery: DeliveryRef, enrolledAt?: Date): Promise<string> {
    const section =
      delivery.schoolId === schoolId ? fixture.schoolA.section : fixture.schoolB.section;
    const student = await createStudentIn(prisma, delivery.schoolId, section.id);
    await enrollStudent(prisma, delivery, student.id, enrolledAt);
    return student.id;
  }

  async function deactivateUser(userId: string): Promise<void> {
    await prisma.user.update({ where: { id: userId }, data: { status: UserStatus.INACTIVE } });
  }

  async function lessons(delivery: DeliveryRef, count: number): Promise<string[]> {
    const moduleId = await createModuleRow(prisma, delivery.courseId, 1);
    const ids: string[] = [];
    for (let position = 1; position <= count; position += 1) {
      ids.push(await createLessonRow(prisma, { courseId: delivery.courseId, moduleId, position }));
    }
    return ids;
  }

  async function archiveLesson(lessonId: string): Promise<void> {
    await prisma.lesson.update({
      where: { id: lessonId },
      data: { status: ContentStatus.ARCHIVED },
    });
  }

  async function businessDate(offsetDays: number): Promise<string> {
    const [row] = await prisma.$queryRaw<{ day: string }[]>`
      SELECT (business_today() + ${offsetDays}::int)::text AS day
    `;
    return row!.day;
  }

  // ─────────────────────────────────────────
  // Isolation across every teacher list
  // ─────────────────────────────────────────
  it("never shows another teacher's, a removed stint's, an inactive or another school's delivery", async () => {
    const own = await teachingDelivery();
    const removedStint = await teachingDelivery({ teacher: null });
    await assignTeacherRow(prisma, {
      schoolId,
      deliveryId: removedStint.deliveryId,
      teacherId,
      removed: true,
    });
    const inactive = await teachingDelivery();
    const otherTeacher = await teachingDelivery({
      teacher: (await createTeacherIn(prisma, schoolId)).id,
    });
    const otherSchool = await teachingDelivery({
      school: fixture.schoolB.school.id,
      teacher: fixture.schoolB.teacher.id,
    });
    // The same activity in every delivery, so each list has an item to leak.
    for (const delivery of [own, removedStint, inactive, otherTeacher, otherSchool]) {
      const [lessonId] = await lessons(delivery, 1);
      await releaseLesson(prisma, delivery, lessonId!);
      const submitter = await enrolledStudent(delivery, new Date(Date.now() - 30 * DAY_MS));
      await enrolledStudent(delivery, new Date(Date.now() - 30 * DAY_MS));
      const overdue = await createAssignmentRow(prisma, delivery, {
        dueAt: new Date(Date.now() - DAY_MS),
      });
      await createSubmissionRow(prisma, delivery, overdue, submitter);
      await createAssignmentRow(prisma, delivery, { dueAt: new Date(Date.now() + DAY_MS) });
      await createAssignmentRow(prisma, delivery, {
        dueAt: new Date(Date.now() + DAY_MS),
        status: AssignmentStatus.DRAFT,
      });
    }
    await prisma.delivery.update({
      where: { id: inactive.deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });

    const deliveries = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');
    const toGrade = await getDashboard<TeacherToGradeResponseDto>('to-grade');
    const assignments = await getDashboard<TeacherAssignmentsResponseDto>('assignments');
    const attention = await getDashboard<TeacherStudentsAttentionResponseDto>('students-attention');
    const deliveryIdsPerList = [
      deliveries,
      toGrade.items,
      assignments.dueSoon.items,
      assignments.overdue.items,
      assignments.drafts.items,
      attention.items,
    ].map((items) => [...new Set(items.map(({ deliveryId }) => deliveryId))]);

    expect(deliveryIdsPerList).toEqual(Array(6).fill([own.deliveryId]));
  });

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/deliveries
  // ─────────────────────────────────────────
  describe('deliveries', () => {
    it('sorts deliveries by course title, then label', async () => {
      const { courseId } = await createSubscribedCourse(prisma, schoolId, { title: 'A course' });
      const second = await teachingDelivery({ courseId, label: 'Two' });
      const first = await teachingDelivery({ courseId, label: 'One' });
      const otherCourse = await teachingDelivery({ title: 'B course' });

      const cards = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(cards.map(({ deliveryId }) => deliveryId)).toEqual([
        first.deliveryId,
        second.deliveryId,
        otherCourse.deliveryId,
      ]);
    });

    it('counts enrolled students, also with an inactive account, and averages their progress over released student-visible lessons', async () => {
      const delivery = await teachingDelivery();
      const [first, second, teacherOnly] = await lessons(delivery, 4);
      for (const lessonId of [first!, second!, teacherOnly!]) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      await prisma.lesson.update({
        where: { id: teacherOnly },
        data: { audience: LessonAudience.TEACHER_ONLY },
      });
      const finished = await enrolledStudent(delivery);
      await enrolledStudent(delivery);
      const inactiveAccount = await enrolledStudent(delivery);
      const ended = await enrolledStudent(delivery);
      for (const studentId of [finished, inactiveAccount, ended]) {
        await completeLesson(prisma, delivery, studentId, first!);
        await completeLesson(prisma, delivery, studentId, second!);
      }
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(card).toMatchObject({
        enrolledStudents: 3,
        averageProgressPercent: 67,
        releasedLessons: 2,
        totalLessons: 3,
      });
    });

    it('counts the same lessons as the release outline, leaving out archived ones', async () => {
      const delivery = await teachingDelivery();
      const [released, , archivedReleased, archived] = await lessons(delivery, 4);
      const archivedModule = await createModuleRow(prisma, delivery.courseId, 2);
      const inArchivedModule = await createLessonRow(prisma, {
        courseId: delivery.courseId,
        moduleId: archivedModule,
        position: 1,
      });
      for (const lessonId of [released!, archivedReleased!, inArchivedModule]) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      await archiveLesson(archivedReleased!);
      await archiveLesson(archived!);
      await prisma.module.update({
        where: { id: archivedModule },
        data: { status: ContentStatus.ARCHIVED },
      });

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');
      const outline = await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${delivery.deliveryId}/releases`)
        .set('Cookie', teacherCookie)
        .expect(200);

      expect(card).toMatchObject({ releasedLessons: 1, totalLessons: 2 });
      expect(outline.body.modules).toEqual([
        expect.objectContaining({ releasedCount: 1, releasableLessonCount: 2 }),
      ]);
    });

    it('sends no release nudge when only an archived lesson is unreleased', async () => {
      const delivery = await teachingDelivery();
      const [released, archived] = await lessons(delivery, 2);
      await releaseLesson(prisma, delivery, released!);
      await archiveLesson(archived!);
      await completeLesson(prisma, delivery, await enrolledStudent(delivery), released!);

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(card?.releaseNudge).toBeNull();
    });

    it('does not report NOTHING_RELEASED while students can open an archived lesson', async () => {
      const delivery = await teachingDelivery();
      const [archivedReleased] = await lessons(delivery, 2);
      await releaseLesson(prisma, delivery, archivedReleased!);
      await archiveLesson(archivedReleased!);
      await enrolledStudent(delivery);

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(card).toMatchObject({ releasedLessons: 0, totalLessons: 1, releaseNudge: null });
    });

    it('counts submitted, ungraded work from enrolled students, also with an inactive account', async () => {
      const delivery = await teachingDelivery();
      const dueAt = new Date(Date.now() + DAY_MS);
      const [assignment, gradedAssignment] = [
        await createAssignmentRow(prisma, delivery, { dueAt }),
        await createAssignmentRow(prisma, delivery, { dueAt }),
      ];
      const active = await enrolledStudent(delivery);
      const inactiveAccount = await enrolledStudent(delivery);
      const ended = await enrolledStudent(delivery);
      for (const studentId of [active, inactiveAccount, ended]) {
        await createSubmissionRow(prisma, delivery, assignment, studentId);
      }
      await createSubmissionRow(prisma, delivery, gradedAssignment, active, {
        percent: 90,
        gradedById: teacherId,
      });
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(card?.ungradedSubmissions).toBe(2);
    });

    it.each([
      {
        case: 'students but nothing released',
        students: 1,
        released: 0,
        completed: 0,
        nudge: 'NOTHING_RELEASED',
      },
      {
        case: '80% of released work done with lessons left',
        students: 1,
        released: 5,
        completed: 4,
        nudge: 'RUNNING_OUT',
      },
      {
        case: 'under 80% of released work done',
        students: 1,
        released: 5,
        completed: 3,
        nudge: null,
      },
      { case: 'every lesson released', students: 1, released: 6, completed: 6, nudge: null },
      { case: 'no students', students: 0, released: 0, completed: 0, nudge: null },
    ])('sets the release nudge for $case', async ({ students, released, completed, nudge }) => {
      const delivery = await teachingDelivery();
      const lessonIds = await lessons(delivery, 6);
      for (const lessonId of lessonIds.slice(0, released)) {
        await releaseLesson(prisma, delivery, lessonId);
      }
      for (let index = 0; index < students; index += 1) {
        const studentId = await enrolledStudent(delivery);
        for (const lessonId of lessonIds.slice(0, completed)) {
          await completeLesson(prisma, delivery, studentId, lessonId);
        }
      }

      const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(card?.releaseNudge).toBe(nudge);
    });

    it.each([
      { case: 'ends in 30 days', ends: 30, nextTermStarts: null, notice: 30 },
      { case: 'ends in 31 days', ends: 31, nextTermStarts: null, notice: null },
      { case: 'is renewed the day after it ends', ends: 10, nextTermStarts: 11, notice: null },
      { case: 'is renewed after a gap', ends: 10, nextTermStarts: 20, notice: 10 },
    ])(
      'shows the subscription end date when the term $case',
      async ({ ends, nextTermStarts, notice }) => {
        const delivery = await teachingDelivery({ subscription: { to: ends } });
        if (nextTermStarts !== null) {
          await addSubscription(prisma, schoolId, delivery.courseId, {
            from: nextTermStarts,
            to: 200,
          });
        }

        const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

        expect(card?.subscriptionEndsOn).toBe(notice === null ? null : await businessDate(notice));
      },
    );

    it('keeps a delivery listed, marked without access, after its subscription ended', async () => {
      const current = await teachingDelivery({ title: 'A course' });
      const delivery = await teachingDelivery({ title: 'B course', subscription: { to: 10 } });
      await endSubscription(prisma, delivery.subscriptionId);

      const cards = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');

      expect(cards).toEqual([
        expect.objectContaining({ deliveryId: current.deliveryId, subscriptionActive: true }),
        expect.objectContaining({
          deliveryId: delivery.deliveryId,
          subscriptionActive: false,
          subscriptionEndsOn: null,
        }),
      ]);
    });
  });

  // ─────────────────────────────────────────
  // Course access across the work lists
  // ─────────────────────────────────────────
  it('hides work in a delivery without a subscription until it is renewed', async () => {
    const delivery = await teachingDelivery();
    const [lessonId] = await lessons(delivery, 1);
    await releaseLesson(prisma, delivery, lessonId!);
    const longAgo = new Date(Date.now() - 30 * DAY_MS);
    const student = await enrolledStudent(delivery, longAgo);
    await enrolledStudent(delivery, longAgo);
    const past = await createAssignmentRow(prisma, delivery, {
      dueAt: new Date(Date.now() - DAY_MS),
    });
    const dueAt = new Date(Date.now() + DAY_MS);
    await createAssignmentRow(prisma, delivery, { dueAt });
    await createAssignmentRow(prisma, delivery, { dueAt, status: AssignmentStatus.DRAFT });
    await createSubmissionRow(prisma, delivery, past, student);

    const totals = async () => {
      const toGrade = await getDashboard<TeacherToGradeResponseDto>('to-grade');
      const work = await getDashboard<TeacherAssignmentsResponseDto>('assignments');
      const attention =
        await getDashboard<TeacherStudentsAttentionResponseDto>('students-attention');
      return {
        toGrade: toGrade.total,
        toGradeAssignments: toGrade.assignments.length,
        dueSoon: work.dueSoon.total,
        overdue: work.overdue.total,
        drafts: work.drafts.total,
        attention: attention.total,
      };
    };
    const allWork = {
      toGrade: 1,
      toGradeAssignments: 1,
      dueSoon: 1,
      overdue: 1,
      drafts: 1,
      attention: 2,
    };
    expect(await totals()).toEqual(allWork);

    await endSubscription(prisma, delivery.subscriptionId);

    expect(await totals()).toEqual({
      toGrade: 0,
      toGradeAssignments: 0,
      dueSoon: 0,
      overdue: 0,
      drafts: 0,
      attention: 0,
    });
    // The delivery card still says how much work waits.
    const [card] = await getDashboard<TeacherDeliveryResponseDto[]>('deliveries');
    expect(card).toMatchObject({ subscriptionActive: false, ungradedSubmissions: 1 });

    await addSubscription(prisma, delivery.schoolId, delivery.courseId, { from: 0 });

    expect(await totals()).toEqual(allWork);
  });

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/to-grade
  // ─────────────────────────────────────────
  describe('to-grade', () => {
    it('lists submitted work from enrolled students oldest first, at most 10 with the full total', async () => {
      const delivery = await teachingDelivery();
      const dueAt = new Date(Date.now() + DAY_MS);
      const student = await enrolledStudent(delivery);
      const submitted: string[] = [];
      for (let index = 0; index < 11; index += 1) {
        const assignmentId = await createAssignmentRow(prisma, delivery, { dueAt });
        submitted.push(await createSubmissionRow(prisma, delivery, assignmentId, student));
      }
      const other = await createAssignmentRow(prisma, delivery, { dueAt });
      await createSubmissionRow(prisma, delivery, other, await enrolledStudent(delivery), {
        percent: 80,
        gradedById: teacherId,
      });
      // Auto-graded multiple-choice work never waits for a teacher.
      await createSubmissionRow(prisma, delivery, other, await enrolledStudent(delivery), {
        percent: 100,
        gradedById: null,
      });
      const inactiveAccount = await enrolledStudent(delivery);
      const ended = await enrolledStudent(delivery);
      await createSubmissionRow(prisma, delivery, other, inactiveAccount);
      await createSubmissionRow(prisma, delivery, other, ended);
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);

      const { total, items } = await getDashboard<TeacherToGradeResponseDto>('to-grade');

      expect(total).toBe(12);
      expect(items.map(({ submissionId }) => submissionId)).toEqual(submitted.slice(0, 10));
    });

    it('groups waiting work by assignment, longest waiting first', async () => {
      const delivery = await teachingDelivery({ title: 'A course', label: 'Blue' });
      const dueAt = new Date(Date.now() + DAY_MS);
      const students = [await enrolledStudent(delivery), await enrolledStudent(delivery)];
      const older = await createAssignmentRow(prisma, delivery, { dueAt });
      const newer = await createAssignmentRow(prisma, delivery, { dueAt });
      const oldest = await createSubmissionRow(prisma, delivery, older, students[0]!);
      await createSubmissionRow(prisma, delivery, newer, students[0]!);
      await createSubmissionRow(prisma, delivery, older, students[1]!);
      await createSubmissionRow(prisma, delivery, newer, students[1]!, {
        percent: 80,
        gradedById: teacherId,
      });

      const { total, assignments } = await getDashboard<TeacherToGradeResponseDto>('to-grade');
      const { submittedAt } = await prisma.submission.findUniqueOrThrow({ where: { id: oldest } });

      expect(total).toBe(3);
      expect(assignments).toEqual([
        {
          assignmentId: older,
          assignmentTitle: expect.any(String) as string,
          deliveryId: delivery.deliveryId,
          deliveryLabel: 'Blue',
          courseTitle: 'A course',
          waitingCount: 2,
          oldestSubmittedAt: submittedAt.toISOString(),
        },
        expect.objectContaining({ assignmentId: newer, waitingCount: 1 }),
      ]);
    });

    it('agrees with the assignment list on how much work waits', async () => {
      const delivery = await teachingDelivery();
      const assignmentId = await createAssignmentRow(prisma, delivery, {
        dueAt: new Date(Date.now() + DAY_MS),
      });
      const inactiveAccount = await enrolledStudent(delivery);
      const ended = await enrolledStudent(delivery);
      for (const studentId of [await enrolledStudent(delivery), inactiveAccount, ended]) {
        await createSubmissionRow(prisma, delivery, assignmentId, studentId);
      }
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);

      const { total } = await getDashboard<TeacherToGradeResponseDto>('to-grade');
      const response = await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${delivery.deliveryId}/assignments`)
        .set('Cookie', teacherCookie)
        .expect(200);
      const [listed] = (
        response.body as { items: { submittedCount: number; gradedCount: number }[] }
      ).items;

      expect(total).toBe(2);
      expect(listed!.submittedCount - listed!.gradedCount).toBe(total);
    });

    it('keeps work listed after the assignment is unpublished or its lesson unreleased', async () => {
      const delivery = await teachingDelivery();
      const [lessonId] = await lessons(delivery, 1);
      await releaseLesson(prisma, delivery, lessonId!);
      const student = await enrolledStudent(delivery);
      const dueAt = new Date(Date.now() + DAY_MS);
      const unpublished = await createAssignmentRow(prisma, delivery, { dueAt });
      const anchored = await createAssignmentRow(prisma, delivery, { dueAt, lessonId });
      await createSubmissionRow(prisma, delivery, unpublished, student);
      await createSubmissionRow(prisma, delivery, anchored, student);
      await prisma.assignment.update({
        where: { id: unpublished },
        data: { status: AssignmentStatus.UNPUBLISHED },
      });
      await prisma.deliveryLessonRelease.delete({
        where: { deliveryId_lessonId: { deliveryId: delivery.deliveryId, lessonId: lessonId! } },
      });

      const { items } = await getDashboard<TeacherToGradeResponseDto>('to-grade');

      expect(items.map(({ assignmentId }) => assignmentId).sort()).toEqual(
        [unpublished, anchored].sort(),
      );
    });

    it('marks lateness from the due date saved at submission', async () => {
      const delivery = await teachingDelivery();
      const student = await enrolledStudent(delivery);
      const late = await createAssignmentRow(prisma, delivery, {
        dueAt: new Date(Date.now() - DAY_MS),
      });
      const onTime = await createAssignmentRow(prisma, delivery, {
        dueAt: new Date(Date.now() + DAY_MS),
      });
      await createSubmissionRow(prisma, delivery, late, student);
      await createSubmissionRow(prisma, delivery, onTime, student);
      // Moving the deadline later must not clear lateness already recorded.
      await prisma.assignment.update({
        where: { id: late },
        data: { dueAt: new Date(Date.now() + 7 * DAY_MS) },
      });

      const { items } = await getDashboard<TeacherToGradeResponseDto>('to-grade');
      const lateness = new Map(items.map(({ assignmentId, isLate }) => [assignmentId, isLate]));

      expect(lateness).toEqual(
        new Map([
          [late, true],
          [onTime, false],
        ]),
      );
    });
  });

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/assignments
  // ─────────────────────────────────────────
  describe('assignments', () => {
    it('lists work due within the next 7 days with enrolled-student submission counts', async () => {
      const delivery = await teachingDelivery();
      const now = Date.now();
      const create = (offsetMs: number) =>
        createAssignmentRow(prisma, delivery, { dueAt: new Date(now + offsetMs) });
      const lastIncluded = await create(6 * DAY_MS + 23 * HOUR_MS);
      await create(7 * DAY_MS + HOUR_MS);
      await create(-HOUR_MS);
      const soon = await create(DAY_MS);
      const submitter = await enrolledStudent(delivery);
      await enrolledStudent(delivery);
      const inactiveAccount = await enrolledStudent(delivery);
      const ended = await enrolledStudent(delivery);
      for (const studentId of [submitter, inactiveAccount, ended]) {
        await createSubmissionRow(prisma, delivery, soon, studentId);
      }
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);

      const { dueSoon } = await getDashboard<TeacherAssignmentsResponseDto>('assignments');

      expect(dueSoon.total).toBe(2);
      expect(dueSoon.items).toEqual([
        expect.objectContaining({ assignmentId: soon, submittedCount: 2, enrolledCount: 3 }),
        expect.objectContaining({ assignmentId: lastIncluded, submittedCount: 0 }),
      ]);
    });

    it('lists work due in the last 14 days that still misses submissions, newest due first', async () => {
      const delivery = await teachingDelivery();
      const now = Date.now();
      const create = (offsetMs: number, target: DeliveryRef = delivery) =>
        createAssignmentRow(prisma, target, { dueAt: new Date(now + offsetMs) });
      const oldestIncluded = await create(-(13 * DAY_MS + 23 * HOUR_MS));
      await create(-(14 * DAY_MS + HOUR_MS));
      const missingOne = await create(-2 * DAY_MS);
      const allSubmitted = await create(-DAY_MS);
      const students = [await enrolledStudent(delivery), await enrolledStudent(delivery)];
      await createSubmissionRow(prisma, delivery, missingOne, students[0]!);
      for (const studentId of students) {
        await createSubmissionRow(prisma, delivery, allSubmitted, studentId);
      }
      await create(-DAY_MS, await teachingDelivery()); // nobody enrolled, so nothing is missing

      const { overdue } = await getDashboard<TeacherAssignmentsResponseDto>('assignments');

      expect(overdue.items.map(({ assignmentId }) => assignmentId)).toEqual([
        missingOne,
        oldestIncluded,
      ]);
    });

    it('leaves out deadlines on lessons students cannot open yet, everywhere', async () => {
      const delivery = await teachingDelivery();
      const [released, unreleased] = await lessons(delivery, 2);
      await releaseLesson(prisma, delivery, released!);
      const student = await enrolledStudent(delivery, new Date(Date.now() - 30 * DAY_MS));
      await enrolledStudent(delivery, new Date(Date.now() - 30 * DAY_MS));
      await completeLesson(prisma, delivery, student, released!);
      const create = (offsetMs: number, lessonId: string) =>
        createAssignmentRow(prisma, delivery, { dueAt: new Date(Date.now() + offsetMs), lessonId });
      const visibleSoon = await create(DAY_MS, released!);
      const visiblePast = await create(-DAY_MS, released!);
      await create(DAY_MS, unreleased!);
      await create(-DAY_MS, unreleased!);
      await createSubmissionRow(prisma, delivery, visiblePast, student);

      const { dueSoon, overdue } = await getDashboard<TeacherAssignmentsResponseDto>('assignments');
      const attention =
        await getDashboard<TeacherStudentsAttentionResponseDto>('students-attention');

      expect(dueSoon.items.map(({ assignmentId }) => assignmentId)).toEqual([visibleSoon]);
      expect(overdue.items.map(({ assignmentId }) => assignmentId)).toEqual([visiblePast]);
      // The student submitted all visible work, so the hidden one must not flag them.
      expect(attention.items.filter((item) => item.studentId === student)).toEqual([]);
    });

    it('lists the five newest drafts with the full total, without unpublished work', async () => {
      const delivery = await teachingDelivery();
      const dueAt = new Date(Date.now() + DAY_MS);
      const now = Date.now();
      // Newest first in creation order; explicit times avoid same-millisecond ties.
      const newestFirst: string[] = [];
      for (let index = 5; index >= 0; index -= 1) {
        newestFirst.unshift(
          await createAssignmentRow(prisma, delivery, {
            dueAt,
            status: AssignmentStatus.DRAFT,
            createdAt: new Date(now - index * HOUR_MS),
          }),
        );
      }
      await createAssignmentRow(prisma, delivery, { dueAt, status: AssignmentStatus.UNPUBLISHED });

      const { drafts: list } = await getDashboard<TeacherAssignmentsResponseDto>('assignments');

      expect(list.total).toBe(6);
      expect(list.items.map(({ assignmentId }) => assignmentId)).toEqual(newestFirst.slice(0, 5));
    });
  });

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/students-attention
  // ─────────────────────────────────────────
  describe('students attention', () => {
    it('flags visible work due after enrollment that has no submission', async () => {
      const now = new Date();
      const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
      const delivery = await teachingDelivery();
      const [lessonId] = await lessons(delivery, 1);
      await releaseLesson(prisma, delivery, lessonId!);
      const create = (offsetMs: number, status?: AssignmentStatus) =>
        createAssignmentRow(prisma, delivery, { dueAt: at(offsetMs), status });
      const dueYesterday = await create(-DAY_MS);
      const dueTwoDaysAgo = await create(-2 * DAY_MS);
      await create(-31 * DAY_MS); // due before anyone enrolled
      await create(DAY_MS);
      await create(-DAY_MS, AssignmentStatus.DRAFT);
      await create(-DAY_MS, AssignmentStatus.UNPUBLISHED);
      const student = async (enrolledAt: Date) => {
        const id = await enrolledStudent(delivery, enrolledAt);
        // Recent activity, so only the overdue rule can flag them.
        await completeLesson(prisma, delivery, id, lessonId!, at(-HOUR_MS));
        return id;
      };
      const missingTwo = await student(at(-30 * DAY_MS));
      const missingOne = await student(at(-30 * DAY_MS));
      const submittedAll = await student(at(-30 * DAY_MS));
      await student(at(-DAY_MS)); // enrolled exactly when the newer one was due
      await createSubmissionRow(prisma, delivery, dueTwoDaysAgo, missingOne);
      await createSubmissionRow(prisma, delivery, dueYesterday, submittedAll);
      await createSubmissionRow(prisma, delivery, dueTwoDaysAgo, submittedAll, {
        percent: 70,
        gradedById: teacherId,
      });

      const { items } = await withFrozenClock(now, () =>
        getDashboard<TeacherStudentsAttentionResponseDto>('students-attention'),
      );

      expect(
        items.map(({ studentId, reason, overdueCount, lastActivityAt }) => ({
          studentId,
          reason,
          overdueCount,
          lastActivityAt,
        })),
      ).toEqual([
        {
          studentId: missingTwo,
          reason: 'OVERDUE_NOT_SUBMITTED',
          overdueCount: 2,
          lastActivityAt: null,
        },
        {
          studentId: missingOne,
          reason: 'OVERDUE_NOT_SUBMITTED',
          overdueCount: 1,
          lastActivityAt: null,
        },
      ]);
    });

    it('flags active students idle for more than 14 days with released lessons left', async () => {
      const now = new Date();
      const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
      const delivery = await teachingDelivery();
      const [first, second] = await lessons(delivery, 2);
      await releaseLesson(prisma, delivery, first!);
      await releaseLesson(prisma, delivery, second!);
      const student = async (enrolledAt: Date, completions: string[] = [], completedAt?: Date) => {
        const id = await enrolledStudent(delivery, enrolledAt);
        for (const lessonId of completions) {
          await completeLesson(prisma, delivery, id, lessonId, completedAt);
        }
        return id;
      };
      const idleSinceEnrollment = await student(at(-15 * DAY_MS));
      const idleSinceCompletion = await student(
        at(-30 * DAY_MS),
        [first!],
        at(-14 * DAY_MS - HOUR_MS),
      );
      await student(at(-30 * DAY_MS), [first!], at(-14 * DAY_MS + HOUR_MS));
      await student(at(-14 * DAY_MS)); // exactly 14 days is not yet idle
      await student(at(-30 * DAY_MS), [first!, second!], at(-20 * DAY_MS)); // nothing left
      const inactiveAccount = await student(at(-30 * DAY_MS));
      const ended = await student(at(-30 * DAY_MS));
      await deactivateUser(inactiveAccount);
      await endEnrollment(prisma, delivery, ended, teacherId);
      const nothingReleased = await teachingDelivery();
      await enrolledStudent(nothingReleased, at(-30 * DAY_MS));

      const { items } = await withFrozenClock(now, () =>
        getDashboard<TeacherStudentsAttentionResponseDto>('students-attention'),
      );

      expect(
        items.map(({ studentId, reason, lastActivityAt }) => ({
          studentId,
          reason,
          lastActivityAt,
        })),
      ).toEqual([
        {
          studentId: idleSinceEnrollment,
          reason: 'INACTIVE',
          lastActivityAt: at(-15 * DAY_MS).toISOString(),
        },
        {
          studentId: idleSinceCompletion,
          reason: 'INACTIVE',
          lastActivityAt: at(-14 * DAY_MS - HOUR_MS).toISOString(),
        },
      ]);
    });

    it('returns the last activity next to overdue work when the student is idle too', async () => {
      const now = new Date();
      const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
      const delivery = await teachingDelivery();
      const [lessonId] = await lessons(delivery, 1);
      await releaseLesson(prisma, delivery, lessonId!);
      await createAssignmentRow(prisma, delivery, { dueAt: at(-DAY_MS) });
      const student = await enrolledStudent(delivery, at(-30 * DAY_MS));
      const inactiveAccount = await enrolledStudent(delivery, at(-30 * DAY_MS));
      await deactivateUser(inactiveAccount);

      const { items } = await withFrozenClock(now, () =>
        getDashboard<TeacherStudentsAttentionResponseDto>('students-attention'),
      );

      expect(items).toEqual([
        expect.objectContaining({
          studentId: student,
          reason: 'OVERDUE_NOT_SUBMITTED',
          overdueCount: 1,
          lastActivityAt: at(-30 * DAY_MS).toISOString(),
        }),
      ]);
    });

    it('puts overdue rows first by count, then idle rows oldest first, at most 50 with the full total', async () => {
      const now = new Date();
      const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
      const idleDelivery = await teachingDelivery();
      const [lessonId] = await lessons(idleDelivery, 1);
      await releaseLesson(prisma, idleDelivery, lessonId!);
      const idle: string[] = [];
      for (let index = 0; index < 49; index += 1) {
        idle.push(await enrolledStudent(idleDelivery, at(-(20 + index) * DAY_MS)));
      }
      const overdueDelivery = await teachingDelivery();
      const overdueOne = await enrolledStudent(overdueDelivery, at(-30 * DAY_MS));
      const overdueTwo = await enrolledStudent(overdueDelivery, at(-30 * DAY_MS));
      const older = await createAssignmentRow(prisma, overdueDelivery, { dueAt: at(-2 * DAY_MS) });
      await createAssignmentRow(prisma, overdueDelivery, { dueAt: at(-DAY_MS) });
      await createSubmissionRow(prisma, overdueDelivery, older, overdueOne);

      const { total, items } = await withFrozenClock(now, () =>
        getDashboard<TeacherStudentsAttentionResponseDto>('students-attention'),
      );

      expect(total).toBe(51);
      expect(items.map(({ studentId }) => studentId)).toEqual([
        overdueTwo,
        overdueOne,
        ...idle.reverse().slice(0, 48),
      ]);
    });
  });
});

/** Freezes `Date` for the request so day-boundary cutoffs computed by the service are exact. */
async function withFrozenClock<T>(now: Date, action: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  try {
    return await action();
  } finally {
    vi.useRealTimers();
  }
}
