/** Admin dashboard: platform-wide KPIs and needs-attention lists. Each test starts from an empty database. */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../../src/config/app-constants.js';
import {
  AssetFileStatus,
  ContentStatus,
  SchoolStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import type { AdminAttentionResponseDto } from '../../src/dashboard/dto/admin-attention-response.dto.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestAsset, createTestAssetFile } from '../support/factories/assets.js';
import {
  addSubscription,
  assignTeacherRow,
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
} from '../support/factories/deliveries.js';
import {
  createTestClassSection,
  createTestSchool,
  createTwoSchoolFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createDeliveryRef, enrollStudent } from '../support/factories/learning.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';
import { resetTestDatabase } from '../support/setup/reset-test-database.js';

const MINUTE_MS = 60_000;

describe('Admin dashboard (e2e)', () => {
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

  async function getAttention(): Promise<AdminAttentionResponseDto> {
    const response = await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/attention')
      .set('Cookie', adminCookie)
      .expect(200);
    return response.body as AdminAttentionResponseDto;
  }

  async function createInactiveSchool(): Promise<string> {
    const school = await createTestSchool(prisma, 'Inactive school');
    return school.id;
  }

  async function deactivateSchool(id: string): Promise<void> {
    await prisma.school.update({ where: { id }, data: { status: SchoolStatus.INACTIVE } });
  }

  // ─────────────────────────────────────────
  // Access
  // ─────────────────────────────────────────
  it.each(['summary', 'attention'])('lets only admins read %s', async (path) => {
    const url = `/api/v1/dashboard/admin/${path}`;
    await request(app.getHttpServer()).get(url).expect(401);
    for (const user of [fixture.schoolA.teacher, fixture.schoolA.student]) {
      const cookie = await loginAsCookie(app, user);
      await request(app.getHttpServer()).get(url).set('Cookie', cookie).expect(403);
    }
  });

  // ─────────────────────────────────────────
  // GET /dashboard/admin/summary
  // ─────────────────────────────────────────
  it('counts current terms at active schools, each school once, and active school users', async () => {
    const inactiveSchoolId = await createInactiveSchool();
    const section = await createTestClassSection(prisma, inactiveSchoolId);
    const { courseId } = await createSubscribedCourse(prisma, schoolId);
    await createSubscribedCourse(prisma, schoolId);
    await createSubscribedCourse(prisma, schoolId, { from: -10, to: -1 });
    await createSubscribedCourse(prisma, schoolId, { from: 1, to: 5 });
    await addSubscription(prisma, fixture.schoolB.school.id, courseId);
    await addSubscription(prisma, inactiveSchoolId, courseId);
    await createTeacherIn(prisma, inactiveSchoolId);
    await createStudentIn(prisma, inactiveSchoolId, section.id);
    await deactivateSchool(inactiveSchoolId);
    await prisma.user.updateMany({
      where: { id: { in: [fixture.schoolA.teacher.id, fixture.schoolA.student.id] } },
      data: { status: UserStatus.INACTIVE },
    });

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/summary')
      .set('Cookie', adminCookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toStrictEqual({
          schoolsWithValidSubscription: 2,
          validSubscriptions: 3,
          activeTeachers: 1,
          activeStudents: 1,
        });
      });
  });

  // ─────────────────────────────────────────
  // GET /dashboard/admin/attention
  // ─────────────────────────────────────────
  it('lists terms ending within 30 days unless the next term starts the day after', async () => {
    const endsTomorrow = await createSubscribedCourse(prisma, schoolId, { to: 1 });
    const endsIn30 = await createSubscribedCourse(prisma, schoolId, { to: 30 });
    await createSubscribedCourse(prisma, schoolId, { to: 31 });
    const renewed = await createSubscribedCourse(prisma, schoolId, { to: 10 });
    await addSubscription(prisma, schoolId, renewed.courseId, { from: 11, to: 200 });
    const renewedAfterGap = await createSubscribedCourse(prisma, schoolId, { to: 10 });
    await addSubscription(prisma, schoolId, renewedAfterGap.courseId, { from: 20, to: 200 });

    const { expiringSubscriptions } = await getAttention();

    expect(expiringSubscriptions.items).toEqual([
      expect.objectContaining({ subscriptionId: endsTomorrow.subscriptionId, daysLeft: 1 }),
      expect.objectContaining({ subscriptionId: renewedAfterGap.subscriptionId, daysLeft: 10 }),
      expect.objectContaining({ subscriptionId: endsIn30.subscriptionId, daysLeft: 30 }),
    ]);
  });

  it('returns at most 20 items per list with the full total', async () => {
    await Promise.all(
      Array.from({ length: 21 }, () => createSubscribedCourse(prisma, schoolId, { to: 5 })),
    );

    const { expiringSubscriptions } = await getAttention();

    expect(expiringSubscriptions.total).toBe(21);
    expect(expiringSubscriptions.items).toHaveLength(20);
  });

  it('lists the latest term of each school-course pair that ended within the last 60 days', async () => {
    const endedYesterday = await createSubscribedCourse(prisma, schoolId, { from: -20, to: -1 });
    const ended60DaysAgo = await createSubscribedCourse(prisma, schoolId, { from: -90, to: -60 });
    await createSubscribedCourse(prisma, schoolId, { from: -90, to: -61 });
    const renewed = await createSubscribedCourse(prisma, schoolId, { from: -30, to: -1 });
    await addSubscription(prisma, schoolId, renewed.courseId, { from: 0, to: 30 });
    const twoTerms = await createSubscribedCourse(prisma, schoolId, { from: -200, to: -100 });
    const latestTerm = await addSubscription(prisma, schoolId, twoTerms.courseId, {
      from: -50,
      to: -10,
    });

    const { recentlyExpired } = await getAttention();

    expect(recentlyExpired.items).toEqual([
      expect.objectContaining({
        subscriptionId: endedYesterday.subscriptionId,
        daysSinceExpiry: 1,
      }),
      expect.objectContaining({ subscriptionId: latestTerm, daysSinceExpiry: 10 }),
      expect.objectContaining({
        subscriptionId: ended60DaysAgo.subscriptionId,
        daysSinceExpiry: 60,
      }),
    ]);
  });

  it('flags terms past the 7-day grace period without a delivery, a teacher or students', async () => {
    const teacherId = fixture.schoolA.teacher.id;
    const noDelivery = await createSubscribedCourse(prisma, schoolId, { from: -8 });
    const noTeacher = await createSubscribedCourse(prisma, schoolId, { from: -8 });
    const noTeacherDelivery = await createDeliveryRow(prisma, {
      schoolId,
      courseId: noTeacher.courseId,
      label: 'Empty group',
    });
    // Same course: each delivery is its own item with its own name.
    const onlyTeacherMissing = await createDeliveryRef(prisma, schoolId, noTeacher.courseId);
    await prisma.delivery.update({
      where: { id: onlyTeacherMissing.deliveryId },
      data: { label: 'Group with students' },
    });
    await enrollStudent(prisma, onlyTeacherMissing, fixture.schoolA.student.id);
    await assignTeacherRow(prisma, {
      schoolId,
      deliveryId: noTeacherDelivery,
      teacherId,
      removed: true,
    });
    const noStudents = await createSubscribedCourse(prisma, schoolId, { from: -8 });
    const noStudentsDelivery = await createDeliveryRow(prisma, {
      schoolId,
      courseId: noStudents.courseId,
      label: 'Group with a teacher',
    });
    await assignTeacherRow(prisma, { schoolId, deliveryId: noStudentsDelivery, teacherId });
    const healthy = await createSubscribedCourse(prisma, schoolId, { from: -8 });
    const healthyDelivery = await createDeliveryRef(prisma, schoolId, healthy.courseId);
    await assignTeacherRow(prisma, { schoolId, deliveryId: healthyDelivery.deliveryId, teacherId });
    await enrollStudent(prisma, healthyDelivery, fixture.schoolA.student.id);
    await createSubscribedCourse(prisma, schoolId, { from: -7 });

    const { setupIncomplete } = await getAttention();

    expect(setupIncomplete.total).toBe(4);
    expect(setupIncomplete.items).toHaveLength(4);
    expect(setupIncomplete.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subscriptionId: noDelivery.subscriptionId,
          deliveryId: null,
          deliveryLabel: null,
          hasActiveStudents: false,
          reason: 'NO_DELIVERY',
        }),
        expect.objectContaining({
          subscriptionId: noTeacher.subscriptionId,
          deliveryId: noTeacherDelivery,
          deliveryLabel: 'Empty group',
          hasActiveStudents: false,
          reason: 'NO_TEACHER',
        }),
        expect.objectContaining({
          subscriptionId: noTeacher.subscriptionId,
          deliveryId: onlyTeacherMissing.deliveryId,
          deliveryLabel: 'Group with students',
          hasActiveStudents: true,
          reason: 'NO_TEACHER',
        }),
        expect.objectContaining({
          subscriptionId: noStudents.subscriptionId,
          deliveryId: noStudentsDelivery,
          deliveryLabel: 'Group with a teacher',
          hasActiveStudents: false,
          reason: 'NO_STUDENTS',
        }),
      ]),
    );
  });

  it('leaves inactive schools out of every school-scoped list', async () => {
    const inactiveSchoolId = await createInactiveSchool();
    const expiring = await createSubscribedCourse(prisma, inactiveSchoolId, { from: -10, to: 5 });
    await createDeliveryRow(prisma, { schoolId: inactiveSchoolId, courseId: expiring.courseId });
    await createSubscribedCourse(prisma, inactiveSchoolId, { from: -10, to: -1 });
    const lists = (body: AdminAttentionResponseDto) =>
      [body.expiringSubscriptions, body.recentlyExpired, body.setupIncomplete].map(
        ({ total }) => total,
      );
    // The same rows show up while the school is active, so the final check is not vacuous.
    expect(lists(await getAttention())).toEqual([1, 1, 1]);

    await deactivateSchool(inactiveSchoolId);

    expect(lists(await getAttention())).toEqual([0, 0, 0]);
  });

  it('lists non-archived assets whose latest file failed or is stuck processing', async () => {
    const tenSecondsAgo = new Date(Date.now() - 10_000);
    const failed = await createTestAsset(prisma);
    await createTestAssetFile(prisma, failed, AssetFileStatus.READY, 'image/png', {
      createdAt: tenSecondsAgo,
    });
    await createTestAssetFile(prisma, failed, AssetFileStatus.FAILED);
    const recovered = await createTestAsset(prisma);
    await createTestAssetFile(prisma, recovered, AssetFileStatus.FAILED, 'image/png', {
      createdAt: tenSecondsAgo,
    });
    await createTestAssetFile(prisma, recovered, AssetFileStatus.READY);
    const archived = await createTestAsset(prisma, { status: ContentStatus.ARCHIVED });
    await createTestAssetFile(prisma, archived, AssetFileStatus.FAILED);
    const stuck = await createTestAsset(prisma);
    const stuckFile = await createTestAssetFile(
      prisma,
      stuck,
      AssetFileStatus.PROCESSING,
      'video/mp4',
    );
    const failedFirstUpload = await createTestAsset(prisma);
    await createTestAssetFile(prisma, failedFirstUpload, AssetFileStatus.FAILED);
    const stuckReplacement = await createTestAsset(prisma);
    await createTestAssetFile(prisma, stuckReplacement, AssetFileStatus.READY, 'video/mp4', {
      createdAt: tenSecondsAgo,
    });
    const stuckReplacementFile = await createTestAssetFile(
      prisma,
      stuckReplacement,
      AssetFileStatus.PROCESSING,
      'video/mp4',
    );
    const processing = await createTestAsset(prisma);
    const processingFile = await createTestAssetFile(
      prisma,
      processing,
      AssetFileStatus.PROCESSING,
      'video/mp4',
    );
    await ageAssetFile(stuckFile.id, VIDEO_PROCESSING_TIMEOUT_MINUTES + 1);
    await ageAssetFile(stuckReplacementFile.id, VIDEO_PROCESSING_TIMEOUT_MINUTES + 1);
    await ageAssetFile(processingFile.id, VIDEO_PROCESSING_TIMEOUT_MINUTES - 1);

    const { problemAssets } = await getAttention();

    expect(problemAssets.items).toHaveLength(4);
    expect(problemAssets.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          assetId: stuck,
          reason: 'STUCK_PROCESSING',
          hasLiveFile: false,
        }),
        expect.objectContaining({
          assetId: stuckReplacement,
          reason: 'STUCK_PROCESSING',
          hasLiveFile: true,
        }),
        expect.objectContaining({ assetId: failed, reason: 'FAILED', hasLiveFile: true }),
        expect.objectContaining({
          assetId: failedFirstUpload,
          reason: 'FAILED',
          hasLiveFile: false,
        }),
      ]),
    );
  });

  it('reports the pending storage cleanup count and oldest queue time', async () => {
    expect((await getAttention()).storageCleanup).toStrictEqual({
      pending: 0,
      oldestQueuedAt: null,
    });
    const oldest = new Date(Date.now() - 3 * 24 * 60 * MINUTE_MS);
    await prisma.storageCleanupQueue.createMany({
      data: [
        { objectKey: `dashboard/${randomUUID()}`, queuedAt: oldest },
        { objectKey: `dashboard/${randomUUID()}`, queuedAt: new Date() },
        {
          objectKey: `dashboard/${randomUUID()}`,
          queuedAt: new Date(oldest.getTime() - MINUTE_MS),
          doneAt: new Date(),
        },
      ],
    });

    expect((await getAttention()).storageCleanup).toStrictEqual({
      pending: 2,
      oldestQueuedAt: oldest.toISOString(),
    });
  });

  async function ageAssetFile(fileId: string, minutes: number): Promise<void> {
    await prisma.$executeRaw`
      UPDATE asset_files SET updated_at = now() - (${minutes} * interval '1 minute')
      WHERE id = ${fileId}::uuid
    `;
  }
});
