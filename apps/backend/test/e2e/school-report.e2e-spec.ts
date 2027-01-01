/** School report: what it counts, which courses and deliveries it shows, and who may read it. */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import {
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
  SchoolStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import type { SchoolReportResponseDto } from '../../src/school-report/dto/school-report-response.dto.js';
import {
  addSubscription,
  assignTeacherRow,
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import {
  createDeliveryRef,
  createLessonRow,
  createModuleRow,
  type DeliveryRef,
  endEnrollment,
  enrollStudent,
} from '../support/factories/learning.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { resetTestDatabase } from '../support/setup/reset-test-database.js';

describe('School report (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let adminCookie: string;
  let schoolId: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetTestDatabase();
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    adminCookie = await loginAsCookie(app, fixture.admin);
  });

  afterAll(async () => {
    await app?.close();
  });

  function requestReport(id: string, period: { from?: string; to?: string } = {}) {
    return request(app.getHttpServer())
      .get(`/api/v1/schools/${id}/report`)
      .query(period)
      .set('Cookie', adminCookie);
  }

  async function getReport(period: { from?: string; to?: string } = {}) {
    const response = await requestReport(schoolId, period).expect(200);
    return response.body as SchoolReportResponseDto;
  }

  async function markTaught(
    { schoolId, courseId, deliveryId }: DeliveryRef,
    lessonId: string,
    taughtAt = new Date().toISOString(),
  ): Promise<void> {
    // Raw SQL keeps the offset. Prisma drops it, which moves the time unless the session uses UTC.
    await prisma.$executeRaw`
      INSERT INTO delivery_lesson_teachings (delivery_id, lesson_id, school_id, course_id, taught_at)
      VALUES (${deliveryId}::uuid, ${lessonId}::uuid, ${schoolId}::uuid, ${courseId}::uuid,
              ${taughtAt}::timestamptz)
    `;
  }

  /** A course with two modules: three lessons (one for teachers only) and one lesson. */
  async function createCourseWithLessons(title?: string) {
    const { courseId } = await createSubscribedCourse(prisma, schoolId, { title });
    const first = await createModuleRow(prisma, courseId, 1, 'Basics');
    const second = await createModuleRow(prisma, courseId, 2, 'Sensors');
    const lessons = [
      await createLessonRow(prisma, { courseId, moduleId: first, position: 1 }),
      await createLessonRow(prisma, { courseId, moduleId: first, position: 2 }),
      await createLessonRow(prisma, {
        courseId,
        moduleId: first,
        position: 3,
        audience: LessonAudience.TEACHER_ONLY,
      }),
      await createLessonRow(prisma, { courseId, moduleId: second, position: 1 }),
    ] as const;
    return { courseId, modules: [first, second] as const, lessons };
  }

  // ─────────────────────────────────────────
  // Access
  // ─────────────────────────────────────────
  it('is for admins only, and refuses a missing school and a reversed period', async () => {
    const url = `/api/v1/schools/${schoolId}/report`;
    await request(app.getHttpServer()).get(url).expect(401);
    for (const user of [fixture.schoolA.teacher, fixture.schoolA.student]) {
      const cookie = await loginAsCookie(app, user);
      await request(app.getHttpServer()).get(url).set('Cookie', cookie).expect(403);
    }
    expectError(await requestReport(randomUUID()), 404, 'NOT_FOUND');
    expectError(
      await requestReport(schoolId, { from: '2026-05-02', to: '2026-05-01' }),
      400,
      'VALIDATION_ERROR',
    );
    expectError(await requestReport(schoolId, { from: '2026-02-30' }), 400, 'VALIDATION_ERROR');
  });

  it('works for an inactive school', async () => {
    await prisma.school.update({
      where: { id: schoolId },
      data: { status: SchoolStatus.INACTIVE },
    });

    expect((await getReport()).school).toMatchObject({ id: schoolId, status: 'INACTIVE' });
  });

  // ─────────────────────────────────────────
  // Lessons taught
  // ─────────────────────────────────────────
  it('counts taught lessons per delivery and module, and keeps those archived later', async () => {
    const { courseId, modules, lessons } = await createCourseWithLessons();
    const groupA = await createDeliveryRef(prisma, schoolId, courseId, 'A');
    const groupB = await createDeliveryRef(prisma, schoolId, courseId, 'B');
    await markTaught(groupA, lessons[0]);
    await markTaught(groupA, lessons[2]);
    await markTaught(groupA, lessons[3]);
    await markTaught(groupB, lessons[0]);
    // A draft can't be taught. Lesson 1 leaves the course, so only the groups that taught it count it.
    await createLessonRow(prisma, {
      courseId,
      moduleId: modules[0],
      position: 4,
      status: ContentStatus.DRAFT,
    });
    await prisma.lesson.update({
      where: { id: lessons[2] },
      data: { status: ContentStatus.ARCHIVED },
    });
    await prisma.module.update({
      where: { id: modules[1] },
      data: { status: ContentStatus.ARCHIVED },
    });

    const { courses, totals } = await getReport();

    expect(courses).toHaveLength(1);
    expect(courses[0]!.modules).toEqual([
      { id: modules[0], title: 'Basics' },
      { id: modules[1], title: 'Sensors' },
    ]);
    expect(courses[0]!.deliveries).toEqual([
      expect.objectContaining({
        label: 'A',
        taught: 3,
        total: 4,
        modules: [
          { moduleId: modules[0], taught: 2, total: 3 },
          { moduleId: modules[1], taught: 1, total: 1 },
        ],
      }),
      expect.objectContaining({
        label: 'B',
        taught: 1,
        total: 2,
        modules: [
          { moduleId: modules[0], taught: 1, total: 2 },
          { moduleId: modules[1], taught: 0, total: 0 },
        ],
      }),
    ]);
    expect(totals).toMatchObject({ taught: 4, total: 6, taughtInPeriod: 4 });
  });

  it('includes both ends of the period, in India time', async () => {
    const { courseId, lessons } = await createCourseWithLessons();
    const delivery = await createDeliveryRef(prisma, schoolId, courseId);
    await markTaught(delivery, lessons[0], '2026-04-30T18:29:59Z'); // 30 April, 23:59 in India
    await markTaught(delivery, lessons[1], '2026-04-30T18:30:00Z'); // 1 May, 00:00
    await markTaught(delivery, lessons[2], '2026-05-31T18:29:59Z'); // 31 May, 23:59
    await markTaught(delivery, lessons[3], '2026-05-31T18:30:00Z'); // 1 June, 00:00

    const taughtInPeriod = async (period: { from?: string; to?: string }) =>
      (await getReport(period)).totals.taughtInPeriod;

    expect(await taughtInPeriod({ from: '2026-05-01', to: '2026-05-31' })).toBe(2);
    expect(await taughtInPeriod({ from: '2026-05-01' })).toBe(3);
    expect(await taughtInPeriod({ to: '2026-05-31' })).toBe(3);
    const { courses, totals } = await getReport({ from: '2026-05-01', to: '2026-05-31' });
    expect(totals.taught).toBe(4);
    expect(courses[0]!.deliveries[0]!.lastTaughtOn).toBe('2026-06-01');
  });

  // ─────────────────────────────────────────
  // What is shown
  // ─────────────────────────────────────────
  it('hides inactive deliveries unless a lesson was taught in the period', async () => {
    const { courseId, lessons } = await createCourseWithLessons();
    await createDeliveryRow(prisma, { schoolId, courseId, label: 'Running' });
    const finished = await createDeliveryRef(prisma, schoolId, courseId, 'Finished');
    await markTaught(finished, lessons[0], '2026-05-10T06:00:00Z');
    await prisma.delivery.update({
      where: { id: finished.deliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });
    const labels = async (period: { from?: string; to?: string }) => {
      const [course] = (await getReport(period)).courses;
      expect(course).toMatchObject({ activeDeliveries: 1, maxDeliveries: 50 });
      return course!.deliveries.map(({ label }) => label);
    };

    expect(await labels({ from: '2026-05-01', to: '2026-05-31' })).toEqual(['Finished', 'Running']);
    expect(await labels({ from: '2026-06-01' })).toEqual(['Running']);
  });

  it('shows courses whose subscription overlaps the period, and counts each course once', async () => {
    const renewed = await createSubscribedCourse(prisma, schoolId, {
      title: 'A renewed',
      from: -400,
      to: -36,
    });
    await addSubscription(prisma, schoolId, renewed.courseId, { from: -35, to: 20 });
    await createSubscribedCourse(prisma, schoolId, { title: 'B expired', from: -400, to: -200 });
    await createSubscribedCourse(prisma, schoolId, { title: 'C upcoming', from: 10, to: 300 });
    const [{ today }] = (await prisma.$queryRaw`SELECT business_today()::text AS today`) as [
      { today: string },
    ];

    const all = await getReport();
    const current = await getReport({ from: today, to: today });

    expect(all.courses.map(({ title }) => title)).toEqual(['A renewed', 'B expired', 'C upcoming']);
    expect(all.courses[0]!.subscriptions.map(({ status }) => status)).toEqual([
      'EXPIRED',
      'ACTIVE',
    ]);
    expect(all.totals.courses).toEqual({ active: 1, endingSoon: 1, upcoming: 1, expired: 1 });
    expect(current.courses.map(({ title }) => title)).toEqual(['A renewed']);
    expect(current.courses[0]!.subscriptions).toHaveLength(1);
    expect(current.totals.courses).toEqual({ active: 1, endingSoon: 1, upcoming: 0, expired: 0 });
  });

  it('counts active people, and current teachers and students of a delivery', async () => {
    const { student, teacher, section } = fixture.schoolA;
    const { courseId } = await createSubscribedCourse(prisma, schoolId);
    const delivery = await createDeliveryRef(prisma, schoolId, courseId);
    const removed = await createStudentIn(prisma, schoolId, section.id);
    await createStudentIn(prisma, schoolId, section.id, UserStatus.INACTIVE);
    const inactiveTeacher = await createTeacherIn(prisma, schoolId, UserStatus.INACTIVE);
    const formerTeacher = await createTeacherIn(prisma, schoolId);
    await enrollStudent(prisma, delivery, student.id);
    await enrollStudent(prisma, delivery, removed.id);
    await endEnrollment(prisma, delivery, removed.id, fixture.admin.id);
    for (const [teacherId, isRemoved] of [
      [teacher.id, false],
      [inactiveTeacher.id, false],
      [formerTeacher.id, true],
    ] as const) {
      await assignTeacherRow(prisma, { ...delivery, teacherId, removed: isRemoved });
    }
    const { name } = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } });

    const { totals, courses } = await getReport();

    expect(totals).toMatchObject({ students: 2, teachers: 2, classSections: 1 });
    expect(courses[0]!.deliveries[0]).toMatchObject({ studentCount: 1, teachers: [name] });
  });

  // ─────────────────────────────────────────
  // Needs attention
  // ─────────────────────────────────────────
  it('lists only real problems, whatever the period', async () => {
    const { student, teacher } = fixture.schoolA;
    await createSubscribedCourse(prisma, schoolId, { title: 'A new', from: -7 });
    await createSubscribedCourse(prisma, schoolId, { title: 'B ending', from: -7, to: 30 });
    const renewed = await createSubscribedCourse(prisma, schoolId, {
      title: 'C renewed',
      from: -7,
      to: 30,
    });
    await addSubscription(prisma, schoolId, renewed.courseId, { from: 31, to: 300 });
    await createSubscribedCourse(prisma, schoolId, { title: 'D expired', from: -90, to: -60 });
    await createSubscribedCourse(prisma, schoolId, { title: 'E long gone', from: -90, to: -61 });
    await createSubscribedCourse(prisma, schoolId, { title: 'F unused', from: -8 });
    const empty = await createSubscribedCourse(prisma, schoolId, { title: 'G empty', from: -8 });
    await createDeliveryRow(prisma, { schoolId, courseId: empty.courseId, label: 'Group 1' });
    const healthy = await createSubscribedCourse(prisma, schoolId, { title: 'H fine', from: -8 });
    const healthyDelivery = await createDeliveryRef(prisma, schoolId, healthy.courseId);
    await assignTeacherRow(prisma, { ...healthyDelivery, teacherId: teacher.id });
    await enrollStudent(prisma, healthyDelivery, student.id);

    const summary = ({ attention }: SchoolReportResponseDto) =>
      attention.map(({ courseTitle, deliveryLabel, reason }) => [
        courseTitle,
        deliveryLabel,
        reason,
      ]);
    const expected = [
      ['B ending', null, 'SUBSCRIPTION_ENDING'],
      ['D expired', null, 'SUBSCRIPTION_EXPIRED'],
      ['F unused', null, 'NO_DELIVERY'],
      ['G empty', 'Group 1', 'NO_TEACHER'],
      ['G empty', 'Group 1', 'NO_STUDENTS'],
    ];

    expect(summary(await getReport())).toEqual(expected);
    expect(summary(await getReport({ to: '2020-01-01' }))).toEqual(expected);
  });

  // ─────────────────────────────────────────
  // Isolation and cost
  // ─────────────────────────────────────────
  it('never mixes in another school that takes the same course', async () => {
    const { courseId, lessons } = await createCourseWithLessons();
    const otherSchoolId = fixture.schoolB.school.id;
    await addSubscription(prisma, otherSchoolId, courseId, { from: -60, to: 5 });
    const own = await createDeliveryRef(prisma, schoolId, courseId, 'Own');
    const foreign = await createDeliveryRef(prisma, otherSchoolId, courseId, 'Foreign');
    await markTaught(own, lessons[0]);
    await markTaught(foreign, lessons[0]);
    await markTaught(foreign, lessons[1]);

    const report = await getReport();

    expect(report.totals).toMatchObject({ students: 1, teachers: 1, taught: 1, total: 4 });
    expect(report.courses[0]!.subscriptions).toHaveLength(1);
    expect(report.courses[0]!.deliveries.map(({ label }) => label)).toEqual(['Own']);
    expect(report.attention.map(({ reason }) => reason)).not.toContain('SUBSCRIPTION_ENDING');
  });

  it('runs the same number of queries however many deliveries there are', async () => {
    const { courseId } = await createCourseWithLessons();
    await createDeliveryRow(prisma, { schoolId, courseId });
    const querySpy = vi.spyOn(prisma, '$queryRaw');
    try {
      await getReport();
      const calls = querySpy.mock.calls.length;
      await createCourseWithLessons();
      await createDeliveryRow(prisma, { schoolId, courseId });
      await createDeliveryRow(prisma, { schoolId, courseId });
      querySpy.mockClear();

      expect((await getReport()).courses).toHaveLength(2);
      expect(querySpy).toHaveBeenCalledTimes(calls);
    } finally {
      querySpy.mockRestore();
    }
  });
});
