/**
 * List search, filters and sort over HTTP: the shared `q` / `sort` / `order` contract, each
 * endpoint's new filters and sort keys, and filters that must never widen a teacher's scope.
 */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import {
  AssignmentStatus,
  ContentStatus,
  EnrollmentStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { createTestAsset } from '../support/factories/assets.js';
import {
  assignTeacherRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
} from '../support/factories/deliveries.js';
import {
  createTestSchool,
  createTwoSchoolFixture,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import {
  completeLesson,
  createAssignmentRow,
  createDeliveryRef,
  createLessonRow,
  createModuleRow,
  createSubmissionRow,
  enrollStudent,
  releaseLesson,
  type DeliveryRef,
} from '../support/factories/learning.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('List queries (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  const tag = `LQ${randomUUID().slice(0, 6)}`;

  // School A data: one course with two deliveries; the fixture teacher teaches only `alpha`.
  let courseId: string;
  let alpha: DeliveryRef;
  let beta: DeliveryRef;
  let otherTeacher: TestUserFixture;
  let otherSectionId: string;
  let ann: TestUserFixture;
  let bob: TestUserFixture;
  let cara: TestUserFixture;
  let dan: TestUserFixture;
  let essayId: string;
  let quizId: string;
  let draftId: string;

  function get(path: string, cookie: string, query: Record<string, unknown> = {}) {
    return request(app.getHttpServer()).get(`/api/v1${path}`).set('Cookie', cookie).query(query);
  }

  async function listIds(
    path: string,
    cookie: string,
    query: Record<string, unknown> = {},
    key: 'id' | 'studentId' = 'id',
  ): Promise<string[]> {
    const response = await get(path, cookie, query).expect(200);
    return (response.body.items as Record<string, string>[]).map((item) => item[key]!);
  }

  async function namedStudent(name: string, classSectionId: string): Promise<TestUserFixture> {
    const student = await createStudentIn(prisma, fixture.schoolA.school.id, classSectionId);
    await prisma.user.update({ where: { id: student.id }, data: { name: `${tag} ${name}` } });
    return student;
  }

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    fixture = await createTwoSchoolFixture(prisma);
    const schoolId = fixture.schoolA.school.id;

    ({ courseId } = await createSubscribedCourse(prisma, schoolId, { title: `${tag} Robotics` }));
    alpha = await createDeliveryRef(prisma, schoolId, courseId, `${tag} Alpha`);
    beta = await createDeliveryRef(prisma, schoolId, courseId, `${tag} Beta`);
    otherTeacher = await createTeacherIn(prisma, schoolId);
    await assignTeacherRow(prisma, { ...alpha, teacherId: fixture.schoolA.teacher.id });
    await assignTeacherRow(prisma, { ...beta, teacherId: otherTeacher.id });

    otherSectionId = (
      await prisma.classSection.create({ data: { schoolId, className: `${tag} Other` } })
    ).id;
    ann = await namedStudent('Ann', fixture.schoolA.section.id);
    bob = await namedStudent('Bob', otherSectionId);
    cara = await namedStudent('Cara', fixture.schoolA.section.id);
    dan = await namedStudent('Dan', otherSectionId);
    for (const student of [ann, bob, cara, fixture.schoolA.student]) {
      await enrollStudent(prisma, alpha, student.id);
    }

    const moduleId = await createModuleRow(prisma, courseId, 1);
    const firstLesson = await createLessonRow(prisma, { courseId, moduleId, position: 1 });
    const secondLesson = await createLessonRow(prisma, { courseId, moduleId, position: 2 });
    await releaseLesson(prisma, alpha, firstLesson);
    await releaseLesson(prisma, alpha, secondLesson);
    // Completion order: Ann 0, Cara 1, Bob 2.
    await completeLesson(prisma, alpha, bob.id, firstLesson);
    await completeLesson(prisma, alpha, bob.id, secondLesson);
    await completeLesson(prisma, alpha, cara.id, firstLesson);

    const now = Date.now();
    essayId = await createAssignmentRow(prisma, alpha, {
      title: `${tag} Essay`,
      dueAt: new Date(now + 2 * DAY_MS),
      lessonId: firstLesson,
    });
    quizId = await createAssignmentRow(prisma, alpha, {
      title: `${tag} Quiz`,
      dueAt: new Date(now + DAY_MS),
      lessonId: firstLesson,
    });
    draftId = await createAssignmentRow(prisma, alpha, {
      title: `${tag} Draft`,
      dueAt: new Date(now),
      status: AssignmentStatus.DRAFT,
    });
    await prisma.assignment.update({ where: { id: draftId }, data: { dueAt: null } });
    await createSubmissionRow(prisma, alpha, essayId, bob.id);
    await createSubmissionRow(prisma, alpha, essayId, cara.id, { percent: 90, gradedById: null });

    adminCookie = await loginAsCookie(app, fixture.admin);
    teacherCookie = await loginAsCookie(app, fixture.schoolA.teacher);
    studentCookie = await loginAsCookie(app, fixture.schoolA.student);
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------- Shared contract --------------------

  it('rejects an unknown sort key or order with VALIDATION_ERROR', async () => {
    expectError(await get('/schools', adminCookie, { sort: 'createdAt' }), 400, 'VALIDATION_ERROR');
    expectError(await get('/schools', adminCookie, { order: 'up' }), 400, 'VALIDATION_ERROR');
    expectError(
      await get('/schools', adminCookie, { q: 'x'.repeat(101) }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('matches % and _ in q literally', async () => {
    const [underscore, wildcardMatch] = await Promise.all([
      prisma.$transaction((tx) => createTestSchool(tx, `${tag}_one`)),
      prisma.$transaction((tx) => createTestSchool(tx, `${tag}Xone`)),
    ]);

    expect(await listIds('/schools', adminCookie, { q: `${tag}_one` })).toEqual([underscore.id]);
    expect(await listIds('/schools', adminCookie, { q: `${tag}%one` })).toEqual([]);
    expect(await listIds('/schools', adminCookie, { q: `${tag}Xone` })).toEqual([wildcardMatch.id]);
  });

  // -------------------- Per endpoint --------------------

  it('searches schools by location and sorts by code', async () => {
    const north = await prisma.$transaction((tx) => createTestSchool(tx, `${tag} Region North`));
    const south = await prisma.$transaction((tx) => createTestSchool(tx, `${tag} Region South`));
    await prisma.school.update({ where: { id: south.id }, data: { city: `${tag}ville` } });

    expect(await listIds('/schools', adminCookie, { q: `${tag}ville` })).toEqual([south.id]);
    const byCode = [north, south].sort((a, b) => b.code.localeCompare(a.code)).map((s) => s.id);
    expect(
      await listIds('/schools', adminCookie, { q: `${tag} Region`, sort: 'code', order: 'desc' }),
    ).toEqual(byCode);
  });

  it('filters users by class section and sorts by SteamX ID', async () => {
    const inSection = [bob, dan];
    expect(await listIds('/users', adminCookie, { classSectionId: otherSectionId })).toEqual(
      inSection.map((s) => s.id),
    );
    const bySteamxIdDesc = [...inSection]
      .sort((a, b) => b.steamxId.localeCompare(a.steamxId))
      .map((s) => s.id);
    expect(
      await listIds('/users', adminCookie, {
        classSectionId: otherSectionId,
        sort: 'steamxId',
        order: 'desc',
      }),
    ).toEqual(bySteamxIdDesc);
  });

  it('orders courses by title by default', async () => {
    const second = await prisma.course.create({ data: { title: `${tag} Course B` } });
    const first = await prisma.course.create({ data: { title: `${tag} Course A` } });

    expect(await listIds('/courses', adminCookie, { q: `${tag} Course` })).toEqual([
      first.id,
      second.id,
    ]);
  });

  it('searches and sorts the asset library', async () => {
    const zebra = await createTestAsset(prisma, { title: `${tag} Zebra` });
    const apple = await createTestAsset(prisma, { title: `${tag} Apple` });

    expect(await listIds('/assets', adminCookie, { q: tag, sort: 'title' })).toEqual([
      apple,
      zebra,
    ]);
  });

  it('searches assignment templates by title', async () => {
    const blueprint = { items: [], rubric: null, allowResubmission: false };
    const template = await prisma.assignmentTemplate.create({
      data: { courseId, title: `${tag} Template`, blueprint, status: ContentStatus.ACTIVE },
    });
    await prisma.assignmentTemplate.create({
      data: { courseId, title: 'Unrelated', blueprint, status: ContentStatus.ACTIVE },
    });

    expect(await listIds('/assignment-templates', adminCookie, { q: `${tag} temp` })).toEqual([
      template.id,
    ]);
  });

  it('filters subscriptions by end-date range, searches school and course, and sorts by end', async () => {
    const schoolB = fixture.schoolB.school;
    const { subscriptionId: endingSoon } = await createSubscribedCourse(prisma, schoolB.id, {
      title: `${tag} Math`,
      to: 30,
    });
    const robotics = await prisma.subscription.findFirstOrThrow({
      where: { courseId },
      select: { id: true },
    });
    const [row] = await prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    const today = row!.today;
    const inSixtyDays = new Date(Date.parse(`${today}T00:00:00Z`) + 60 * DAY_MS)
      .toISOString()
      .slice(0, 10);

    expect(
      await listIds('/subscriptions', adminCookie, { q: tag, endFrom: today, endTo: inSixtyDays }),
    ).toEqual([endingSoon]);
    expect(await listIds('/subscriptions', adminCookie, { q: tag, sort: 'end' })).toEqual([
      endingSoon,
      robotics.id,
    ]);
    expect(await listIds('/subscriptions', adminCookie, { q: schoolB.name, courseId })).toEqual([]);
    expectError(
      await get('/subscriptions', adminCookie, { endFrom: inSixtyDays, endTo: today }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('filters deliveries by teacher without widening a teacher’s own visibility', async () => {
    expect(
      await listIds('/deliveries', adminCookie, { courseId, teacherId: otherTeacher.id }),
    ).toEqual([beta.deliveryId]);
    // The fixture teacher is not on `beta`; asking for its teacher must return nothing.
    expect(
      await listIds('/deliveries', teacherCookie, { courseId, teacherId: otherTeacher.id }),
    ).toEqual([]);
    expect(await listIds('/deliveries', teacherCookie, { courseId })).toEqual([alpha.deliveryId]);
  });

  it('searches deliveries by label or course title and sorts by label', async () => {
    expect(await listIds('/deliveries', adminCookie, { q: `${tag} alpha` })).toEqual([
      alpha.deliveryId,
    ]);
    expect(
      await listIds('/deliveries', adminCookie, {
        q: `${tag} Robotics`,
        sort: 'label',
        order: 'desc',
      }),
    ).toEqual([beta.deliveryId, alpha.deliveryId]);
  });

  it('orders enrollments by name and filters them by class section and search', async () => {
    const path = `/deliveries/${alpha.deliveryId}/enrollments`;

    expect(await listIds(path, teacherCookie, { q: tag }, 'studentId')).toEqual([
      ann.id,
      bob.id,
      cara.id,
    ]);
    expect(
      await listIds(path, teacherCookie, { classSectionId: otherSectionId }, 'studentId'),
    ).toEqual([bob.id]);
    expect(await listIds(path, teacherCookie, { q: `${tag} car` }, 'studentId')).toEqual([cara.id]);
  });

  it('filters enrollable students by class section', async () => {
    const path = `/deliveries/${alpha.deliveryId}/enrollable-students`;

    // Bob is in the section but already enrolled.
    expect(await listIds(path, teacherCookie, { classSectionId: otherSectionId })).toEqual([
      dan.id,
    ]);
  });

  it('filters delivery assignments by grading need and search, and sorts by due date', async () => {
    const path = `/deliveries/${alpha.deliveryId}/assignments`;

    expect(await listIds(path, teacherCookie, { needsGrading: true })).toEqual([essayId]);
    expect(await listIds(path, teacherCookie, { q: `${tag} qu` })).toEqual([quizId]);
    // Drafts without a due date stay last in both directions.
    expect(await listIds(path, teacherCookie, { sort: 'due' })).toEqual([quizId, essayId, draftId]);
    expect(await listIds(path, teacherCookie, { sort: 'due', order: 'desc' })).toEqual([
      essayId,
      quizId,
      draftId,
    ]);
    expectError(await get(path, teacherCookie, { needsGrading: 'yes' }), 400, 'VALIDATION_ERROR');
  });

  it('leaves out assignments whose only ungraded work is from a removed student', async () => {
    const schoolId = fixture.schoolA.school.id;
    const delivery = await createDeliveryRef(prisma, schoolId, courseId, `${tag} Removed`);
    await assignTeacherRow(prisma, { ...delivery, teacherId: fixture.schoolA.teacher.id });
    await enrollStudent(prisma, delivery, dan.id);
    const assignmentId = await createAssignmentRow(prisma, delivery, {
      title: `${tag} Removed work`,
      dueAt: new Date(Date.now() + DAY_MS),
    });
    await createSubmissionRow(prisma, delivery, assignmentId, dan.id);
    const path = `/deliveries/${delivery.deliveryId}/assignments`;
    expect(await listIds(path, teacherCookie, { needsGrading: true })).toEqual([assignmentId]);

    await prisma.deliveryEnrollment.updateMany({
      where: { deliveryId: delivery.deliveryId, studentId: dan.id },
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });

    expect(await listIds(path, teacherCookie, { needsGrading: true })).toEqual([]);
    // The work itself is kept.
    expect(await listIds(path, teacherCookie)).toEqual([assignmentId]);
  });

  it('searches, filters and sorts the grading list', async () => {
    const path = `/deliveries/${alpha.deliveryId}/assignments/${essayId}/submissions`;

    const byGrade = await listIds(path, teacherCookie, { sort: 'grade' }, 'studentId');
    expect(byGrade[0]).toBe(cara.id);
    expect(await listIds(path, teacherCookie, { q: `${tag} bob` }, 'studentId')).toEqual([bob.id]);
    const sectionPage = await get(path, teacherCookie, { classSectionId: otherSectionId }).expect(
      200,
    );
    expect(sectionPage.body.total).toBe(1);
    expect(sectionPage.body.items[0].studentId).toBe(bob.id);
  });

  it('sorts progress by completion before paging, and searches and filters the roster', async () => {
    const path = `/deliveries/${alpha.deliveryId}/progress/students`;

    expect(await listIds(path, teacherCookie, { q: tag, sort: 'completion' })).toEqual([
      ann.id,
      cara.id,
      bob.id,
    ]);
    // Paging happens after sorting, so page 2 of size 1 is the second-least complete student.
    expect(
      await listIds(path, teacherCookie, { q: tag, sort: 'completion', page: 2, limit: 1 }),
    ).toEqual([cara.id]);
    expect(
      await listIds(path, teacherCookie, { q: tag, sort: 'completion', order: 'desc' }),
    ).toEqual([bob.id, cara.id, ann.id]);
    expect(await listIds(path, teacherCookie, { classSectionId: otherSectionId })).toEqual([
      bob.id,
    ]);
  });

  it('searches a student’s own assignments by title', async () => {
    const path = `/learning/deliveries/${alpha.deliveryId}/assignments`;

    expect(await listIds(path, studentCookie, { q: 'quiz' })).toEqual([quizId]);
  });
});
