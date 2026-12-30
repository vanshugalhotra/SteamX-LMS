import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import {
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  AssetFileStatus,
  AssetType,
  BlockType,
  LessonAudience,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import type { Env } from '../../src/config/env.schema.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import {
  createTestClassSection,
  createTestStudent,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { createTestAsset, createTestAssetFile } from '../support/factories/assets.js';
import { createTestAssetWithReadyFile } from '../support/factories/curriculum.js';
import { expectError } from '../support/expect-error.js';
import { LearningAccessRepository } from '../../src/learning/learning-access.repository.js';

type LearningDeliverySet = {
  firstYear: string;
  secondYear: string;
  completed: string;
  removed: string;
  inactive: string;
  anotherStudent: string;
  otherStudent: string;
  expired: string;
  foreign: string;
  noRelease: string;
};

describe('Student learning navigation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let setupClient: PrismaClient;
  let setupPool: Pool;
  let fixture: TwoSchoolFixture;
  let studentCookie: string;
  let teacherCookie: string;
  let adminCookie: string;
  let otherClassCookie: string;
  let unenrolledStudent: TestUserFixture;
  let otherClassStudent: TestUserFixture;
  let origin: string;
  let alphaCourseId: string;
  let betaCourseId: string;
  let foreignCourseId: string;
  let outlineModuleId: string;
  let archivedModuleId: string;
  let activeLessonId: string;
  let archivedLessonId: string;
  let archivedModuleLessonId: string;
  let teacherOnlyLessonId: string;
  let unreleasedLessonId: string;
  let draftLessonId: string;
  let expiredLessonId: string;
  let readyAssetId: string;
  let failedAssetId: string;
  let deliveries: LearningDeliverySet;
  const createdCourseIds: string[] = [];
  const createdDeliveryIds: string[] = [];
  const createdAssetIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdSectionIds: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('Learning e2e tests require DATABASE_URL.');
    }
    setupPool = new Pool({ connectionString: databaseUrl });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    await setupClient.$connect();

    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Learning e2e tests require a configured CORS_ORIGINS entry.');
    }
    fixture = await createTwoSchoolFixture(prisma);

    const testPasswordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const {
      section: otherClassSection,
      unenrolledStudent: createdUnenrolledStudent,
      otherClassStudent: createdOtherClassStudent,
    } = await prisma.$transaction(async (tx) => {
      const otherClassSection = await createTestClassSection(
        tx,
        fixture.schoolA.school.id,
        `Learning other class ${randomUUID().slice(0, 8)}`,
      );
      const unenrolledStudent = await createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        testPasswordHash,
        'Learning unenrolled student',
      );
      const otherClassStudent = await createTestStudent(
        tx,
        fixture.schoolA.school.id,
        otherClassSection.id,
        testPasswordHash,
        'Learning other class student',
      );
      return { section: otherClassSection, unenrolledStudent, otherClassStudent };
    });
    unenrolledStudent = createdUnenrolledStudent;
    otherClassStudent = createdOtherClassStudent;
    createdUserIds.push(unenrolledStudent.id, otherClassStudent.id);
    createdSectionIds.push(otherClassSection.id);

    [studentCookie, teacherCookie, adminCookie, otherClassCookie] = await Promise.all([
      loginAsCookie(app, fixture.schoolA.student),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, otherClassStudent),
    ]);

    await createLearningFixtures();
    await assignTeacher(deliveries.firstYear).expect(201);
  });

  afterAll(async () => {
    if (prisma && createdDeliveryIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        const lessonIds = (
          await tx.lesson.findMany({
            where: { courseId: { in: createdCourseIds } },
            select: { id: true },
          })
        ).map(({ id }) => id);
        await tx.lessonBlock.deleteMany({ where: { lessonId: { in: lessonIds } } });
        await tx.lessonCompletion.deleteMany({
          where: { deliveryId: { in: createdDeliveryIds } },
        });
        await tx.deliveryLessonRelease.deleteMany({
          where: { deliveryId: { in: createdDeliveryIds } },
        });
        await tx.deliveryEnrollment.deleteMany({
          where: { deliveryId: { in: createdDeliveryIds } },
        });
        await tx.deliveryTeacher.deleteMany({
          where: { deliveryId: { in: createdDeliveryIds } },
        });
        await tx.delivery.deleteMany({ where: { id: { in: createdDeliveryIds } } });
        await tx.subscription.deleteMany({
          where: {
            schoolId: { in: [fixture.schoolA.school.id, fixture.schoolB.school.id] },
            courseId: { in: createdCourseIds },
          },
        });
        await tx.lesson.deleteMany({ where: { courseId: { in: createdCourseIds } } });
        await tx.module.deleteMany({ where: { courseId: { in: createdCourseIds } } });
        await tx.course.deleteMany({ where: { id: { in: createdCourseIds } } });
      });
    }
    if (createdAssetIds.length > 0) {
      await prisma.assetFile.deleteMany({ where: { assetId: { in: createdAssetIds } } });
      await prisma.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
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
          ...createdUserIds,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id, ...createdSectionIds],
      );
    }
    await app?.close();
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  async function createLearningFixtures(): Promise<void> {
    alphaCourseId = await createCourse('LRN-2 Alpha');
    betaCourseId = await createCourse('LRN-2 Beta');
    foreignCourseId = await createCourse('LRN-2 Foreign');
    await createSubscription(fixture.schoolA.school.id, alphaCourseId);
    await createSubscription(fixture.schoolA.school.id, betaCourseId);
    await createSubscription(fixture.schoolB.school.id, foreignCourseId);

    const alphaDeliveries = await Promise.all([
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Current student', '2026-27'),
      createDelivery(
        fixture.schoolA.school.id,
        alphaCourseId,
        'Current student second year',
        '2027-28',
      ),
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Completed enrollment', '2025-26'),
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Removed enrollment', '2024-25'),
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Inactive enrollment', '2023-24'),
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Another student', '2022-23'),
      createDelivery(fixture.schoolA.school.id, alphaCourseId, 'Other student', '2021-22'),
    ]);
    const expiredDelivery = await createDelivery(
      fixture.schoolA.school.id,
      betaCourseId,
      'Expired subscription',
      '2026-27',
    );
    const foreignDelivery = await createDelivery(
      fixture.schoolB.school.id,
      foreignCourseId,
      'Foreign school',
      '2026-27',
    );
    const noReleaseDelivery = await createDelivery(
      fixture.schoolA.school.id,
      alphaCourseId,
      'No release',
      '2020-21',
    );
    deliveries = {
      firstYear: alphaDeliveries[0]!,
      secondYear: alphaDeliveries[1]!,
      completed: alphaDeliveries[2]!,
      removed: alphaDeliveries[3]!,
      inactive: alphaDeliveries[4]!,
      anotherStudent: alphaDeliveries[5]!,
      otherStudent: alphaDeliveries[6]!,
      expired: expiredDelivery,
      foreign: foreignDelivery,
      noRelease: noReleaseDelivery,
    };

    await Promise.all([
      enroll(deliveries.firstYear, fixture.schoolA.student.id, fixture.schoolA.school.id),
      enroll(deliveries.secondYear, fixture.schoolA.student.id, fixture.schoolA.school.id),
      enroll(
        deliveries.completed,
        fixture.schoolA.student.id,
        fixture.schoolA.school.id,
        EnrollmentStatus.COMPLETED,
      ),
      enroll(
        deliveries.removed,
        fixture.schoolA.student.id,
        fixture.schoolA.school.id,
        EnrollmentStatus.REMOVED,
      ),
      enroll(deliveries.inactive, fixture.schoolA.student.id, fixture.schoolA.school.id),
      enroll(deliveries.anotherStudent, unenrolledStudent.id, fixture.schoolA.school.id),
      enroll(deliveries.otherStudent, otherClassStudent.id, fixture.schoolA.school.id),
      enroll(deliveries.expired, fixture.schoolA.student.id, fixture.schoolA.school.id),
      enroll(deliveries.foreign, fixture.schoolB.student.id, fixture.schoolB.school.id),
    ]);
    await prisma.delivery.update({
      where: { id: deliveries.inactive },
      data: { status: DeliveryStatus.INACTIVE },
    });

    const createdModules = await createOutlineLessons();
    outlineModuleId = createdModules.outlineModuleId;
    archivedModuleId = createdModules.archivedModuleId;
    ({
      activeLessonId,
      archivedLessonId,
      archivedModuleLessonId,
      teacherOnlyLessonId,
      unreleasedLessonId,
      draftLessonId,
    } = createdModules);

    for (const deliveryId of [deliveries.firstYear, deliveries.secondYear]) {
      await prisma.deliveryLessonRelease.createMany({
        data: [activeLessonId, archivedLessonId, archivedModuleLessonId].map((lessonId) => ({
          deliveryId,
          lessonId,
          schoolId: fixture.schoolA.school.id,
          courseId: alphaCourseId,
        })),
      });
    }
    await prisma.lessonCompletion.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: deliveries.firstYear,
        studentId: fixture.schoolA.student.id,
        lessonId: activeLessonId,
        courseId: alphaCourseId,
      },
    });
    await prisma.lesson.update({
      where: { id: archivedLessonId },
      data: { status: ContentStatus.ARCHIVED },
    });
    await prisma.module.update({
      where: { id: archivedModuleId },
      data: { status: ContentStatus.ARCHIVED },
    });
    const expiredModule = await prisma.module.create({
      data: {
        courseId: betaCourseId,
        title: 'Expired subscription module',
        position: 1,
        status: ContentStatus.ACTIVE,
        lessons: {
          create: {
            title: 'Expired subscription lesson',
            position: 1,
            status: ContentStatus.ACTIVE,
            audience: LessonAudience.STUDENT,
          },
        },
      },
      select: { lessons: { select: { id: true } } },
    });
    expiredLessonId = expiredModule.lessons[0]!.id;
    await prisma.deliveryLessonRelease.create({
      data: {
        deliveryId: deliveries.expired,
        lessonId: expiredLessonId,
        schoolId: fixture.schoolA.school.id,
        courseId: betaCourseId,
      },
    });
    await createLessonContentFixtures();
    await expireSubscription(fixture.schoolA.school.id, betaCourseId);
  }

  async function createLessonContentFixtures(): Promise<void> {
    const readyAsset = await createTestAssetWithReadyFile(prisma, AssetType.IMAGE, {
      title: 'Ready learning image',
      sizeBytes: 1024,
    });
    readyAssetId = readyAsset.assetId;
    createdAssetIds.push(readyAssetId);
    const failedAsset = await createTestAsset(prisma, {
      type: AssetType.IMAGE,
      title: 'Failed learning image',
    });
    failedAssetId = failedAsset;
    createdAssetIds.push(failedAssetId);
    await createTestAssetFile(prisma, failedAsset, AssetFileStatus.FAILED, 'image/png', {
      lastError: 'Hidden processing detail',
    });

    const richText = {
      format: 'tiptap',
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lesson text' }] }],
      },
    };
    const layout = await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.TWO_COLUMN,
        content: {},
        position: 2,
      },
      select: { id: true },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.RICH_TEXT,
        content: richText,
        position: 1,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.IMAGE,
        assetId: readyAssetId,
        content: { alt: 'Two-column image' },
        parentBlockId: layout.id,
        columnIndex: 0,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.RICH_TEXT,
        content: richText,
        parentBlockId: layout.id,
        columnIndex: 1,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.ACCORDION,
        content: { title: 'More details', body: richText },
        position: 3,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: activeLessonId,
        type: BlockType.IMAGE,
        assetId: failedAssetId,
        content: { alt: 'Image without a ready file' },
        position: 4,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: archivedLessonId,
        type: BlockType.RICH_TEXT,
        content: richText,
        position: 1,
      },
    });
  }

  async function createOutlineLessons(): Promise<{
    outlineModuleId: string;
    archivedModuleId: string;
    activeLessonId: string;
    archivedLessonId: string;
    archivedModuleLessonId: string;
    teacherOnlyLessonId: string;
    unreleasedLessonId: string;
    draftLessonId: string;
  }> {
    const outlineModule = await prisma.module.create({
      data: {
        courseId: alphaCourseId,
        title: 'Visible module',
        position: 2,
        status: ContentStatus.ACTIVE,
        lessons: {
          create: [
            {
              title: 'Completed student lesson',
              position: 1,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
            {
              title: 'Archived student lesson',
              position: 2,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
            {
              title: 'Teacher-only lesson',
              position: 3,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.TEACHER_ONLY,
            },
            {
              title: 'Unreleased lesson',
              position: 4,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
            {
              title: 'Draft lesson',
              position: 5,
              status: ContentStatus.DRAFT,
              audience: LessonAudience.STUDENT,
            },
          ],
        },
      },
      select: {
        id: true,
        lessons: { select: { id: true, title: true } },
      },
    });
    const archivedModule = await prisma.module.create({
      data: {
        courseId: alphaCourseId,
        title: 'Archived module',
        position: 4,
        status: ContentStatus.ACTIVE,
        lessons: {
          create: [
            {
              title: 'Archived module lesson',
              position: 1,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
          ],
        },
      },
      select: { id: true, lessons: { select: { id: true } } },
    });
    await prisma.module.create({
      data: {
        courseId: alphaCourseId,
        title: 'Empty module',
        position: 3,
        status: ContentStatus.ACTIVE,
        lessons: {
          create: [
            {
              title: 'Only unreleased lesson',
              position: 1,
              status: ContentStatus.ACTIVE,
              audience: LessonAudience.STUDENT,
            },
          ],
        },
      },
    });

    return {
      outlineModuleId: outlineModule.id,
      archivedModuleId: archivedModule.id,
      activeLessonId: outlineModule.lessons.find(
        (lesson) => lesson.title === 'Completed student lesson',
      )!.id,
      archivedLessonId: outlineModule.lessons.find(
        (lesson) => lesson.title === 'Archived student lesson',
      )!.id,
      teacherOnlyLessonId: outlineModule.lessons.find(
        (lesson) => lesson.title === 'Teacher-only lesson',
      )!.id,
      unreleasedLessonId: outlineModule.lessons.find(
        (lesson) => lesson.title === 'Unreleased lesson',
      )!.id,
      draftLessonId: outlineModule.lessons.find((lesson) => lesson.title === 'Draft lesson')!.id,
      archivedModuleLessonId: archivedModule.lessons[0]!.id,
    };
  }

  async function createCourse(title: string): Promise<string> {
    const course = await prisma.course.create({
      data: { title: `${title} ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    createdCourseIds.push(course.id);
    return course.id;
  }

  async function createSubscription(schoolId: string, courseId: string): Promise<void> {
    await prisma.$executeRaw`
      INSERT INTO subscriptions
        (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
      VALUES
        (gen_random_uuid(), ${schoolId}::uuid, ${courseId}::uuid,
         business_today(), business_today() + 30, 20, now())
    `;
  }

  async function createDelivery(
    schoolId: string,
    courseId: string,
    label: string,
    academicYear: string,
  ): Promise<string> {
    const delivery = await prisma.delivery.create({
      data: { schoolId, courseId, label, academicYear },
      select: { id: true },
    });
    createdDeliveryIds.push(delivery.id);
    return delivery.id;
  }

  async function enroll(
    deliveryId: string,
    studentId: string,
    schoolId: string,
    status: EnrollmentStatus = EnrollmentStatus.ACTIVE,
  ): Promise<void> {
    const enrollment = await prisma.deliveryEnrollment.create({
      data: {
        deliveryId,
        studentId,
        schoolId,
      },
      select: { id: true },
    });
    if (status !== EnrollmentStatus.ACTIVE) {
      await prisma.deliveryEnrollment.update({
        where: { id: enrollment.id },
        data: { status, endedAt: new Date() },
      });
    }
  }

  async function expireSubscription(schoolId: string, courseId: string): Promise<void> {
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today() - 2,
          end_date = business_today() - 1
      WHERE school_id = ${schoolId}::uuid
        AND course_id = ${courseId}::uuid
    `;
  }

  async function restoreSubscription(schoolId: string, courseId: string): Promise<void> {
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET start_date = business_today(),
          end_date = business_today() + 30
      WHERE school_id = ${schoolId}::uuid
        AND course_id = ${courseId}::uuid
    `;
  }

  function getCourses(cookie: string, query: Record<string, string | number> = {}) {
    return request(app.getHttpServer())
      .get('/api/v1/learning/courses')
      .set('Cookie', cookie)
      .query(query);
  }

  function getOutline(cookie: string, deliveryId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/outline`)
      .set('Cookie', cookie);
  }

  function getProgress(cookie: string, deliveryId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/progress`)
      .set('Cookie', cookie);
  }

  function completeLesson(cookie: string, deliveryId: string, lessonId: string) {
    return request(app.getHttpServer())
      .put(`/api/v1/learning/deliveries/${deliveryId}/lessons/${lessonId}/completion`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  }

  function getLessonContent(cookie: string, deliveryId: string, lessonId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/learning/deliveries/${deliveryId}/lessons/${lessonId}/content`)
      .set('Cookie', cookie);
  }

  function getReleaseOutline(cookie: string, deliveryId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/releases`)
      .set('Cookie', cookie);
  }

  function assignTeacher(deliveryId: string) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/teachers`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .send({ teacherId: fixture.schoolA.teacher.id });
  }

  function removeTeacher(deliveryId: string) {
    return request(app.getHttpServer())
      .delete(`/api/v1/deliveries/${deliveryId}/teachers/${fixture.schoolA.teacher.id}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie);
  }

  function unreleaseLesson(deliveryId: string, lessonId: string) {
    return request(app.getHttpServer())
      .delete(`/api/v1/deliveries/${deliveryId}/releases/lessons/${lessonId}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie);
  }

  function releaseLesson(deliveryId: string, lessonId: string) {
    return request(app.getHttpServer())
      .put(`/api/v1/deliveries/${deliveryId}/releases/lessons/${lessonId}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie);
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

  function expectNoHiddenContentFields(body: unknown): void {
    const hidden = new Set([
      'audience',
      'contentVersion',
      'createdAt',
      'error',
      'errorCode',
      'errorMessage',
      'file',
      'fileId',
      'fileIds',
      'fileStatus',
      'lastError',
      'originalFilename',
      'playbackKey',
      'position',
      'processing',
      'processingJobId',
      'processingStatus',
      'releasable',
      'release',
      'releaseInfo',
      'releaseState',
      'released',
      'releasedById',
      'releasedAt',
      'releasedOn',
      'size',
      'sizeBytes',
      'status',
      'storageKey',
      'updatedAt',
      'uploadId',
    ]);
    expect(allJsonKeys(body).filter((key) => hidden.has(key))).toEqual([]);
  }

  type StudentRoute = 'outline' | 'progress' | 'content' | 'completion';
  const STUDENT_ROUTES: StudentRoute[] = ['outline', 'progress', 'content', 'completion'];

  function callStudentRoute(
    route: StudentRoute,
    cookie: string,
    deliveryId: string,
    lessonId: string,
  ) {
    switch (route) {
      case 'outline':
        return getOutline(cookie, deliveryId);
      case 'progress':
        return getProgress(cookie, deliveryId);
      case 'content':
        return getLessonContent(cookie, deliveryId, lessonId);
      case 'completion':
        return completeLesson(cookie, deliveryId, lessonId);
    }
  }

  function countCompletions(deliveryId: string, lessonId: string): Promise<number> {
    return prisma.lessonCompletion.count({ where: { deliveryId, lessonId } });
  }

  // -------------------- Course list --------------------

  it('lists only active own enrollments in active deliveries with counts and subscription state', async () => {
    const response = await getCourses(studentCookie).expect(200);

    // Completed, removed, inactive-delivery and other students' enrollments are all excluded.
    expect(response.body.items.map((item: { deliveryId: string }) => item.deliveryId)).toEqual([
      deliveries.firstYear,
      deliveries.secondYear,
      deliveries.expired,
    ]);
    expect(response.body.total).toBe(3);
    expect(response.body.items[0]).toMatchObject({
      label: 'Current student',
      academicYear: '2026-27',
      totalLessons: 3,
      completedLessons: 1,
      subscriptionActive: true,
    });
    expect(response.body.items[1]).toMatchObject({
      label: 'Current student second year',
      totalLessons: 3,
      completedLessons: 0,
      subscriptionActive: true,
    });
    expect(response.body.items[2]).toMatchObject({
      label: 'Expired subscription',
      totalLessons: 1,
      completedLessons: 0,
      subscriptionActive: false,
    });
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(
        [
          'academicYear',
          'completedLessons',
          'course',
          'deliveryId',
          'label',
          'subscriptionActive',
          'totalLessons',
        ].sort(),
      );
      expect(Object.keys(item.course).sort()).toEqual(
        ['description', 'id', 'thumbnail', 'title'].sort(),
      );
    }
  });

  // Student delivery scope is an ACTIVE enrollment: completed and removed ones read as missing.
  it('returns 404 on delivery reads for completed and removed enrollments', async () => {
    for (const deliveryId of [deliveries.completed, deliveries.removed]) {
      await getOutline(studentCookie, deliveryId).expect(404);
      await getProgress(studentCookie, deliveryId).expect(404);
    }
  });

  it('paginates learning courses with the complete matching total', async () => {
    const first = await getCourses(studentCookie, { page: 1, limit: 1 }).expect(200);
    const second = await getCourses(studentCookie, { page: 2, limit: 1 }).expect(200);

    expect(first.body).toMatchObject({ page: 1, limit: 1, total: 3 });
    expect(second.body).toMatchObject({ page: 2, limit: 1, total: 3 });
    expect(first.body.items[0].deliveryId).toBe(deliveries.firstYear);
    expect(second.body.items[0].deliveryId).toBe(deliveries.secondYear);
  });

  // -------------------- Delivery access shared by every student route --------------------

  // The same-school case uses a delivery where the lesson is released, so only the enrollment
  // check can answer 404.
  it.each(
    STUDENT_ROUTES.flatMap((route) => [
      [route, 'in another school', 'foreign', false],
      [route, 'in this school where the student is not enrolled', 'firstYear', true],
    ]) as [StudentRoute, string, keyof LearningDeliverySet, boolean][],
  )('returns 404 on %s for a delivery %s', async (route, _case, deliveryKey, asOtherClass) => {
    const cookie = asOtherClass ? otherClassCookie : studentCookie;
    const studentId = asOtherClass ? otherClassStudent.id : fixture.schoolA.student.id;
    const deliveryId = deliveries[deliveryKey];

    expectError(
      await callStudentRoute(route, cookie, deliveryId, activeLessonId),
      404,
      'NOT_FOUND',
    );
    expect(
      await prisma.lessonCompletion.count({
        where: { deliveryId, lessonId: activeLessonId, studentId },
      }),
    ).toBe(0);
  });

  it.each(STUDENT_ROUTES)(
    'returns 403 SUBSCRIPTION_EXPIRED on %s once the course subscription has ended',
    async (route) => {
      expectError(
        await callStudentRoute(route, studentCookie, deliveries.expired, expiredLessonId),
        403,
        'SUBSCRIPTION_EXPIRED',
      );
      expect(await countCompletions(deliveries.expired, expiredLessonId)).toBe(0);
    },
  );

  // Pins the response for each delivery-state x lesson combination, so reordering the lesson lookup
  // and the delivery usability check cannot change what students or assigned teachers see.
  it('keeps the response for every delivery state and lesson combination', async () => {
    const missingLessonId = randomUUID();
    const teacherAssignments = await Promise.all(
      [deliveries.inactive, deliveries.expired].map((deliveryId) =>
        prisma.deliveryTeacher.create({
          data: {
            deliveryId,
            schoolId: fixture.schoolA.school.id,
            teacherId: fixture.schoolA.teacher.id,
          },
          select: { id: true },
        }),
      ),
    );
    const cases = [
      ['inactive delivery + missing lesson', deliveries.inactive, missingLessonId],
      ['inactive delivery + valid lesson', deliveries.inactive, activeLessonId],
      ['active delivery + missing lesson', deliveries.firstYear, missingLessonId],
      ['expired subscription + valid lesson', deliveries.expired, expiredLessonId],
      ['expired subscription + missing lesson', deliveries.expired, missingLessonId],
    ] as const;

    try {
      const observed: Record<string, string> = {};
      for (const [role, cookie] of [
        ['student', studentCookie],
        ['teacher', teacherCookie],
      ] as const) {
        for (const [name, deliveryId, lessonId] of cases) {
          const response = await getLessonContent(cookie, deliveryId, lessonId);
          observed[`${role}: ${name}`] = `${response.status} ${response.body.code}`;
        }
      }

      expect(observed).toEqual({
        'student: inactive delivery + missing lesson': '404 NOT_FOUND',
        'student: inactive delivery + valid lesson': '404 NOT_FOUND',
        'student: active delivery + missing lesson': '404 NOT_FOUND',
        'student: expired subscription + valid lesson': '403 SUBSCRIPTION_EXPIRED',
        'student: expired subscription + missing lesson': '404 NOT_FOUND',
        'teacher: inactive delivery + missing lesson': '404 NOT_FOUND',
        'teacher: inactive delivery + valid lesson': '404 NOT_FOUND',
        'teacher: active delivery + missing lesson': '404 NOT_FOUND',
        'teacher: expired subscription + valid lesson': '403 SUBSCRIPTION_EXPIRED',
        'teacher: expired subscription + missing lesson': '404 NOT_FOUND',
      });
    } finally {
      await prisma.deliveryTeacher.updateMany({
        where: { id: { in: teacherAssignments.map(({ id }) => id) } },
        data: { removedAt: new Date() },
      });
    }
  });

  // -------------------- Outline --------------------

  it('returns an ordered released-student outline with completion flags and no hidden fields', async () => {
    const response = await getOutline(studentCookie, deliveries.firstYear).expect(200);

    expect(Object.keys(response.body).sort()).toEqual(['course', 'deliveryId', 'modules'].sort());
    expect(Object.keys(response.body.course).sort()).toEqual(['id', 'thumbnail', 'title'].sort());
    expect(response.body.deliveryId).toBe(deliveries.firstYear);
    expect(response.body.modules.map((module: { id: string }) => module.id)).toEqual([
      outlineModuleId,
      archivedModuleId,
    ]);
    expect(response.body.modules.map((module: { title: string }) => module.title)).toEqual([
      'Visible module',
      'Archived module',
    ]);
    // Teacher-only, unreleased and draft lessons of the same module are left out.
    expect(response.body.modules[0].lessons.map((lesson: { id: string }) => lesson.id)).toEqual([
      activeLessonId,
      archivedLessonId,
    ]);
    expect(
      response.body.modules[0].lessons.map((lesson: { completed: boolean }) => lesson.completed),
    ).toEqual([true, false]);
    expect(response.body.modules[1].lessons[0]).toMatchObject({
      id: archivedModuleLessonId,
      completed: false,
    });
    for (const module of response.body.modules) {
      expect(Object.keys(module).sort()).toEqual(['id', 'lessons', 'position', 'title'].sort());
      for (const lesson of module.lessons) {
        expect(Object.keys(lesson).sort()).toEqual(['completed', 'id', 'position', 'title'].sort());
      }
    }
  });

  it('returns an empty outline when the delivery has no released student lessons', async () => {
    const courseId = await createCourse('LRN-2 Empty Outline');
    await createSubscription(fixture.schoolA.school.id, courseId);
    const deliveryId = await createDelivery(
      fixture.schoolA.school.id,
      courseId,
      'Empty outline',
      '2026-27',
    );
    await enroll(deliveryId, fixture.schoolA.student.id, fixture.schoolA.school.id);
    await prisma.module.create({
      data: {
        courseId,
        title: 'No released lessons',
        position: 1,
        status: ContentStatus.ACTIVE,
        lessons: {
          create: {
            title: 'Unreleased lesson',
            position: 1,
            status: ContentStatus.ACTIVE,
            audience: LessonAudience.STUDENT,
          },
        },
      },
    });

    try {
      const response = await getOutline(studentCookie, deliveryId).expect(200);
      expect(response.body.modules).toEqual([]);
    } finally {
      await prisma.deliveryEnrollment.deleteMany({ where: { deliveryId } });
    }
  });

  // -------------------- Progress --------------------

  it('returns released lesson progress grouped by module and consistent with course counts', async () => {
    const progress = await getProgress(studentCookie, deliveries.firstYear).expect(200);
    expect(Object.keys(progress.body).sort()).toEqual(
      ['assignments', 'completedLessons', 'deliveryId', 'modules', 'totalLessons'].sort(),
    );
    expect(progress.body).toMatchObject({
      deliveryId: deliveries.firstYear,
      totalLessons: 3,
      completedLessons: 1,
      assignments: { total: 0, pending: 0, submitted: 0, graded: 0 },
    });
    // The "Empty module" has only an unreleased lesson, so it is not listed.
    expect(progress.body.modules).toEqual([
      {
        moduleId: outlineModuleId,
        title: 'Visible module',
        position: 2,
        totalLessons: 2,
        completedLessons: 1,
      },
      {
        moduleId: archivedModuleId,
        title: 'Archived module',
        position: 4,
        totalLessons: 1,
        completedLessons: 0,
      },
    ]);

    const courseList = await getCourses(studentCookie).expect(200);
    const course = courseList.body.items.find(
      (item: { deliveryId: string }) => item.deliveryId === deliveries.firstYear,
    );
    expect(course).toMatchObject({
      totalLessons: progress.body.totalLessons,
      completedLessons: progress.body.completedLessons,
    });
  });

  it("does not count another student's completions in the student's progress", async () => {
    await enroll(deliveries.firstYear, unenrolledStudent.id, fixture.schoolA.school.id);
    try {
      await prisma.lessonCompletion.create({
        data: {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveries.firstYear,
          studentId: unenrolledStudent.id,
          lessonId: archivedLessonId,
          courseId: alphaCourseId,
        },
      });

      const progress = await getProgress(studentCookie, deliveries.firstYear).expect(200);
      expect(progress.body.completedLessons).toBe(1);
    } finally {
      await prisma.lessonCompletion.deleteMany({
        where: { deliveryId: deliveries.firstYear, studentId: unenrolledStudent.id },
      });
      await prisma.deliveryEnrollment.deleteMany({
        where: { deliveryId: deliveries.firstYear, studentId: unenrolledStudent.id },
      });
    }
  });

  it('returns empty progress when the delivery has no released student lessons', async () => {
    await enroll(deliveries.noRelease, fixture.schoolA.student.id, fixture.schoolA.school.id);
    try {
      const progress = await getProgress(studentCookie, deliveries.noRelease).expect(200);
      expect(progress.body).toMatchObject({
        deliveryId: deliveries.noRelease,
        totalLessons: 0,
        completedLessons: 0,
        modules: [],
      });
    } finally {
      await prisma.deliveryEnrollment.deleteMany({
        where: { deliveryId: deliveries.noRelease, studentId: fixture.schoolA.student.id },
      });
    }
  });

  it('keeps completion rows while un-released lessons stop counting in progress', async () => {
    try {
      await unreleaseLesson(deliveries.firstYear, activeLessonId).expect(204);
      const afterCompletedUnrelease = await getProgress(studentCookie, deliveries.firstYear).expect(
        200,
      );
      expect(afterCompletedUnrelease.body).toMatchObject({
        totalLessons: 2,
        completedLessons: 0,
      });
      expect(await countCompletions(deliveries.firstYear, activeLessonId)).toBe(1);

      await releaseLesson(deliveries.firstYear, activeLessonId).expect(200);
      const afterRerelease = await getProgress(studentCookie, deliveries.firstYear).expect(200);
      expect(afterRerelease.body).toMatchObject({ totalLessons: 3, completedLessons: 1 });
    } finally {
      const activeRelease = await prisma.deliveryLessonRelease.findUnique({
        where: {
          deliveryId_lessonId: { deliveryId: deliveries.firstYear, lessonId: activeLessonId },
        },
        select: { lessonId: true },
      });
      if (!activeRelease) {
        await releaseLesson(deliveries.firstYear, activeLessonId).expect(200);
      }
    }
  });

  // -------------------- Completion --------------------

  it('creates a completion once and returns the first timestamp on a retry', async () => {
    try {
      const first = await completeLesson(
        studentCookie,
        deliveries.firstYear,
        archivedLessonId,
      ).expect(200);
      const repeated = await completeLesson(
        studentCookie,
        deliveries.firstYear,
        archivedLessonId,
      ).expect(200);

      expect(first.body).toEqual({
        lessonId: archivedLessonId,
        completed: true,
        completedAt: repeated.body.completedAt,
      });
      expect(await countCompletions(deliveries.firstYear, archivedLessonId)).toBe(1);
    } finally {
      await prisma.lessonCompletion.deleteMany({
        where: { deliveryId: deliveries.firstYear, lessonId: archivedLessonId },
      });
    }
  });

  it('creates exactly one completion for concurrent calls', async () => {
    await releaseLesson(deliveries.firstYear, unreleasedLessonId).expect(200);
    try {
      const parallel = await Promise.all(
        Array.from({ length: 5 }, () =>
          completeLesson(studentCookie, deliveries.firstYear, unreleasedLessonId).expect(200),
        ),
      );
      expect(new Set(parallel.map(({ body }) => body.completedAt)).size).toBe(1);
      expect(await countCompletions(deliveries.firstYear, unreleasedLessonId)).toBe(1);
    } finally {
      await prisma.lessonCompletion.deleteMany({
        where: { deliveryId: deliveries.firstYear, lessonId: unreleasedLessonId },
      });
      await unreleaseLesson(deliveries.firstYear, unreleasedLessonId).expect(204);
    }
  });

  it.each([
    ['an unreleased lesson', () => unreleasedLessonId],
    ['a teacher-only lesson', () => teacherOnlyLessonId],
  ])('returns 404 and records nothing when a student completes %s', async (_case, lessonId) => {
    expectError(
      await completeLesson(studentCookie, deliveries.firstYear, lessonId()),
      404,
      'NOT_FOUND',
    );
    expect(await countCompletions(deliveries.firstYear, lessonId())).toBe(0);
  });

  it.each([
    [
      'the subscription ends',
      () => expireSubscription(fixture.schoolA.school.id, alphaCourseId),
      403,
      'SUBSCRIPTION_EXPIRED',
    ],
    [
      'the lesson is unreleased',
      async () => {
        await prisma.deliveryLessonRelease.deleteMany({
          where: { deliveryId: deliveries.firstYear, lessonId: unreleasedLessonId },
        });
      },
      404,
      'NOT_FOUND',
    ],
  ] as const)(
    'maps the completion trigger rejection when %s after the pre-checks',
    async (_case, change, status, code) => {
      await releaseLesson(deliveries.firstYear, unreleasedLessonId).expect(200);
      const repository = app.get(LearningAccessRepository);
      const insert = repository.completeStudentLesson.bind(repository);
      // The change commits after the app's checks, so only the DB trigger sees it.
      const race = vi
        .spyOn(repository, 'completeStudentLesson')
        .mockImplementationOnce(async (input) => {
          await change();
          return insert(input);
        });

      try {
        expectError(
          await completeLesson(studentCookie, deliveries.firstYear, unreleasedLessonId),
          status,
          code,
        );
        expect(await countCompletions(deliveries.firstYear, unreleasedLessonId)).toBe(0);
      } finally {
        race.mockRestore();
        await restoreSubscription(fixture.schoolA.school.id, alphaCourseId);
        await prisma.deliveryLessonRelease.deleteMany({
          where: { deliveryId: deliveries.firstYear, lessonId: unreleasedLessonId },
        });
      }
    },
  );

  // -------------------- Lesson content --------------------

  it('returns the minimal content tree and safe asset summaries to an enrolled student', async () => {
    const response = await getLessonContent(studentCookie, deliveries.firstYear, activeLessonId)
      .expect(200)
      .expect('Cache-Control', 'private, no-store');

    expect(Object.keys(response.body).sort()).toEqual(
      ['assets', 'blocks', 'lessonId', 'title'].sort(),
    );
    expect(response.body).toMatchObject({
      lessonId: activeLessonId,
      title: 'Completed student lesson',
    });
    expect(response.body.blocks.map((block: { type: BlockType }) => block.type)).toEqual([
      BlockType.RICH_TEXT,
      BlockType.TWO_COLUMN,
      BlockType.ACCORDION,
      BlockType.IMAGE,
    ]);
    expect(
      response.body.blocks[1].columns.map(
        (block: { type: BlockType } | null) => block?.type ?? null,
      ),
    ).toEqual([BlockType.IMAGE, BlockType.RICH_TEXT]);
    expect(response.body.blocks[1].columns[0].assetId).toBe(readyAssetId);
    expect(response.body.blocks[3].assetId).toBe(failedAssetId);
    expect(response.body.assets.map((asset: { id: string }) => asset.id).sort()).toEqual(
      [readyAssetId, failedAssetId].sort(),
    );
    for (const asset of response.body.assets) {
      expect(Object.keys(asset).sort()).toEqual(['id', 'mimeType', 'title', 'type'].sort());
    }
    expectNoHiddenContentFields(response.body);
  });

  it('returns an archived released lesson to an enrolled student', async () => {
    const archived = await getLessonContent(
      studentCookie,
      deliveries.firstYear,
      archivedLessonId,
    ).expect(200);
    expect(archived.body.title).toBe('Archived student lesson');
    expect(archived.body.blocks).toHaveLength(1);
    expectNoHiddenContentFields(archived.body);
  });

  it.each([
    ['unreleased', () => unreleasedLessonId],
    ['teacher-only', () => teacherOnlyLessonId],
    ['draft', () => draftLessonId],
  ])('returns 404 when a student reads a %s lesson', async (_case, lessonId) => {
    expectError(
      await getLessonContent(studentCookie, deliveries.firstYear, lessonId()),
      404,
      'NOT_FOUND',
    );
  });

  // The release row stays when an admin switches a released lesson to TEACHER_ONLY; only the
  // audience check keeps it from students.
  it('hides a released lesson from students once its audience becomes teacher-only', async () => {
    await prisma.lesson.update({
      where: { id: activeLessonId },
      data: { audience: LessonAudience.TEACHER_ONLY },
    });
    try {
      for (const route of ['content', 'completion'] as const) {
        expectError(
          await callStudentRoute(route, studentCookie, deliveries.firstYear, activeLessonId),
          404,
          'NOT_FOUND',
        );
      }
      const outline = await getOutline(studentCookie, deliveries.firstYear).expect(200);
      expect(
        outline.body.modules.flatMap((module: { lessons: Array<{ id: string }> }) =>
          module.lessons.map(({ id }) => id),
        ),
      ).not.toContain(activeLessonId);
    } finally {
      await prisma.lesson.update({
        where: { id: activeLessonId },
        data: { audience: LessonAudience.STUDENT },
      });
    }
  });

  it('returns 404 when a student reads a lesson released only in another delivery', async () => {
    await enroll(deliveries.noRelease, fixture.schoolA.student.id, fixture.schoolA.school.id);
    try {
      expectError(
        await getLessonContent(studentCookie, deliveries.noRelease, activeLessonId),
        404,
        'NOT_FOUND',
      );
    } finally {
      await prisma.deliveryEnrollment.deleteMany({
        where: { deliveryId: deliveries.noRelease, studentId: fixture.schoolA.student.id },
      });
    }
  });

  it('hides student content immediately after the lesson release is removed', async () => {
    await unreleaseLesson(deliveries.firstYear, activeLessonId).expect(204);
    try {
      expectError(
        await getLessonContent(studentCookie, deliveries.firstYear, activeLessonId),
        404,
        'NOT_FOUND',
      );
    } finally {
      await releaseLesson(deliveries.firstYear, activeLessonId).expect(200);
    }
  });

  it('lets an assigned teacher preview student and teacher-only lessons without a release', async () => {
    const releaseOutline = await getReleaseOutline(teacherCookie, deliveries.firstYear).expect(200);
    const listedLessonIds = releaseOutline.body.modules.flatMap(
      (module: { lessons: Array<{ id: string }> }) => module.lessons.map(({ id }) => id),
    );
    expect(listedLessonIds).toContain(teacherOnlyLessonId);

    for (const lessonId of [teacherOnlyLessonId, unreleasedLessonId]) {
      const response = await getLessonContent(teacherCookie, deliveries.firstYear, lessonId)
        .expect(200)
        .expect('Cache-Control', 'private, no-store');
      expect(response.body.lessonId).toBe(lessonId);
      expectNoHiddenContentFields(response.body);
    }
    expectError(
      await getLessonContent(teacherCookie, deliveries.firstYear, draftLessonId),
      404,
      'NOT_FOUND',
    );
  });

  it('opens and closes teacher preview with the delivery assignment', async () => {
    try {
      await assignTeacher(deliveries.noRelease).expect(201);
      await getLessonContent(teacherCookie, deliveries.noRelease, activeLessonId).expect(200);
      await removeTeacher(deliveries.noRelease).expect(204);
      expectError(
        await getLessonContent(teacherCookie, deliveries.noRelease, activeLessonId),
        404,
        'NOT_FOUND',
      );
    } finally {
      await prisma.deliveryTeacher.updateMany({
        where: { deliveryId: deliveries.noRelease, removedAt: null },
        data: { removedAt: new Date() },
      });
    }
  });

  it('lets an assigned teacher read an archived student lesson', async () => {
    await prisma.lesson.update({
      where: { id: activeLessonId },
      data: { status: ContentStatus.ARCHIVED },
    });

    try {
      const response = await getLessonContent(
        teacherCookie,
        deliveries.firstYear,
        activeLessonId,
      ).expect(200);
      expect(response.body.lessonId).toBe(activeLessonId);
    } finally {
      await prisma.lesson.update({
        where: { id: activeLessonId },
        data: { status: ContentStatus.ACTIVE },
      });
    }
  });
});
