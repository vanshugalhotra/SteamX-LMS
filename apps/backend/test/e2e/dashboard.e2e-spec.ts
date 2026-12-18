import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../../src/config/app-constants.js';
import {
  AssetFileStatus,
  AssetType,
  ContentStatus,
  DeliveryStatus,
  SchoolStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { addDateDays } from '../../src/subscriptions/subscription-rules.js';
import { createTestAsset, createTestAssetFile } from '../support/factories/assets.js';
import {
  createTwoSchoolFixture,
  createTestSchool,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';

describe('Dashboard endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let today: string;
  const courseIds: string[] = [];
  const extraSchoolIds: string[] = [];
  const deliveryIds: string[] = [];
  const assetIds: string[] = [];
  const cleanupQueueIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    fixture = await createTwoSchoolFixture(prisma);
    [adminCookie, teacherCookie, studentCookie, today] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolA.student),
      getToday(),
    ]);
  });

  afterEach(async () => {
    const schoolIds = [fixture.schoolA.school.id, fixture.schoolB.school.id, ...extraSchoolIds];
    await prisma.$transaction(async (tx) => {
      await tx.deliveryEnrollment.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await tx.deliveryTeacher.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
      await tx.subscription.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await tx.course.deleteMany({ where: { id: { in: courseIds } } });
    });
    if (assetIds.length > 0) {
      await prisma.assetFile.deleteMany({ where: { assetId: { in: assetIds } } });
      await prisma.storageCleanupQueue.deleteMany({
        where: {
          OR: assetIds.map((assetId) => ({
            objectKey: { startsWith: `assets/${assetId}/` },
          })),
        },
      });
      await prisma.asset.deleteMany({ where: { id: { in: assetIds } } });
    }
    if (cleanupQueueIds.length > 0) {
      await prisma.storageCleanupQueue.deleteMany({
        where: { id: { in: cleanupQueueIds } },
      });
    }
    await cleanupFixtures(
      prisma,
      [
        fixture.admin.id,
        fixture.schoolA.teacher.id,
        fixture.schoolA.student.id,
        fixture.schoolB.teacher.id,
        fixture.schoolB.student.id,
      ],
      schoolIds,
      [fixture.schoolA.section.id, fixture.schoolB.section.id],
    );
    courseIds.length = 0;
    extraSchoolIds.length = 0;
    deliveryIds.length = 0;
    assetIds.length = 0;
    cleanupQueueIds.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('counts valid subscriptions and active school users only', async () => {
    const [validCourse, expiredCourse, futureCourse, secondSchoolCourse, inactiveSchoolCourse] =
      await Promise.all([
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
      ]);
    const inactiveSchool = await createTestSchool(prisma, 'Dashboard Inactive School');
    extraSchoolIds.push(inactiveSchool.id);
    await prisma.school.update({
      where: { id: inactiveSchool.id },
      data: { status: SchoolStatus.INACTIVE },
    });

    await Promise.all([
      createSubscription(fixture.schoolA.school.id, validCourse, today, addDateDays(today, 5)),
      createSubscription(
        fixture.schoolA.school.id,
        expiredCourse,
        addDateDays(today, -10),
        addDateDays(today, -1),
      ),
      createSubscription(
        fixture.schoolA.school.id,
        futureCourse,
        addDateDays(today, 1),
        addDateDays(today, 5),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        secondSchoolCourse,
        today,
        addDateDays(today, 5),
      ),
      createSubscription(inactiveSchool.id, inactiveSchoolCourse, today, addDateDays(today, 5)),
      prisma.user.update({
        where: { id: fixture.schoolA.teacher.id },
        data: { status: UserStatus.INACTIVE },
      }),
      prisma.user.update({
        where: { id: fixture.schoolA.student.id },
        data: { status: UserStatus.INACTIVE },
      }),
    ]);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/summary')
      .set('Cookie', adminCookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toStrictEqual({
          schoolsWithValidSubscription: 2,
          validSubscriptions: 2,
          activeTeachers: 1,
          activeStudents: 1,
        });
      });
  });

  it('counts each valid subscription while counting its school once', async () => {
    const [firstCourse, secondCourse] = await Promise.all([
      createActiveCourse(),
      createActiveCourse(),
    ]);
    await Promise.all([
      createSubscription(fixture.schoolA.school.id, firstCourse, today, addDateDays(today, 5)),
      createSubscription(fixture.schoolA.school.id, secondCourse, today, addDateDays(today, 5)),
    ]);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/summary')
      .set('Cookie', adminCookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toStrictEqual({
          schoolsWithValidSubscription: 1,
          validSubscriptions: 2,
          activeTeachers: 2,
          activeStudents: 2,
        });
      });
  });

  it('requires an admin permission', async () => {
    const url = '/api/v1/dashboard/admin/summary';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Cookie', teacherCookie).expect(403);
    await request(app.getHttpServer()).get(url).set('Cookie', studentCookie).expect(403);

    const attentionUrl = '/api/v1/dashboard/admin/attention';
    await request(app.getHttpServer()).get(attentionUrl).expect(401);
    await request(app.getHttpServer()).get(attentionUrl).set('Cookie', teacherCookie).expect(403);
    await request(app.getHttpServer()).get(attentionUrl).set('Cookie', studentCookie).expect(403);
  });

  it('returns expiring and latest recently expired subscriptions with full counts', async () => {
    const courses = await Promise.all(Array.from({ length: 26 }, () => createActiveCourse()));
    await Promise.all(
      courses.map((courseId, index) =>
        createSubscription(
          fixture.schoolA.school.id,
          courseId,
          addDateDays(today, -10),
          addDateDays(today, index === 0 ? 1 : index < 21 ? 30 : index === 21 ? 31 : -1),
        ),
      ),
    );

    const yesterdayCourse = await createActiveCourse();
    const sixtyDaysCourse = await createActiveCourse();
    const sixtyOneDaysCourse = await createActiveCourse();
    const renewedCourse = await createActiveCourse();
    await Promise.all([
      createSubscription(
        fixture.schoolA.school.id,
        yesterdayCourse,
        addDateDays(today, -20),
        addDateDays(today, -1),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        sixtyDaysCourse,
        addDateDays(today, -90),
        addDateDays(today, -60),
      ),
      createSubscription(
        fixture.schoolA.school.id,
        sixtyOneDaysCourse,
        addDateDays(today, -90),
        addDateDays(today, -61),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        renewedCourse,
        addDateDays(today, -30),
        addDateDays(today, -1),
      ),
      createSubscription(fixture.schoolB.school.id, renewedCourse, today, addDateDays(today, 31)),
    ]);

    const inactiveSchool = await createTestSchool(prisma, 'Dashboard inactive attention school');
    extraSchoolIds.push(inactiveSchool.id);
    const inactiveCourse = await createActiveCourse();
    await createSubscription(
      inactiveSchool.id,
      inactiveCourse,
      addDateDays(today, -10),
      addDateDays(today, 30),
    );
    const inactiveExpiredCourse = await createActiveCourse();
    await createSubscription(
      inactiveSchool.id,
      inactiveExpiredCourse,
      addDateDays(today, -30),
      addDateDays(today, -1),
    );
    await prisma.school.update({
      where: { id: inactiveSchool.id },
      data: { status: SchoolStatus.INACTIVE },
    });
    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/attention')
      .set('Cookie', adminCookie)
      .expect(200);

    expect(response.body.expiringSubscriptions.total).toBe(21);
    expect(response.body.expiringSubscriptions.items).toHaveLength(20);
    expect(
      response.body.expiringSubscriptions.items.find(
        (item: { courseId: string }) => item.courseId === courses[0],
      ),
    ).toMatchObject({ endDate: addDateDays(today, 1), daysLeft: 1 });
    expect(
      response.body.expiringSubscriptions.items.some(
        (item: { endDate: string; daysLeft: number }) =>
          item.endDate === addDateDays(today, 30) && item.daysLeft === 30,
      ),
    ).toBe(true);
    expect(
      response.body.expiringSubscriptions.items.some((item: { courseId: string }) =>
        [courses[21], ...courses.slice(22)].includes(item.courseId),
      ),
    ).toBe(false);
    expect(response.body.recentlyExpired.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ courseId: yesterdayCourse, daysSinceExpiry: 1 }),
        expect.objectContaining({ courseId: sixtyDaysCourse, daysSinceExpiry: 60 }),
      ]),
    );
    expect(
      response.body.recentlyExpired.items.some((item: { courseId: string }) =>
        [sixtyOneDaysCourse, renewedCourse, inactiveExpiredCourse].includes(item.courseId),
      ),
    ).toBe(false);
  });

  it('does not flag a term as expiring when the next term starts the day after', async () => {
    const schoolId = fixture.schoolA.school.id;
    const [renewed, gapRenewed, notRenewed] = await Promise.all([
      createActiveCourse(),
      createActiveCourse(),
      createActiveCourse(),
    ]);
    const endsOn = addDateDays(today, 10);
    await Promise.all([
      createSubscription(schoolId, renewed, addDateDays(today, -10), endsOn),
      createSubscription(schoolId, renewed, addDateDays(today, 11), addDateDays(today, 200)),
      createSubscription(schoolId, gapRenewed, addDateDays(today, -10), endsOn),
      createSubscription(schoolId, gapRenewed, addDateDays(today, 20), addDateDays(today, 200)),
      createSubscription(schoolId, notRenewed, addDateDays(today, -10), endsOn),
    ]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/attention')
      .set('Cookie', adminCookie)
      .expect(200);
    const expiringCourseIds = (
      response.body.expiringSubscriptions.items as { courseId: string }[]
    ).map(({ courseId }) => courseId);
    expect(expiringCourseIds).toEqual(expect.arrayContaining([gapRenewed, notRenewed]));
    expect(expiringCourseIds).not.toContain(renewed);
  });

  it('leaves archived assets out of the problem assets list', async () => {
    const activeAssetId = await createTestAsset(prisma, { title: 'Dashboard failed active asset' });
    const archivedAssetId = await createTestAsset(prisma, {
      title: 'Dashboard failed archived asset',
      status: ContentStatus.ARCHIVED,
    });
    assetIds.push(activeAssetId, archivedAssetId);
    await createTestAssetFile(prisma, activeAssetId, AssetFileStatus.FAILED);
    await createTestAssetFile(prisma, archivedAssetId, AssetFileStatus.FAILED);

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/attention')
      .set('Cookie', adminCookie)
      .expect(200);
    const problemAssetIds = (response.body.problemAssets.items as { assetId: string }[]).map(
      ({ assetId }) => assetId,
    );
    expect(problemAssetIds).toContain(activeAssetId);
    expect(problemAssetIds).not.toContain(archivedAssetId);
  });

  it('returns setup gaps, delivery caps, latest-file problems and cleanup queue state', async () => {
    const noDeliveryCourse = await createActiveCourse();
    const noTeacherCourse = await createActiveCourse();
    const noStudentsCourse = await createActiveCourse();
    const healthyCourse = await createActiveCourse();
    const capCourse = await createActiveCourse();
    const belowCapCourse = await createActiveCourse();
    const inactiveCourse = await createActiveCourse();
    const [noDeliverySub, noTeacherSub, noStudentsSub, healthySub, capSub] = await Promise.all([
      createSubscription(
        fixture.schoolA.school.id,
        noDeliveryCourse,
        addDateDays(today, -8),
        addDateDays(today, 30),
      ),
      createSubscription(
        fixture.schoolA.school.id,
        noTeacherCourse,
        addDateDays(today, -8),
        addDateDays(today, 30),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        noStudentsCourse,
        addDateDays(today, -8),
        addDateDays(today, 30),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        healthyCourse,
        addDateDays(today, -8),
        addDateDays(today, 30),
      ),
      createSubscription(fixture.schoolA.school.id, capCourse, today, addDateDays(today, 30), 2),
    ]);
    await createSubscription(
      fixture.schoolB.school.id,
      belowCapCourse,
      today,
      addDateDays(today, 30),
      3,
    );
    const sevenDaysCourse = await createActiveCourse();
    await createSubscription(
      fixture.schoolA.school.id,
      sevenDaysCourse,
      addDateDays(today, -7),
      addDateDays(today, 30),
    );

    const noTeacherDelivery = await createActiveDelivery(
      fixture.schoolA.school.id,
      noTeacherCourse,
    );
    const noStudentsDelivery = await createActiveDelivery(
      fixture.schoolB.school.id,
      noStudentsCourse,
    );
    const healthyDelivery = await createActiveDelivery(fixture.schoolB.school.id, healthyCourse);
    await Promise.all([
      prisma.deliveryTeacher.create({
        data: {
          schoolId: fixture.schoolB.school.id,
          deliveryId: noStudentsDelivery,
          teacherId: fixture.schoolB.teacher.id,
        },
      }),
      prisma.deliveryTeacher.create({
        data: {
          schoolId: fixture.schoolB.school.id,
          deliveryId: healthyDelivery,
          teacherId: fixture.schoolB.teacher.id,
        },
      }),
      prisma.deliveryEnrollment.create({
        data: {
          schoolId: fixture.schoolB.school.id,
          deliveryId: healthyDelivery,
          studentId: fixture.schoolB.student.id,
          enrolledById: fixture.schoolB.teacher.id,
        },
      }),
      createActiveDelivery(fixture.schoolA.school.id, capCourse),
      createActiveDelivery(fixture.schoolA.school.id, capCourse),
      createActiveDelivery(fixture.schoolB.school.id, belowCapCourse),
    ]);

    const inactiveSchool = await createTestSchool(prisma, 'Dashboard inactive setup school');
    extraSchoolIds.push(inactiveSchool.id);
    await createSubscription(
      inactiveSchool.id,
      inactiveCourse,
      addDateDays(today, -8),
      addDateDays(today, 30),
      1,
    );
    await createActiveDelivery(inactiveSchool.id, inactiveCourse);
    await prisma.school.update({
      where: { id: inactiveSchool.id },
      data: { status: SchoolStatus.INACTIVE },
    });

    const failedAssetId = await createTestAsset(prisma, {
      type: AssetType.IMAGE,
      title: 'Dashboard failed asset',
    });
    const stuckAssetId = await createTestAsset(prisma, {
      type: AssetType.VIDEO,
      title: 'Dashboard stuck asset',
    });
    const recentAssetId = await createTestAsset(prisma, {
      type: AssetType.VIDEO,
      title: 'Dashboard recent asset',
    });
    const recoveredAssetId = await createTestAsset(prisma, {
      type: AssetType.IMAGE,
      title: 'Dashboard recovered asset',
    });
    const readyAssetId = await createTestAsset(prisma, {
      type: AssetType.IMAGE,
      title: 'Dashboard ready asset',
    });
    assetIds.push(failedAssetId, stuckAssetId, recentAssetId, recoveredAssetId, readyAssetId);
    await createTestAssetFile(prisma, failedAssetId, AssetFileStatus.READY, 'image/png', {
      createdAt: new Date(Date.now() - 10_000),
    });
    await createTestAssetFile(prisma, failedAssetId, AssetFileStatus.FAILED);
    await createTestAssetFile(prisma, recoveredAssetId, AssetFileStatus.FAILED, 'image/png', {
      createdAt: new Date(Date.now() - 10_000),
    });
    await createTestAssetFile(prisma, recoveredAssetId, AssetFileStatus.READY);
    const stuckFile = await createTestAssetFile(
      prisma,
      stuckAssetId,
      AssetFileStatus.PROCESSING,
      'video/mp4',
    );
    const recentFile = await createTestAssetFile(
      prisma,
      recentAssetId,
      AssetFileStatus.PROCESSING,
      'video/mp4',
    );
    await createTestAssetFile(prisma, readyAssetId, AssetFileStatus.READY);
    const timeoutMinutes = VIDEO_PROCESSING_TIMEOUT_MINUTES;
    await prisma.$executeRaw`
      UPDATE asset_files
      SET updated_at = now() - (${timeoutMinutes + 1} * interval '1 minute')
      WHERE id = ${stuckFile.id}::uuid
    `;
    await prisma.$executeRaw`
      UPDATE asset_files
      SET updated_at = now() - (${timeoutMinutes - 1} * interval '1 minute')
      WHERE id = ${recentFile.id}::uuid
    `;

    const cleanupBefore = await prisma.storageCleanupQueue.aggregate({
      where: { doneAt: null },
      _count: true,
      _min: { queuedAt: true },
    });
    const queuedAt = new Date(Date.now() - 3 * 24 * 60 * 60_000);
    const queueItems = await prisma.storageCleanupQueue.createManyAndReturn({
      data: [
        { objectKey: `dashboard/${randomUUID()}`, queuedAt },
        { objectKey: `dashboard/${randomUUID()}`, queuedAt: new Date(Date.now() - 1_000) },
      ],
      select: { id: true },
    });
    cleanupQueueIds.push(...queueItems.map((item) => item.id));

    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/attention')
      .set('Cookie', adminCookie)
      .expect(200);
    expect(response.body.setupIncomplete.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subscriptionId: noDeliverySub, reason: 'NO_DELIVERY' }),
        expect.objectContaining({
          subscriptionId: noTeacherSub,
          deliveryId: noTeacherDelivery,
          reason: 'NO_TEACHER',
        }),
        expect.objectContaining({
          subscriptionId: noStudentsSub,
          deliveryId: noStudentsDelivery,
          reason: 'NO_STUDENTS',
        }),
      ]),
    );
    expect(
      response.body.setupIncomplete.items.filter(
        (item: { subscriptionId: string }) => item.subscriptionId === noTeacherSub,
      ),
    ).toHaveLength(1);
    expect(
      response.body.setupIncomplete.items.some(
        (item: { subscriptionId: string }) => item.subscriptionId === healthySub,
      ),
    ).toBe(false);
    expect(
      response.body.setupIncomplete.items.some(
        (item: { courseId: string }) => item.courseId === sevenDaysCourse,
      ),
    ).toBe(false);
    expect(
      response.body.setupIncomplete.items.some(
        (item: { courseId: string }) => item.courseId === inactiveCourse,
      ),
    ).toBe(false);
    expect(response.body.deliveryCapReached.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subscriptionId: capSub,
          activeDeliveries: 2,
          maxDeliveries: 2,
        }),
      ]),
    );
    expect(
      response.body.deliveryCapReached.items.some((item: { courseId: string }) =>
        [belowCapCourse, inactiveCourse].includes(item.courseId),
      ),
    ).toBe(false);
    expect(response.body.problemAssets.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ assetId: failedAssetId, reason: 'FAILED' }),
        expect.objectContaining({ assetId: stuckAssetId, reason: 'STUCK_PROCESSING' }),
      ]),
    );
    expect(
      response.body.problemAssets.items.some((item: { assetId: string }) =>
        [recentAssetId, recoveredAssetId, readyAssetId].includes(item.assetId),
      ),
    ).toBe(false);
    expect(response.body.storageCleanup).toMatchObject({
      pending: cleanupBefore._count + 2,
      oldestQueuedAt: (cleanupBefore._min.queuedAt && cleanupBefore._min.queuedAt < queuedAt
        ? cleanupBefore._min.queuedAt
        : queuedAt
      ).toISOString(),
    });
    await prisma.storageCleanupQueue.deleteMany({
      where: { id: { in: queueItems.map((item) => item.id) } },
    });
    const cleanupAfter = await prisma.storageCleanupQueue.count({ where: { doneAt: null } });
    expect(cleanupAfter).toBe(cleanupBefore._count);
    if (cleanupAfter === 0) {
      const emptyResponse = await request(app.getHttpServer())
        .get('/api/v1/dashboard/admin/attention')
        .set('Cookie', adminCookie)
        .expect(200);
      expect(emptyResponse.body.storageCleanup).toStrictEqual({
        pending: 0,
        oldestQueuedAt: null,
      });
    }
  });

  async function getToday(): Promise<string> {
    const [row] = await prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }
    return row.today;
  }

  async function createActiveCourse(): Promise<string> {
    const course = await prisma.course.create({
      data: {
        title: `Dashboard test course ${randomUUID()}`,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    courseIds.push(course.id);
    return course.id;
  }

  async function createSubscription(
    schoolId: string,
    courseId: string,
    startDate: string,
    endDate: string,
    maxDeliveries = 3,
  ): Promise<string> {
    const subscription = await prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: dateValue(startDate),
        endDate: dateValue(endDate),
        maxDeliveries,
      },
      select: { id: true },
    });
    return subscription.id;
  }

  async function createActiveDelivery(schoolId: string, courseId: string): Promise<string> {
    const delivery = await prisma.delivery.create({
      data: {
        schoolId,
        courseId,
        label: `Dashboard ${randomUUID().slice(0, 8)}`,
        academicYear: `25${String(deliveryIds.length).padStart(2, '0')}-01`,
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    deliveryIds.push(delivery.id);
    return delivery.id;
  }
});

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
