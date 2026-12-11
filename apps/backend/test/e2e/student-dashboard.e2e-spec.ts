import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  SchoolStatus,
} from '../../src/generated/prisma/client.js';
import type { StudentCourseResponseDto } from '../../src/dashboard/dto/student-course-response.dto.js';
import { DashboardRepository } from '../../src/dashboard/dashboard.repository.js';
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

describe('Student dashboard courses (e2e)', () => {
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
    createdStudentIds.length = 0;
  });

  afterAll(async () => {
    await app?.close();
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

    const dashboardRepository = app.get(DashboardRepository);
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
