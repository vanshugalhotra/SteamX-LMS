import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import {
  CancelJobCommand,
  CreateJobCommand,
  GetJobCommand,
  JobStatus,
  MediaConvertClient,
} from '@aws-sdk/client-mediaconvert';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  ASSET_ACCESS_TTL_SECONDS,
  ASSET_LIMITS_BYTES,
  MEDIA_COOKIE_TTL_SECONDS,
} from '../../src/config/app-constants.js';
import {
  AssetFileStatus,
  AssetType,
  BlockType,
  ContentStatus,
} from '../../src/generated/prisma/client.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { AssetsService } from '../../src/assets/assets.service.js';
import { AssetProcessorRegistry } from '../../src/assets/processing/asset-processor.registry.js';
import { MediaConvertStatusService } from '../../src/assets/processing/mediaconvert-status.service.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import {
  createLessonWithAssetBlock,
  createTestAsset,
  createTestAssetFile,
} from '../support/factories/assets.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { loginAsCookie } from '../support/login.js';
import { createTestApp, getTestStorageService } from '../support/create-test-app.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';
import { serializeError } from '../../src/logging/serialize-error.js';

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, ...Array(13).fill(0)]);
const PNG_BYTES = Buffer.from([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  ...Array(8).fill(0),
]);
const PDF_BYTES = Buffer.from('%PDF-1.7xxxxxxxx', 'ascii');
const MP4_BYTES = Buffer.from('0000ftypisom0000', 'ascii');
const mediaConvertJobStatuses = new Map<string, JobStatus>();
const mediaConvertGetJobFailures = new Set<string>();
const submittedMediaConvertJobs = new Map<string, CreateJobCommand['input']>();
let mediaConvertCreateJobFailure: Error | undefined;
const cancelledMediaConvertJobs = new Set<string>();
const mediaConvertCancelJobFailures = new Set<string>();
const mediaConvertSend = vi.fn(
  async (command: CreateJobCommand | GetJobCommand | CancelJobCommand) => {
    if (command instanceof CancelJobCommand) {
      const jobId = command.input.Id;
      if (!jobId) throw new Error('Test CancelJob command is missing its job ID.');
      if (mediaConvertCancelJobFailures.has(jobId)) throw new Error('Test CancelJob failure.');
      cancelledMediaConvertJobs.add(jobId);
      return {};
    }
    if (command instanceof CreateJobCommand) {
      if (mediaConvertCreateJobFailure) throw mediaConvertCreateJobFailure;
      const token = command.input.ClientRequestToken;
      if (!token) throw new Error('Test CreateJob command is missing its client token.');
      const jobId = `job-${token}`;
      submittedMediaConvertJobs.set(token, command.input);
      return { Job: { Id: jobId } };
    }

    const jobId = command.input.Id;
    if (!jobId) throw new Error('Test GetJob command is missing its job ID.');
    if (mediaConvertGetJobFailures.has(jobId)) throw new Error('Test GetJob failure.');
    return {
      Job: { Id: jobId, Status: mediaConvertJobStatuses.get(jobId) ?? JobStatus.SUBMITTED },
    };
  },
);
const fakeMediaConvertClient = { send: mediaConvertSend } as unknown as MediaConvertClient;

type CreatedAssetResponse = {
  asset: { id: string; type: AssetType; title: string; status: ContentStatus };
  file: {
    id: string;
    assetId: string;
    status: AssetFileStatus;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
  };
  upload: {
    url: string;
    method: 'PUT';
    headers: { 'Content-Type': string; 'If-None-Match': string };
    expiresAt: string;
  };
};

describe('Assets endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let setupClient: PrismaClient;
  let setupPool: Pool;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let schoolStaffCookie: string;
  let limits: typeof ASSET_LIMITS_BYTES;
  let accessTtls: typeof ASSET_ACCESS_TTL_SECONDS;
  let mediaPlayback: Env['mediaPlayback'];
  let revokeTeacherAssetRead: (() => Promise<void>) | undefined;
  const createdAssetIds: string[] = [];
  const createdCourseIds: string[] = [];
  const createdModuleIds: string[] = [];
  const createdLessonIds: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('Assets e2e tests require DATABASE_URL.');
    }
    setupPool = new Pool({ connectionString: databaseUrl });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    await setupClient.$connect();
    const teacherAssetReadGrant = await grantPermissions(setupClient, 'teacher', [
      PERMISSION.ASSET_READ,
    ]);
    revokeTeacherAssetRead = teacherAssetReadGrant.revoke;

    app = await createTestApp(AppModule, fakeMediaConvertClient);
    prisma = app.get(PrismaService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    origin = config.get('CORS_ORIGINS', { infer: true })[0] ?? '';
    limits = ASSET_LIMITS_BYTES;
    accessTtls = ASSET_ACCESS_TTL_SECONDS;
    mediaPlayback = config.get('mediaPlayback', { infer: true });
    if (!origin) {
      throw new Error('Assets e2e tests require a configured CORS_ORIGINS entry.');
    }
    fixture = await createTwoSchoolFixture(prisma);
    adminCookie = await loginAsCookie(app, fixture.admin);
    teacherCookie = await loginAsCookie(app, fixture.schoolA.teacher);
    studentCookie = await loginAsCookie(app, fixture.schoolA.student);
    schoolStaffCookie = await loginAsCookie(app, fixture.schoolB.teacher);
  });

  afterAll(async () => {
    if (createdLessonIds.length > 0) {
      await prisma.lessonBlock.deleteMany({ where: { lessonId: { in: createdLessonIds } } });
      await prisma.lesson.deleteMany({ where: { id: { in: createdLessonIds } } });
    }
    if (createdModuleIds.length > 0) {
      await prisma.module.deleteMany({ where: { id: { in: createdModuleIds } } });
    }
    if (createdCourseIds.length > 0) {
      await prisma.course.deleteMany({ where: { id: { in: createdCourseIds } } });
    }
    if (createdAssetIds.length > 0) {
      await prisma.assetFile.deleteMany({ where: { assetId: { in: createdAssetIds } } });
      await prisma.storageCleanupQueue.deleteMany({
        where: {
          OR: createdAssetIds.map((assetId) => ({
            objectKey: { startsWith: `assets/${assetId}/` },
          })),
        },
      });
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
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
    await revokeTeacherAssetRead?.();
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  function postAsset(cookie: string | undefined, body: object) {
    const call = request(app.getHttpServer()).post('/api/v1/assets').set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call.send(body);
  }

  function postAssetFile(cookie: string | undefined, assetId: string, body: object) {
    const call = request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/files`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call.send(body);
  }

  function patchAsset(cookie: string | undefined, assetId: string, body: object) {
    const call = request(app.getHttpServer())
      .patch(`/api/v1/assets/${assetId}`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call.send(body);
  }

  function patchAssetStatus(cookie: string | undefined, assetId: string, body: object) {
    const call = request(app.getHttpServer())
      .patch(`/api/v1/assets/${assetId}/status`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call.send(body);
  }

  function deleteAsset(cookie: string | undefined, assetId: string) {
    const call = request(app.getHttpServer())
      .delete(`/api/v1/assets/${assetId}`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call;
  }

  function getAssetFile(cookie: string, assetId: string, fileId: string) {
    return request(app.getHttpServer())
      .get(`/api/v1/assets/${assetId}/files/${fileId}`)
      .set('Cookie', cookie);
  }

  function getAssets(cookie: string | undefined, query: Record<string, string | number> = {}) {
    const call = request(app.getHttpServer()).get('/api/v1/assets').query(query);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call;
  }

  function getAsset(cookie: string | undefined, assetId: string) {
    const call = request(app.getHttpServer()).get(`/api/v1/assets/${assetId}`);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call;
  }

  function getAssetAccess(cookie: string | undefined, assetId: string) {
    const call = request(app.getHttpServer()).get(`/api/v1/assets/${assetId}/access`);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call;
  }

  function completeAssetFile(cookie: string | undefined, assetId: string, fileId: string) {
    const call = request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/files/${fileId}/complete`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return call.send();
  }

  async function createDatabaseAsset(
    type: AssetType = AssetType.IMAGE,
    options: { title?: string; status?: ContentStatus; createdAt?: Date } = {},
  ): Promise<string> {
    const assetId = await createTestAsset(prisma, { type, ...options });
    createdAssetIds.push(assetId);
    return assetId;
  }

  async function createDatabaseFile(
    assetId: string,
    status: AssetFileStatus,
    mimeType = 'image/png',
    options: {
      createdAt?: Date;
      lastError?: string;
      originalFilename?: string;
      fileId?: string;
      playbackKey?: string | null;
    } = {},
  ) {
    return createTestAssetFile(prisma, assetId, status, mimeType, options);
  }

  async function failPendingVideoJobsForTest(): Promise<void> {
    await prisma.assetFile.updateMany({
      where: { status: AssetFileStatus.PROCESSING, asset: { type: AssetType.VIDEO } },
      data: { status: AssetFileStatus.FAILED, lastError: 'TEST_RESET' },
    });
  }

  async function createDatabaseCourse(title: string) {
    const course = await prisma.course.create({ data: { title } });
    createdCourseIds.push(course.id);
    return course;
  }

  async function createDatabaseModule(courseId: string, title: string, position = 1) {
    const module = await prisma.module.create({
      data: { courseId, title, position },
    });
    createdModuleIds.push(module.id);
    return module;
  }

  async function createDatabaseLesson(
    courseId: string,
    moduleId: string,
    title: string,
    position = 1,
    status: ContentStatus = ContentStatus.DRAFT,
  ) {
    const lesson = await prisma.lesson.create({
      data: { courseId, moduleId, title, position, status },
    });
    createdLessonIds.push(lesson.id);
    return lesson;
  }

  async function createAndUpload(
    type: AssetType,
    mimeType: string,
    bytes: Buffer,
    options: { sizeBytes?: number; contentType?: string } = {},
  ): Promise<CreatedAssetResponse> {
    const response = await postAsset(adminCookie, {
      ...standardBody(type, mimeType),
      sizeBytes: bytes.length,
    }).expect(201);
    const created = trackCreated(response);
    getTestStorageService(app).simulateUpload(created.upload.url.replace('memory://upload/', ''), {
      bytes,
      sizeBytes: options.sizeBytes,
      contentType: options.contentType ?? mimeType,
    });
    return created;
  }

  function standardBody(type: string, mimeType: string) {
    return {
      type,
      title: 'Asset title',
      filename: 'original.jpg',
      mimeType,
      sizeBytes: 16,
    };
  }

  function trackCreated(response: { body: CreatedAssetResponse }): CreatedAssetResponse {
    createdAssetIds.push(response.body.asset.id);
    return response.body;
  }

  it.each([
    [AssetType.IMAGE, 'image/png', 'image.png', 'image'],
    [AssetType.PDF, 'application/pdf', 'notes.pdf', 'pdf'],
  ] as const)(
    'issues a no-store access URL for a READY %s asset',
    async (type, mimeType, filename, ttlKey) => {
      const assetId = await createDatabaseAsset(type);
      await createDatabaseFile(assetId, AssetFileStatus.READY, mimeType, {
        originalFilename: filename,
      });
      const before = Date.now();

      const response = await getAssetAccess(adminCookie, assetId).expect(200);
      const expiresAt = Date.parse(response.body.expiresAt);
      const ttlSeconds = accessTtls[ttlKey];

      expect(response.headers['cache-control']).toBe('no-store');
      expect(Object.keys(response.body).sort()).toEqual(
        ['url', 'expiresAt', 'type', 'mimeType'].sort(),
      );
      expect(response.body).toMatchObject({
        url: expect.stringMatching(/^memory:\/\/download\/assets\//),
        type,
        mimeType,
      });
      expect(Number.isNaN(expiresAt)).toBe(false);
      expect(expiresAt).toBeGreaterThanOrEqual(before + ttlSeconds * 1_000);
      expect(expiresAt).toBeLessThanOrEqual(Date.now() + ttlSeconds * 1_000);
    },
  );

  it('serves READY video through a signed-cookie HLS URL, never an S3 URL', async () => {
    const assetId = await createDatabaseAsset(AssetType.VIDEO);
    const fileId = randomUUID().toLowerCase();
    const playbackKey = `assets/${assetId}/${fileId}/hls/index.m3u8`;
    await createDatabaseFile(assetId, AssetFileStatus.READY, 'video/mp4', {
      fileId,
      playbackKey,
    });
    const storage = getTestStorageService(app);
    const requestCount = storage.downloadRequests.length;

    const before = Date.now();
    const response = await getAssetAccess(adminCookie, assetId).expect(200);

    expect(response.body).toMatchObject({
      url: `${mediaPlayback.baseUrl}/media/${assetId}/${fileId}/hls/index.m3u8`,
      type: AssetType.VIDEO,
      mimeType: 'application/vnd.apple.mpegurl',
    });
    expect(Date.parse(response.body.expiresAt)).toBeGreaterThanOrEqual(
      Math.floor(before / 1_000) * 1_000 + MEDIA_COOKIE_TTL_SECONDS * 1_000,
    );
    const cookies = response.headers['set-cookie'];
    if (!Array.isArray(cookies)) {
      throw new Error('Expected three Set-Cookie headers');
    }
    expect(cookies.map((cookie) => cookie.split('=', 1)[0])).toEqual([
      'CloudFront-Policy',
      'CloudFront-Signature',
      'CloudFront-Key-Pair-Id',
    ]);
    expect(cookies).toHaveLength(3);
    expect(
      cookies.every((cookie) => cookie.includes(`Path=/media/${assetId}/${fileId}/hls/`)),
    ).toBe(true);
    expect(
      cookies.every(
        (cookie) =>
          /; Secure(?:;|$)/.test(cookie) &&
          /; HttpOnly(?:;|$)/.test(cookie) &&
          /; SameSite=Lax(?:;|$)/.test(cookie),
      ),
    ).toBe(true);
    expect(storage.downloadRequests).toHaveLength(requestCount);
  });

  it('returns ASSET_NOT_READY when the asset has no files', async () => {
    const assetId = await createDatabaseAsset();
    const response = await getAssetAccess(adminCookie, assetId).expect(409);
    expect(response.body.code).toBe('ASSET_NOT_READY');
  });

  it.each([
    AssetFileStatus.FAILED,
    AssetFileStatus.UPLOADING,
    AssetFileStatus.UPLOADED,
    AssetFileStatus.PROCESSING,
  ])('returns ASSET_NOT_READY when the only file is %s', async (status) => {
    const assetId = await createDatabaseAsset();
    await createDatabaseFile(assetId, status);
    const response = await getAssetAccess(adminCookie, assetId).expect(409);
    expect(response.body.code).toBe('ASSET_NOT_READY');
  });

  it('serves the READY file while a newer replacement is UPLOADING', async () => {
    const assetId = await createDatabaseAsset();
    const readyFile = await createDatabaseFile(assetId, AssetFileStatus.READY);
    await createDatabaseFile(assetId, AssetFileStatus.UPLOADING, 'image/png', {
      createdAt: new Date(Date.now() + 1_000),
    });
    const storage = getTestStorageService(app);
    const requestCount = storage.downloadRequests.length;

    await getAssetAccess(adminCookie, assetId).expect(200);

    expect(storage.downloadRequests).toHaveLength(requestCount + 1);
    expect(storage.downloadRequests.at(-1)?.key).toBe(readyFile.storageKey);
  });

  it('allows access to READY files on archived assets', async () => {
    const assetId = await createDatabaseAsset(AssetType.IMAGE, {
      status: ContentStatus.ARCHIVED,
    });
    await createDatabaseFile(assetId, AssetFileStatus.READY);

    await getAssetAccess(adminCookie, assetId).expect(200);
  });

  it('returns 400 for malformed and 404 for unknown asset IDs', async () => {
    await getAssetAccess(adminCookie, randomUUID()).expect(404);
    await getAssetAccess(adminCookie, 'not-a-uuid').expect(400);
  });

  it('requires authentication and asset.read permission for access URLs', async () => {
    const assetId = await createDatabaseAsset();
    await createDatabaseFile(assetId, AssetFileStatus.READY);

    await getAssetAccess(undefined, assetId).expect(401);
    await getAssetAccess(teacherCookie, assetId).expect(403);
    await getAssetAccess(studentCookie, assetId).expect(403);
    await getAssetAccess(schoolStaffCookie, assetId).expect(403);
  });

  it.each([
    [AssetType.IMAGE, 'IMAGE.PNG', ' IMAGE/PNG '],
    [AssetType.PDF, 'notes.pdf', 'APPLICATION/PDF'],
    [AssetType.VIDEO, 'lesson.mp4', 'VIDEO/MP4'],
  ] as const)(
    'creates an UPLOADING %s asset and returns upload instructions',
    async (type, filename, mimeType) => {
      const response = await postAsset(adminCookie, {
        ...standardBody(type, mimeType),
        filename,
      }).expect(201);
      const created = trackCreated(response);
      const asset = await prisma.asset.findUniqueOrThrow({ where: { id: created.asset.id } });
      const file = await prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } });

      expect(created.asset).toMatchObject({
        id: asset.id,
        type,
        title: 'Asset title',
        status: ContentStatus.ACTIVE,
      });
      expect(created.file).toMatchObject({
        id: file.id,
        assetId: asset.id,
        status: AssetFileStatus.UPLOADING,
        mimeType: mimeType.trim().toLowerCase(),
        sizeBytes: 16,
      });
      expect(typeof created.file.sizeBytes).toBe('number');
      expect(file.mimeType).toBe(mimeType.trim().toLowerCase());
      expect(file.sizeBytes).toBe(16n);
      expect(file.originalFilename).toBe(filename);
      expect(file.storageKey).toBe(`assets/${asset.id}/${file.id}/original`);
      expect(Object.keys(created).sort()).toEqual(['asset', 'file', 'upload']);
      expect(Object.keys(created.asset).sort()).toEqual(
        ['id', 'type', 'title', 'status', 'createdAt', 'updatedAt'].sort(),
      );
      expect(Object.keys(created.file).sort()).toEqual(
        [
          'id',
          'assetId',
          'status',
          'originalFilename',
          'mimeType',
          'sizeBytes',
          'lastError',
          'createdAt',
          'updatedAt',
        ].sort(),
      );
      expect(Object.keys(created.upload).sort()).toEqual(
        ['url', 'method', 'headers', 'expiresAt'].sort(),
      );
      expect(created.upload).toMatchObject({
        url: `memory://upload/${file.storageKey}`,
        method: 'PUT',
        headers: { 'Content-Type': mimeType.trim().toLowerCase(), 'If-None-Match': '*' },
      });
      expect(Number.isNaN(Date.parse(created.upload.expiresAt))).toBe(false);
    },
  );

  it('trims title, removes filename control characters, and normalizes MIME', async () => {
    const response = await postAsset(adminCookie, {
      ...standardBody(AssetType.IMAGE, ' IMAGE/PNG '),
      title: '  Clean title  ',
      filename: '  first\u0000\nsecond.png  ',
    }).expect(201);
    const created = trackCreated(response);
    const file = await prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } });

    expect(created.asset.title).toBe('Clean title');
    expect(file.originalFilename).toBe('firstsecond.png');
    expect(file.mimeType).toBe('image/png');
  });

  it('rejects unsupported types and disallowed MIME types with stable codes', async () => {
    const pptx = await postAsset(adminCookie, {
      ...standardBody(AssetType.PPTX, 'application/pdf'),
    }).expect(400);
    expect(pptx.body.code).toBe('ASSET_TYPE_NOT_SUPPORTED');

    for (const mimeType of ['', 'application/pdf', 'image/png; charset=utf-8']) {
      const response = await postAsset(adminCookie, {
        ...standardBody(AssetType.IMAGE, mimeType),
      }).expect(400);
      expect(response.body.code).toBe('MIME_NOT_ALLOWED');
    }

    await postAsset(adminCookie, {
      ...standardBody('OTHER', 'image/png'),
    })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('ASSET_TYPE_NOT_SUPPORTED'));
  });

  it.each([
    [AssetType.IMAGE, 'image/jpeg', 'image'],
    [AssetType.PDF, 'application/pdf', 'pdf'],
    [AssetType.VIDEO, 'video/mp4', 'video'],
  ] as const)('rejects %s uploads above the type limit', async (type, mimeType, limitKey) => {
    const response = await postAsset(adminCookie, {
      ...standardBody(type, mimeType),
      sizeBytes: limits[limitKey] + 1,
    }).expect(400);
    expect(response.body.code).toBe('FILE_TOO_LARGE');
  });

  it.each([0, -1, 1.5])('rejects invalid sizeBytes %s', async (sizeBytes) => {
    await postAsset(adminCookie, {
      ...standardBody(AssetType.IMAGE, 'image/jpeg'),
      sizeBytes,
    }).expect(400);
  });

  it.each([1, 15])('rejects sizeBytes below the minimum: %s bytes', async (sizeBytes) => {
    const response = await postAsset(adminCookie, {
      ...standardBody(AssetType.IMAGE, 'image/png'),
      sizeBytes,
    }).expect(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects blank metadata and unknown fields', async () => {
    const base = standardBody(AssetType.IMAGE, 'image/jpeg');
    for (const title of ['', '   ']) {
      await postAsset(adminCookie, { ...base, title }).expect(400);
    }
    for (const filename of ['', '   ']) {
      await postAsset(adminCookie, { ...base, filename }).expect(400);
    }
    await postAsset(adminCookie, { ...base, unexpected: true }).expect(400);
  });

  it('requires authentication and denies teacher and student roles', async () => {
    await postAsset(undefined, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(401);
    await postAsset(teacherCookie, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(403);
    await postAsset(studentCookie, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(403);
    await postAsset(schoolStaffCookie, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(403);
  });

  it.each([
    [AssetType.IMAGE, 'image/png', PNG_BYTES],
    [AssetType.PDF, 'application/pdf', PDF_BYTES],
    [AssetType.VIDEO, 'video/mp4', MP4_BYTES],
  ] as const)(
    'replaces a READY %s file and preserves it until completion',
    async (type, mime, bytes) => {
      if (type === AssetType.VIDEO) {
        await failPendingVideoJobsForTest();
      }
      const original = await createAndUpload(type, mime, bytes);
      await completeAssetFile(adminCookie, original.asset.id, original.file.id).expect(200);
      if (type === AssetType.VIDEO) {
        mediaConvertJobStatuses.set(`job-${original.file.id}`, JobStatus.COMPLETE);
        await app.get(MediaConvertStatusService).run();
        await expect(
          prisma.assetFile.findUniqueOrThrow({ where: { id: original.file.id } }),
        ).resolves.toMatchObject({ status: AssetFileStatus.READY });
      }
      const oldKey = `assets/${original.asset.id}/${original.file.id}/original`;

      const replacementResponse = await postAssetFile(adminCookie, original.asset.id, {
        filename: `replacement.${type.toLowerCase()}`,
        mimeType: mime,
        sizeBytes: bytes.length,
      }).expect(201);
      const replacement = replacementResponse.body as CreatedAssetResponse;
      expect(replacement.asset.id).toBe(original.asset.id);
      expect(replacement.file.status).toBe(AssetFileStatus.UPLOADING);
      expect(Object.keys(replacement).sort()).toEqual(['asset', 'file', 'upload']);
      expect(replacement.file.id).not.toBe(original.file.id);
      createdAssetIds.push(replacement.asset.id);

      getTestStorageService(app).simulateUpload(
        `assets/${replacement.asset.id}/${replacement.file.id}/original`,
        { bytes, contentType: mime },
      );
      expect((await getAsset(adminCookie, original.asset.id).expect(200)).body.file.id).toBe(
        original.file.id,
      );
      const storage = getTestStorageService(app);
      const downloadsBeforeAccess = storage.downloadRequests.length;
      const originalAccess = await getAssetAccess(adminCookie, original.asset.id).expect(200);
      if (type === AssetType.VIDEO) {
        expect(originalAccess.body.url).toBe(
          `${mediaPlayback.baseUrl}/media/${original.asset.id}/${original.file.id}/hls/index.m3u8`,
        );
        expect(storage.downloadRequests).toHaveLength(downloadsBeforeAccess);
      } else {
        expect(storage.downloadRequests.at(-1)?.key).toBe(oldKey);
      }

      await completeAssetFile(adminCookie, replacement.asset.id, replacement.file.id).expect(200);
      if (type === AssetType.VIDEO) {
        mediaConvertJobStatuses.set(`job-${replacement.file.id}`, JobStatus.COMPLETE);
        await app.get(MediaConvertStatusService).run();
        await expect(
          prisma.assetFile.findUniqueOrThrow({ where: { id: replacement.file.id } }),
        ).resolves.toMatchObject({
          status: AssetFileStatus.READY,
          playbackKey: `assets/${replacement.asset.id}/${replacement.file.id}/hls/index.m3u8`,
        });
      }
      await expect(
        prisma.assetFile.findUnique({ where: { id: original.file.id } }),
      ).resolves.toBeNull();
      const detail = await getAsset(adminCookie, original.asset.id).expect(200);
      expect(detail.body.file).toMatchObject({
        id: replacement.file.id,
        status: AssetFileStatus.READY,
      });
      const queueRows = await prisma.$queryRaw<Array<{ object_key: string; is_prefix: boolean }>>`
      SELECT "object_key", "is_prefix" FROM "storage_cleanup_queue"
      WHERE "object_key" = ${`assets/${original.asset.id}/${original.file.id}/`}
    `;
      expect(queueRows).toEqual([
        { object_key: `assets/${original.asset.id}/${original.file.id}/`, is_prefix: true },
      ]);
      const replacementAccess = await getAssetAccess(adminCookie, original.asset.id).expect(200);
      if (type === AssetType.VIDEO) {
        expect(replacementAccess.body.url).toBe(
          `${mediaPlayback.baseUrl}/media/${replacement.asset.id}/${replacement.file.id}/hls/index.m3u8`,
        );
      } else {
        expect(storage.downloadRequests.at(-1)?.key).toBe(
          `assets/${replacement.asset.id}/${replacement.file.id}/original`,
        );
      }
    },
  );

  it('keeps the old READY file and its storage prefix when a replacement fails verification', async () => {
    const original = await createAndUpload(AssetType.IMAGE, 'image/png', PNG_BYTES);
    await completeAssetFile(adminCookie, original.asset.id, original.file.id).expect(200);
    const replacementResponse = await postAssetFile(adminCookie, original.asset.id, {
      filename: 'bad.png',
      mimeType: 'image/png',
      sizeBytes: PNG_BYTES.length,
    }).expect(201);
    const replacement = replacementResponse.body as CreatedAssetResponse;
    getTestStorageService(app).simulateUpload(
      `assets/${replacement.asset.id}/${replacement.file.id}/original`,
      { bytes: Buffer.from('not a valid PNG!', 'ascii'), contentType: 'image/png' },
    );

    const completed = await completeAssetFile(
      adminCookie,
      replacement.asset.id,
      replacement.file.id,
    ).expect(200);
    expect(completed.body).toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'CONTENT_NOT_RECOGNIZED',
    });
    await expect(
      prisma.assetFile.findUnique({ where: { id: original.file.id } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.READY });
    expect((await getAsset(adminCookie, original.asset.id).expect(200)).body.file.id).toBe(
      original.file.id,
    );
    const storage = getTestStorageService(app);
    await getAssetAccess(adminCookie, original.asset.id).expect(200);
    expect(storage.downloadRequests.at(-1)?.key).toBe(
      `assets/${original.asset.id}/${original.file.id}/original`,
    );
    await expect(
      prisma.storageCleanupQueue.findMany({
        where: { objectKey: `assets/${original.asset.id}/${original.file.id}/` },
      }),
    ).resolves.toEqual([]);
  });

  it.each([AssetFileStatus.UPLOADED, AssetFileStatus.PROCESSING])(
    'does not replace or delete rows while an existing file is %s',
    async (status) => {
      const assetId = await createDatabaseAsset();
      const ready = await createDatabaseFile(assetId, AssetFileStatus.READY);
      const inFlight = await createDatabaseFile(assetId, status);
      const beforeCount = await prisma.assetFile.count({ where: { assetId } });

      const response = await postAssetFile(adminCookie, assetId, {
        filename: 'replacement.png',
        mimeType: 'image/png',
        sizeBytes: 16,
      }).expect(409);
      expect(response.body.code).toBe('REPLACEMENT_IN_PROGRESS');
      expect(await prisma.assetFile.count({ where: { assetId } })).toBe(beforeCount);
      await expect(
        prisma.assetFile.findMany({ where: { assetId }, orderBy: { id: 'asc' } }),
      ).resolves.toHaveLength(2);
      await expect(prisma.assetFile.findUnique({ where: { id: ready.id } })).resolves.toMatchObject(
        { status: AssetFileStatus.READY },
      );
      await expect(
        prisma.assetFile.findUnique({ where: { id: inFlight.id } }),
      ).resolves.toMatchObject({ status });
      await expect(
        prisma.storageCleanupQueue.findMany({
          where: { objectKey: { startsWith: `assets/${assetId}/` } },
        }),
      ).resolves.toEqual([]);
    },
  );

  it.each([AssetFileStatus.UPLOADING, AssetFileStatus.FAILED])(
    'supersedes an older %s attempt and makes its completion ID unavailable',
    async (status) => {
      const assetId = await createDatabaseAsset();
      await createDatabaseFile(assetId, AssetFileStatus.READY);
      const oldAttempt = await createDatabaseFile(assetId, status);

      const response = await postAssetFile(adminCookie, assetId, {
        filename: 'new.png',
        mimeType: 'image/png',
        sizeBytes: 16,
      }).expect(201);
      createdAssetIds.push(assetId);

      await expect(
        prisma.assetFile.findUnique({ where: { id: oldAttempt.id } }),
      ).resolves.toBeNull();
      await expect(
        prisma.assetFile.count({
          where: { assetId, status: { not: AssetFileStatus.READY } },
        }),
      ).resolves.toBe(1);
      await completeAssetFile(adminCookie, assetId, oldAttempt.id).expect(404);
      const queueRows = await prisma.$queryRaw<Array<{ object_key: string; is_prefix: boolean }>>`
        SELECT "object_key", "is_prefix" FROM "storage_cleanup_queue"
        WHERE "object_key" = ${`assets/${assetId}/${oldAttempt.id}/`}
      `;
      expect(queueRows).toEqual([
        { object_key: `assets/${assetId}/${oldAttempt.id}/`, is_prefix: true },
      ]);
      expect(response.body.file.status).toBe(AssetFileStatus.UPLOADING);
    },
  );

  it.each([AssetFileStatus.FAILED, AssetFileStatus.UPLOADING])(
    'retries an asset with no READY file after an older %s attempt',
    async (oldStatus) => {
      const assetId = await createDatabaseAsset();
      await createDatabaseFile(assetId, oldStatus);
      const response = await postAssetFile(adminCookie, assetId, {
        filename: 'retry.png',
        mimeType: 'image/png',
        sizeBytes: PNG_BYTES.length,
      }).expect(201);
      const created = response.body as CreatedAssetResponse;
      createdAssetIds.push(assetId);
      getTestStorageService(app).simulateUpload(`assets/${assetId}/${created.file.id}/original`, {
        bytes: PNG_BYTES,
        contentType: 'image/png',
      });
      await completeAssetFile(adminCookie, assetId, created.file.id).expect(200);

      const list = await getAssets(adminCookie).expect(200);
      expect(list.body.items.some((item: { id: string }) => item.id === assetId)).toBe(true);
    },
  );

  it('serializes concurrent replacement requests and supersedes the first attempt', async () => {
    const assetId = await createDatabaseAsset();
    const ready = await createDatabaseFile(assetId, AssetFileStatus.READY);
    const body = { filename: 'concurrent.png', mimeType: 'image/png', sizeBytes: 16 };
    const responses = await Promise.all([
      postAssetFile(adminCookie, assetId, body),
      postAssetFile(adminCookie, assetId, body),
    ]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    createdAssetIds.push(assetId);
    const fileRows = await prisma.assetFile.findMany({ where: { assetId } });
    expect(fileRows.filter((file) => file.status !== AssetFileStatus.READY)).toHaveLength(1);
    expect(fileRows.find((file) => file.status === AssetFileStatus.READY)?.id).toBe(ready.id);
    const attempts = responses.map((response) => response.body.file.id as string);
    const surviving = fileRows.find((file) => file.status !== AssetFileStatus.READY);
    expect(surviving).toMatchObject({ status: AssetFileStatus.UPLOADING });
    const queuedAttempts = attempts.filter((id) => id !== surviving?.id);
    expect(queuedAttempts).toHaveLength(1);
    const cleanupRows = await prisma.$queryRaw<
      Array<{ object_key: string; is_prefix: boolean }>
    >`SELECT "object_key", "is_prefix" FROM "storage_cleanup_queue"
      WHERE "object_key" LIKE ${`assets/${assetId}/%`}`;
    expect(cleanupRows).toEqual([
      { object_key: `assets/${assetId}/${queuedAttempts[0]}/`, is_prefix: true },
    ]);
  });

  it('validates replacement metadata and asset IDs, and allows archived assets', async () => {
    const assetId = await createDatabaseAsset();
    const base = { filename: 'replace.png', mimeType: 'image/png', sizeBytes: 16 };
    const wrongMime = await postAssetFile(adminCookie, assetId, {
      ...base,
      mimeType: 'application/pdf',
    }).expect(400);
    expect(wrongMime.body.code).toBe('MIME_NOT_ALLOWED');
    const tooLarge = await postAssetFile(adminCookie, assetId, {
      ...base,
      sizeBytes: limits.image + 1,
    }).expect(400);
    expect(tooLarge.body.code).toBe('FILE_TOO_LARGE');
    for (const sizeBytes of [0, -1, 1.5]) {
      await postAssetFile(adminCookie, assetId, { ...base, sizeBytes }).expect(400);
    }
    for (const filename of ['', '   ']) {
      await postAssetFile(adminCookie, assetId, { ...base, filename }).expect(400);
    }
    await postAssetFile(adminCookie, assetId, { ...base, unexpected: true }).expect(400);
    await postAssetFile(adminCookie, assetId, {
      ...base,
      filename: ' clean\u0000\nname.png ',
    })
      .expect(201)
      .expect(({ body }) => {
        expect(body.file.originalFilename).toBe('cleanname.png');
        createdAssetIds.push(assetId);
      });
    await postAssetFile(adminCookie, randomUUID(), base).expect(404);
    await postAssetFile(adminCookie, 'invalid-id', base).expect(400);

    const archivedId = await createDatabaseAsset(AssetType.IMAGE, {
      status: ContentStatus.ARCHIVED,
    });
    await postAssetFile(adminCookie, archivedId, base).expect(201);
  });

  it('requires asset.write permission for replacement uploads', async () => {
    const assetId = await createDatabaseAsset();
    const body = { filename: 'replace.png', mimeType: 'image/png', sizeBytes: 16 };
    await postAssetFile(undefined, assetId, body).expect(401);
    await postAssetFile(teacherCookie, assetId, body).expect(403);
    await postAssetFile(studentCookie, assetId, body).expect(403);
    await postAssetFile(schoolStaffCookie, assetId, body).expect(403);
  });

  it('keeps lesson block references and where-used data unchanged after replacement', async () => {
    const assetId = await createDatabaseAsset();
    const course = await createDatabaseCourse(`Replacement ${randomUUID()}`);
    const module = await createDatabaseModule(course.id, 'Replacement module');
    const lesson = await createDatabaseLesson(course.id, module.id, 'Replacement lesson');
    await prisma.lessonBlock.create({
      data: {
        lessonId: lesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId,
        position: 1,
      },
    });
    const before = (await getAsset(adminCookie, assetId).expect(200)).body.usedIn;
    const response = await postAssetFile(adminCookie, assetId, {
      filename: 'replacement.png',
      mimeType: 'image/png',
      sizeBytes: PNG_BYTES.length,
    }).expect(201);
    createdAssetIds.push(assetId);
    getTestStorageService(app).simulateUpload(
      `assets/${assetId}/${response.body.file.id}/original`,
      { bytes: PNG_BYTES, contentType: 'image/png' },
    );
    await completeAssetFile(adminCookie, assetId, response.body.file.id).expect(200);

    await expect(
      prisma.lessonBlock.findFirst({ where: { lessonId: lesson.id } }),
    ).resolves.toMatchObject({
      assetId,
    });
    expect((await getAsset(adminCookie, assetId).expect(200)).body.usedIn).toEqual(before);
  });

  it('lists assets with and without READY files and applies file, status, type, and search filters', async () => {
    const marker = `library-${randomUUID()}`;
    const readyImageId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} 100%_match`,
    });
    const readyImageFile = await createDatabaseFile(readyImageId, AssetFileStatus.READY);
    await createDatabaseFile(readyImageId, AssetFileStatus.UPLOADING);
    await createDatabaseFile(readyImageId, AssetFileStatus.FAILED, 'image/png', {
      lastError: 'PROCESSING_FAILED',
    });

    const readyPdfId = await createDatabaseAsset(AssetType.PDF, { title: `${marker} PDF` });
    await createDatabaseFile(readyPdfId, AssetFileStatus.READY, 'application/pdf');

    const otherStatuses = [
      AssetFileStatus.FAILED,
      AssetFileStatus.UPLOADING,
      AssetFileStatus.UPLOADED,
      AssetFileStatus.PROCESSING,
    ];
    const otherAssetIds = new Map<AssetFileStatus, string>();
    for (const status of otherStatuses) {
      const hiddenId = await createDatabaseAsset(AssetType.IMAGE, {
        title: `${marker} ${status}`,
      });
      otherAssetIds.set(status, hiddenId);
      await createDatabaseFile(
        hiddenId,
        status,
        'image/png',
        status === AssetFileStatus.FAILED ? { lastError: 'PROCESSING_FAILED' } : {},
      );
    }
    const noFileAssetId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} no file`,
    });

    const archivedId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} archived`,
      status: ContentStatus.ARCHIVED,
    });
    await createDatabaseFile(archivedId, AssetFileStatus.READY);
    const decoyId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} 100XXmatch`,
    });
    await createDatabaseFile(decoyId, AssetFileStatus.READY);
    const percentDecoyId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} 100%Xmatch`,
    });
    await createDatabaseFile(percentDecoyId, AssetFileStatus.READY);
    const underscoreDecoyId = await createDatabaseAsset(AssetType.IMAGE, {
      title: `${marker} 100X_match`,
    });
    await createDatabaseFile(underscoreDecoyId, AssetFileStatus.READY);

    const defaultList = await getAssets(adminCookie, { search: marker }).expect(200);
    expect(defaultList.body.items.map((item: { id: string }) => item.id)).toContain(readyImageId);
    expect(defaultList.body.items.map((item: { id: string }) => item.id)).toContain(readyPdfId);
    expect(defaultList.body.items.map((item: { id: string }) => item.id)).not.toContain(archivedId);
    for (const assetId of [...otherAssetIds.values(), noFileAssetId]) {
      expect(defaultList.body.items.map((item: { id: string }) => item.id)).toContain(assetId);
    }
    for (const item of defaultList.body.items) {
      expect(Object.keys(item).sort()).toEqual(
        ['id', 'type', 'title', 'status', 'createdAt', 'updatedAt', 'file'].sort(),
      );
      if (item.file) {
        expect(Object.keys(item.file).sort()).toEqual(
          ['id', 'status', 'lastError', 'mimeType', 'sizeBytes', 'originalFilename'].sort(),
        );
      }
    }
    const readyItem = defaultList.body.items.find(
      (item: { id: string }) => item.id === readyImageId,
    );
    expect(readyItem.file).toMatchObject({
      status: AssetFileStatus.READY,
      mimeType: 'image/png',
      sizeBytes: 16,
      originalFilename: 'direct-test.png',
    });
    expect(readyItem.file.id).toBe(readyImageFile.id);
    expect(readyItem.file.lastError).toBeNull();
    expect(
      defaultList.body.items.find((item: { id: string }) => item.id === noFileAssetId).file,
    ).toBeNull();
    const failedFilter = await getAssets(adminCookie, {
      search: marker,
      fileStatus: AssetFileStatus.FAILED,
    }).expect(200);
    const failedIds = failedFilter.body.items.map((item: { id: string }) => item.id);
    expect(failedIds).toHaveLength(2);
    expect(failedIds).toEqual(
      expect.arrayContaining([otherAssetIds.get(AssetFileStatus.FAILED), readyImageId]),
    );
    const failedOnlyItem = failedFilter.body.items.find(
      (item: { id: string }) => item.id === otherAssetIds.get(AssetFileStatus.FAILED),
    );
    expect(failedOnlyItem.file).toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'PROCESSING_FAILED',
    });
    expect(
      failedFilter.body.items.find((item: { id: string }) => item.id === readyImageId).file.status,
    ).toBe(AssetFileStatus.READY);
    const uploadingFilter = await getAssets(adminCookie, {
      search: marker,
      fileStatus: AssetFileStatus.UPLOADING,
    }).expect(200);
    expect(uploadingFilter.body.items.map((item: { id: string }) => item.id)).toContain(
      readyImageId,
    );
    expect(
      uploadingFilter.body.items.find((item: { id: string }) => item.id === readyImageId).file
        .status,
    ).toBe(AssetFileStatus.READY);
    for (const status of [AssetFileStatus.UPLOADED, AssetFileStatus.PROCESSING]) {
      const filtered = await getAssets(adminCookie, { search: marker, fileStatus: status }).expect(
        200,
      );
      expect(filtered.body.items.map((item: { id: string }) => item.id)).toEqual([
        otherAssetIds.get(status),
      ]);
    }
    await getAssets(adminCookie, { search: marker, fileStatus: 'junk' }).expect(400);

    const readyFilter = await getAssets(adminCookie, {
      search: marker,
      fileStatus: AssetFileStatus.READY,
    }).expect(200);
    expect(readyFilter.body.items.map((item: { id: string }) => item.id)).toContain(readyImageId);
    expect(readyFilter.body.items.map((item: { id: string }) => item.id)).not.toContain(
      noFileAssetId,
    );
    expect(defaultList.body.page).toBe(1);
    expect(defaultList.body.limit).toBe(20);

    const literalSearch = await getAssets(adminCookie, {
      search: `${marker} 100%_`,
    }).expect(200);
    expect(literalSearch.body.items.map((item: { id: string }) => item.id)).toEqual([readyImageId]);
    const percentSearch = await getAssets(adminCookie, { search: `${marker} 100%` }).expect(200);
    expect(percentSearch.body.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [readyImageId, percentDecoyId].sort(),
    );
    const underscoreSearch = await getAssets(adminCookie, { search: '_match' }).expect(200);
    expect(underscoreSearch.body.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [readyImageId, underscoreDecoyId].sort(),
    );

    const typeFilter = await getAssets(adminCookie, {
      search: marker,
      type: AssetType.PDF,
    }).expect(200);
    expect(typeFilter.body.items.map((item: { id: string }) => item.id)).toEqual([readyPdfId]);

    const archivedList = await getAssets(adminCookie, {
      search: marker,
      status: ContentStatus.ARCHIVED,
    }).expect(200);
    expect(archivedList.body.items.map((item: { id: string }) => item.id)).toEqual([archivedId]);
    const combinedFilters = await getAssets(adminCookie, {
      search: marker,
      status: ContentStatus.ARCHIVED,
      type: AssetType.IMAGE,
    }).expect(200);
    expect(combinedFilters.body.total).toBe(1);
    expect(combinedFilters.body.items.map((item: { id: string }) => item.id)).toEqual([archivedId]);
    const trimmedSearch = await getAssets(adminCookie, { search: `  ${marker} PDF  ` }).expect(200);
    expect(trimmedSearch.body.items.map((item: { id: string }) => item.id)).toEqual([readyPdfId]);

    const caseInsensitiveSearch = await getAssets(adminCookie, {
      search: `${marker.toUpperCase()} PDF`,
    }).expect(200);
    expect(caseInsensitiveSearch.body.items.map((item: { id: string }) => item.id)).toEqual([
      readyPdfId,
    ]);
  });

  it('validates list filters and paginates with stable createdAt/id ordering', async () => {
    const marker = `page-${randomUUID()}`;
    const timestamp = new Date('2026-01-01T00:00:00.000Z');
    const ids: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const assetId = await createDatabaseAsset(AssetType.IMAGE, {
        title: `${marker} ${index}`,
        createdAt: timestamp,
      });
      ids.push(assetId);
      await createDatabaseFile(assetId, AssetFileStatus.READY);
    }

    const firstPage = await getAssets(adminCookie, { search: marker, limit: 2 }).expect(200);
    expect(firstPage.body.page).toBe(1);
    expect(firstPage.body.limit).toBe(2);
    expect(firstPage.body.total).toBe(4);
    expect(firstPage.body.items.map((item: { id: string }) => item.id)).toEqual(
      [...ids].sort().reverse().slice(0, 2),
    );
    const secondPage = await getAssets(adminCookie, { search: marker, page: 2, limit: 2 }).expect(
      200,
    );
    expect(secondPage.body.items.map((item: { id: string }) => item.id)).toEqual(
      [...ids].sort().reverse().slice(2),
    );
    const pastLastPage = await getAssets(adminCookie, {
      search: marker,
      page: 3,
      limit: 2,
    }).expect(200);
    expect(pastLastPage.body).toMatchObject({ items: [], total: 4, page: 3, limit: 2 });
    await getAssets(adminCookie, { search: marker, limit: 100 }).expect(200);

    await getAssets(adminCookie, { search: marker, status: ContentStatus.DRAFT }).expect(400);
    await getAssets(adminCookie, { search: marker, status: 'junk' }).expect(400);
    await getAssets(adminCookie, { search: marker, type: 'junk' }).expect(400);
    await getAssets(adminCookie, { search: marker, searchExtra: 'unknown' }).expect(400);
    await getAssets(adminCookie, { search: 'x'.repeat(101) }).expect(400);
    await getAssets(adminCookie, { limit: 101 }).expect(400);

    const dateMarker = `date-order-${randomUUID()}`;
    const olderAssetId = await createDatabaseAsset(AssetType.IMAGE, {
      title: dateMarker,
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    });
    const newerAssetId = await createDatabaseAsset(AssetType.IMAGE, {
      title: dateMarker,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await createDatabaseFile(olderAssetId, AssetFileStatus.READY);
    await createDatabaseFile(newerAssetId, AssetFileStatus.READY);
    const dateOrdered = await getAssets(adminCookie, { search: dateMarker }).expect(200);
    expect(dateOrdered.body.items.map((item: { id: string }) => item.id)).toEqual([
      newerAssetId,
      olderAssetId,
    ]);
  });

  it('allows asset.read for list, detail, and file state, but reserves writes and preview for admins', async () => {
    const assetId = await createDatabaseAsset();
    const file = await createDatabaseFile(assetId, AssetFileStatus.READY);

    await getAssets(undefined).expect(401);
    await getAssets(teacherCookie).expect(200);
    await getAssets(studentCookie).expect(403);
    await getAssets(schoolStaffCookie).expect(200);

    await getAsset(undefined, randomUUID()).expect(401);
    await getAsset(teacherCookie, assetId).expect(200);
    await getAsset(studentCookie, randomUUID()).expect(403);
    await getAsset(schoolStaffCookie, assetId).expect(200);

    await getAssetFile(teacherCookie, assetId, file.id).expect(200);
    await getAssetAccess(teacherCookie, assetId).expect(403);
    await postAsset(teacherCookie, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(403);
  });

  it('returns the current file state for READY, failed, replacement, empty, and archived assets', async () => {
    const readyAssetId = await createDatabaseAsset();
    const readyFile = await createDatabaseFile(readyAssetId, AssetFileStatus.READY);
    const failedAssetId = await createDatabaseAsset();
    const failedFile = await createDatabaseFile(
      failedAssetId,
      AssetFileStatus.FAILED,
      'image/png',
      {
        lastError: 'PROCESSING_FAILED',
      },
    );
    const replacementAssetId = await createDatabaseAsset();
    const replacementReady = await createDatabaseFile(replacementAssetId, AssetFileStatus.READY);
    await createDatabaseFile(replacementAssetId, AssetFileStatus.UPLOADING);
    const emptyAssetId = await createDatabaseAsset();
    const archivedAssetId = await createDatabaseAsset(AssetType.IMAGE, {
      status: ContentStatus.ARCHIVED,
    });

    const readyResponse = await getAsset(adminCookie, readyAssetId).expect(200);
    expect(readyResponse.body.file).toMatchObject({
      id: readyFile.id,
      status: AssetFileStatus.READY,
    });
    const failedResponse = await getAsset(adminCookie, failedAssetId).expect(200);
    expect(failedResponse.body.file).toMatchObject({
      id: failedFile.id,
      status: AssetFileStatus.FAILED,
      lastError: 'PROCESSING_FAILED',
    });
    const replacementResponse = await getAsset(adminCookie, replacementAssetId).expect(200);
    expect(replacementResponse.body.file).toMatchObject({
      id: replacementReady.id,
      status: AssetFileStatus.READY,
    });
    expect(
      await getAsset(adminCookie, emptyAssetId)
        .expect(200)
        .then((res) => res.body.file),
    ).toBeNull();
    expect((await getAsset(adminCookie, archivedAssetId).expect(200)).body.status).toBe(
      ContentStatus.ARCHIVED,
    );

    const detail = readyResponse.body;
    expect(Object.keys(detail).sort()).toEqual(
      ['id', 'type', 'title', 'status', 'createdAt', 'updatedAt', 'file', 'usedIn'].sort(),
    );
    expect(Object.keys(detail.file).sort()).toEqual(
      [
        'id',
        'assetId',
        'status',
        'originalFilename',
        'mimeType',
        'sizeBytes',
        'lastError',
        'createdAt',
        'updatedAt',
      ].sort(),
    );
    expect(JSON.stringify(detail)).not.toMatch(
      /storageKey|playbackKey|uploadId|processingJobId|storage_key|playback_key|upload_id|processing_job_id/i,
    );
    await getAsset(adminCookie, '550e8400-e29b-41d4-a716-446655440099').expect(404);
    await getAsset(adminCookie, 'invalid-id').expect(400);
  });

  it('lists distinct asset usage across top-level and nested blocks, ordered with a capped total', async () => {
    const assetId = await createDatabaseAsset();
    const alphaCourse = await createDatabaseCourse(`A ${randomUUID()}`);
    const alphaFirstModule = await createDatabaseModule(alphaCourse.id, 'First module', 1);
    const alphaSecondModule = await createDatabaseModule(alphaCourse.id, 'Second module', 2);
    const firstLesson = await createDatabaseLesson(
      alphaCourse.id,
      alphaFirstModule.id,
      'First lesson',
      1,
      ContentStatus.ARCHIVED,
    );
    const secondLesson = await createDatabaseLesson(
      alphaCourse.id,
      alphaSecondModule.id,
      'Second lesson',
    );
    const betaCourse = await createDatabaseCourse(`B ${randomUUID()}`);
    const betaModule = await createDatabaseModule(betaCourse.id, 'Beta module');
    const thirdLesson = await createDatabaseLesson(betaCourse.id, betaModule.id, 'Third lesson');

    await prisma.lessonBlock.create({
      data: {
        lessonId: firstLesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId,
        position: 1,
      },
    });
    const twoColumnBlock = await prisma.lessonBlock.create({
      data: {
        lessonId: firstLesson.id,
        type: BlockType.TWO_COLUMN,
        content: {},
        position: 2,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: firstLesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId,
        parentBlockId: twoColumnBlock.id,
        columnIndex: 0,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: secondLesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId,
        position: 1,
      },
    });
    await prisma.lessonBlock.create({
      data: {
        lessonId: thirdLesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId,
        position: 1,
      },
    });

    const usage = (await getAsset(adminCookie, assetId).expect(200)).body.usedIn;
    expect(usage.total).toBe(3);
    expect(usage.items.map((item: { lessonId: string }) => item.lessonId)).toEqual([
      firstLesson.id,
      secondLesson.id,
      thirdLesson.id,
    ]);
    expect(usage.items[0]).toMatchObject({
      lessonId: firstLesson.id,
      lessonTitle: 'First lesson',
      lessonStatus: ContentStatus.ARCHIVED,
      moduleId: alphaFirstModule.id,
      moduleTitle: alphaFirstModule.title,
      courseId: alphaCourse.id,
      courseTitle: alphaCourse.title,
    });
    expect(usage.items).toHaveLength(3);

    const cappedAssetId = await createDatabaseAsset();
    const capCourse = await createDatabaseCourse(`Cap ${randomUUID()}`);
    const capModule = await createDatabaseModule(capCourse.id, 'Cap module');
    const manyLessons = Array.from({ length: 51 }, (_, index) => ({
      id: randomUUID().toLowerCase(),
      moduleId: capModule.id,
      courseId: capCourse.id,
      title: `Lesson ${index + 1}`,
      position: index + 1,
      status: ContentStatus.DRAFT,
    }));
    await prisma.lesson.createMany({ data: manyLessons });
    createdLessonIds.push(...manyLessons.map((lesson) => lesson.id));
    await prisma.lessonBlock.createMany({
      data: manyLessons.map((lesson) => ({
        lessonId: lesson.id,
        type: BlockType.IMAGE,
        content: {},
        assetId: cappedAssetId,
        position: 1,
      })),
    });
    const cappedUsage = (await getAsset(adminCookie, cappedAssetId).expect(200)).body.usedIn;
    expect(cappedUsage.total).toBe(51);
    expect(cappedUsage.items).toHaveLength(50);

    const unusedAssetId = await createDatabaseAsset();
    expect((await getAsset(adminCookie, unusedAssetId).expect(200)).body.usedIn).toEqual({
      total: 0,
      items: [],
    });
  });

  it('returns file state and rejects foreign, unknown, and invalid IDs', async () => {
    const first = trackCreated(
      await postAsset(adminCookie, standardBody(AssetType.IMAGE, 'image/jpeg')).expect(201),
    );
    const second = trackCreated(
      await postAsset(adminCookie, standardBody(AssetType.PDF, 'application/pdf')).expect(201),
    );

    const response = await getAssetFile(adminCookie, first.asset.id, first.file.id).expect(200);
    expect(Object.keys(response.body).sort()).toEqual(
      [
        'id',
        'assetId',
        'status',
        'originalFilename',
        'mimeType',
        'sizeBytes',
        'lastError',
        'createdAt',
        'updatedAt',
      ].sort(),
    );
    expect(response.body).toMatchObject({
      id: first.file.id,
      assetId: first.asset.id,
      status: AssetFileStatus.UPLOADING,
      originalFilename: 'original.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 16,
      lastError: null,
    });
    expect(typeof response.body.sizeBytes).toBe('number');

    await getAssetFile(adminCookie, second.asset.id, first.file.id).expect(404);
    await getAssetFile(adminCookie, '550e8400-e29b-41d4-a716-446655440099', first.file.id).expect(
      404,
    );
    await getAssetFile(adminCookie, first.asset.id, '550e8400-e29b-41d4-a716-446655440099').expect(
      404,
    );
    await getAssetFile(adminCookie, 'invalid-id', first.file.id).expect(400);
    await getAssetFile(adminCookie, first.asset.id, 'invalid-id').expect(400);
    await getAssetFile(teacherCookie, first.asset.id, first.file.id).expect(200);
    await getAssetFile(studentCookie, first.asset.id, first.file.id).expect(403);
    await getAssetFile(schoolStaffCookie, first.asset.id, first.file.id).expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/assets/${first.asset.id}/files/${first.file.id}`)
      .expect(401);
  });

  it.each([
    [AssetType.IMAGE, 'image/jpeg', JPEG_BYTES, null],
    [AssetType.PDF, 'application/pdf', PDF_BYTES, null],
    [AssetType.VIDEO, 'video/mp4', MP4_BYTES, true],
  ] as const)(
    'completes a valid %s upload and is idempotent',
    async (type, mimeType, bytes, video) => {
      const created = await createAndUpload(type, mimeType, bytes, {
        contentType: `${mimeType}; charset=binary`,
      });

      const completed = await completeAssetFile(
        adminCookie,
        created.asset.id,
        created.file.id,
      ).expect(200);
      const expectedStatus = video ? AssetFileStatus.PROCESSING : AssetFileStatus.READY;
      expect(completed.body).toMatchObject({
        id: created.file.id,
        assetId: created.asset.id,
        status: expectedStatus,
        sizeBytes: bytes.length,
        mimeType,
        lastError: null,
      });
      expect(completed.body.playbackKey).toBeUndefined();

      const databaseFile = await prisma.assetFile.findUniqueOrThrow({
        where: { id: created.file.id },
      });
      expect(databaseFile.status).toBe(expectedStatus);
      expect(databaseFile.sizeBytes).toBe(BigInt(bytes.length));
      expect(databaseFile.mimeType).toBe(mimeType);
      if (video) {
        expect(databaseFile.processingJobId).toBe(`job-${created.file.id}`);
        expect(submittedMediaConvertJobs.get(created.file.id)).toMatchObject({
          ClientRequestToken: created.file.id,
          UserMetadata: { assetFileId: created.file.id },
          Role: 'arn:aws:iam::000000000000:role/mediaconvert-test',
        });
      } else {
        expect(databaseFile.playbackKey).toBeNull();
      }

      const repeated = await completeAssetFile(
        adminCookie,
        created.asset.id,
        created.file.id,
      ).expect(200);
      expect(repeated.body).toEqual(completed.body);
      expect(await prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } })).toEqual(
        databaseFile,
      );
      if (video) {
        await prisma.assetFile.update({
          where: { id: created.file.id },
          data: { status: AssetFileStatus.FAILED, lastError: 'TEST_CLEANUP' },
        });
      }
    },
  );

  it('returns retryable UPLOAD_NOT_COMPLETE before upload, then completes after upload', async () => {
    const response = await postAsset(adminCookie, {
      ...standardBody(AssetType.IMAGE, 'image/png'),
      sizeBytes: PNG_BYTES.length,
    }).expect(201);
    const created = trackCreated(response);

    const early = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      409,
    );
    expect(early.body.code).toBe('UPLOAD_NOT_COMPLETE');
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.UPLOADING });

    getTestStorageService(app).simulateUpload(
      `assets/${created.asset.id}/${created.file.id}/original`,
      { bytes: PNG_BYTES, contentType: 'image/png' },
    );
    const retried = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      200,
    );
    expect(retried.body.status).toBe(AssetFileStatus.READY);
  });

  it('marks a size mismatch FAILED and returns the same FAILED state on retry', async () => {
    const created = await createAndUpload(AssetType.IMAGE, 'image/png', PNG_BYTES, {
      sizeBytes: PNG_BYTES.length + 1,
    });
    const failed = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      200,
    );
    expect(failed.body).toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'SIZE_MISMATCH',
    });

    const repeated = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      200,
    );
    expect(repeated.body).toEqual(failed.body);
  });

  it('marks a content-type mismatch FAILED before checking file bytes', async () => {
    const created = await createAndUpload(AssetType.IMAGE, 'image/png', PNG_BYTES, {
      contentType: 'image/jpeg',
    });
    const response = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      200,
    );

    expect(response.body).toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'TYPE_MISMATCH',
    });
  });

  it.each([
    [AssetType.IMAGE, 'image/jpeg', PNG_BYTES],
    [AssetType.PDF, 'application/pdf', Buffer.from('this is plain text data', 'ascii')],
    [AssetType.VIDEO, 'video/mp4', Buffer.from('0000ftypheic0000', 'ascii')],
    [AssetType.VIDEO, 'video/mp4', Buffer.from('0000ftypqt  0000', 'ascii')],
  ] as const)(
    'rejects unrecognized bytes for %s with a safe error code',
    async (type, mime, bytes) => {
      const created = await createAndUpload(type, mime, bytes);
      const response = await completeAssetFile(
        adminCookie,
        created.asset.id,
        created.file.id,
      ).expect(200);

      expect(response.body).toMatchObject({
        status: AssetFileStatus.FAILED,
        lastError: 'CONTENT_NOT_RECOGNIZED',
      });
      expect(JSON.stringify(response.body)).not.toContain('AWS');
    },
  );

  it('marks processor failures FAILED without returning or storing internal error text', async () => {
    const created = await createAndUpload(AssetType.IMAGE, 'image/jpeg', JPEG_BYTES);
    const processor = app.get(AssetProcessorRegistry).get(AssetType.IMAGE);
    const process = vi
      .spyOn(processor, 'process')
      .mockRejectedValueOnce(new Error('AWS internal stack and credentials'));
    const response = await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(
      200,
    );
    process.mockRestore();

    expect(response.body).toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'PROCESSING_FAILED',
    });
    expect(JSON.stringify(response.body)).not.toContain('AWS internal');
    expect(
      await prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
    ).toMatchObject({ status: AssetFileStatus.FAILED, lastError: 'PROCESSING_FAILED' });
  });

  it('marks a failed MediaConvert CreateJob attempt FAILED with a sanitized error', async () => {
    const created = await createAndUpload(AssetType.VIDEO, 'video/mp4', MP4_BYTES);
    mediaConvertCreateJobFailure = new Error('AWS internals and credentials');
    try {
      const response = await completeAssetFile(
        adminCookie,
        created.asset.id,
        created.file.id,
      ).expect(200);
      expect(response.body).toMatchObject({
        status: AssetFileStatus.FAILED,
        lastError: 'PROCESSING_FAILED',
      });
      expect(JSON.stringify(response.body)).not.toContain('credentials');
      await expect(
        prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.FAILED, lastError: 'PROCESSING_FAILED' });
    } finally {
      mediaConvertCreateJobFailure = undefined;
    }
  });

  // A timed-out or throttled CreateJob may still have created the job, so the file must not fail.
  it('keeps a video PROCESSING after a temporary CreateJob failure and resubmits it from the poller', async () => {
    await failPendingVideoJobsForTest();
    const created = await createAndUpload(AssetType.VIDEO, 'video/mp4', MP4_BYTES);
    mediaConvertCreateJobFailure = Object.assign(new Error('socket timed out'), {
      name: 'TimeoutError',
    });
    try {
      const response = await completeAssetFile(
        adminCookie,
        created.asset.id,
        created.file.id,
      ).expect(200);
      expect(response.body).toMatchObject({ status: AssetFileStatus.PROCESSING, lastError: null });
      await expect(
        prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.PROCESSING, processingJobId: null });
    } finally {
      mediaConvertCreateJobFailure = undefined;
    }

    await app.get(MediaConvertStatusService).run();

    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.PROCESSING,
      processingJobId: `job-${created.file.id}`,
    });
    expect(submittedMediaConvertJobs.get(created.file.id)).toMatchObject({
      ClientRequestToken: created.file.id,
    });
  });

  it('cancels a timed-out MediaConvert job before failing the file, even if cancel fails', async () => {
    await failPendingVideoJobsForTest();
    const states = await Promise.all(
      Array.from({ length: 2 }, async () => {
        const assetId = await createDatabaseAsset(AssetType.VIDEO);
        const file = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING, 'video/mp4');
        const jobId = `timeout-${file.id}`;
        await prisma.assetFile.update({
          where: { id: file.id },
          data: { processingJobId: jobId },
        });
        await prisma.assetFile.update({
          where: { id: file.id },
          data: { updatedAt: new Date(Date.now() - 121 * 60 * 1_000) },
        });
        return { fileId: file.id, jobId };
      }),
    );
    mediaConvertJobStatuses.set(states[0]!.jobId, JobStatus.PROGRESSING);
    mediaConvertJobStatuses.set(states[1]!.jobId, JobStatus.PROGRESSING);
    mediaConvertCancelJobFailures.add(states[1]!.jobId);

    await expect(app.get(MediaConvertStatusService).run()).resolves.toMatchObject({ failed: 2 });

    expect(cancelledMediaConvertJobs.has(states[0]!.jobId)).toBe(true);
    for (const state of states) {
      await expect(
        prisma.assetFile.findUniqueOrThrow({ where: { id: state.fileId } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.FAILED });
    }
  });

  it('polls completed video jobs to READY and replaces the previous READY file', async () => {
    await failPendingVideoJobsForTest();
    const assetId = await createDatabaseAsset(AssetType.VIDEO);
    const previous = await createDatabaseFile(assetId, AssetFileStatus.READY, 'video/mp4');
    const pending = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING, 'video/mp4');
    const jobId = `poll-${pending.id}`;
    await prisma.assetFile.update({
      where: { id: pending.id },
      data: { processingJobId: jobId },
    });
    mediaConvertJobStatuses.set(jobId, JobStatus.COMPLETE);

    const status = app.get(MediaConvertStatusService);
    await expect(status.run()).resolves.toMatchObject({ checked: 1, completed: 1 });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: pending.id } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.READY,
      playbackKey: `assets/${assetId}/${pending.id}/hls/index.m3u8`,
    });
    await expect(prisma.assetFile.findUnique({ where: { id: previous.id } })).resolves.toBeNull();
    await expect(
      prisma.storageCleanupQueue.findMany({
        where: { objectKey: `assets/${assetId}/${previous.id}/` },
      }),
    ).resolves.toHaveLength(1);

    const getJobCalls = mediaConvertSend.mock.calls.filter(
      ([command]) => command instanceof GetJobCommand,
    ).length;
    await expect(status.run()).resolves.toMatchObject({ checked: 0 });
    expect(
      mediaConvertSend.mock.calls.filter(([command]) => command instanceof GetJobCommand),
    ).toHaveLength(getJobCalls);
  });

  it('isolates poll failures, marks failed and timed-out jobs, and leaves active jobs unchanged', async () => {
    await failPendingVideoJobsForTest();
    const states = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const assetId = await createDatabaseAsset(AssetType.VIDEO);
        const file = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING, 'video/mp4');
        const jobId = `poll-${file.id}`;
        await prisma.assetFile.update({
          where: { id: file.id },
          data: { processingJobId: jobId },
        });
        return { assetId, fileId: file.id, jobId };
      }),
    );
    mediaConvertJobStatuses.set(states[0]!.jobId, JobStatus.ERROR);
    mediaConvertJobStatuses.set(states[1]!.jobId, JobStatus.SUBMITTED);
    mediaConvertJobStatuses.set(states[2]!.jobId, JobStatus.SUBMITTED);
    mediaConvertJobStatuses.set(states[3]!.jobId, JobStatus.SUBMITTED);
    mediaConvertGetJobFailures.add(states[3]!.jobId);
    mediaConvertJobStatuses.set(states[4]!.jobId, JobStatus.COMPLETE);
    mediaConvertGetJobFailures.add(states[5]!.jobId);
    await prisma.assetFile.update({
      where: { id: states[2]!.fileId },
      data: { updatedAt: new Date(Date.now() - 121 * 60 * 1_000) },
    });
    await prisma.assetFile.update({
      where: { id: states[5]!.fileId },
      data: { updatedAt: new Date(Date.now() - 121 * 60 * 1_000) },
    });

    const result = await app.get(MediaConvertStatusService).run();

    expect(result).toMatchObject({
      checked: 6,
      completed: 1,
      failed: 3,
      unchanged: 1,
      errors: 2,
    });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[0]!.fileId } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'MEDIACONVERT_JOB_FAILED',
    });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[1]!.fileId } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.PROCESSING });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[2]!.fileId } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'PROCESSING_TIMED_OUT',
    });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[3]!.fileId } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.PROCESSING });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[4]!.fileId } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.READY,
      playbackKey: `assets/${states[4]!.assetId}/${states[4]!.fileId}/hls/index.m3u8`,
    });
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: states[5]!.fileId } }),
    ).resolves.toMatchObject({
      status: AssetFileStatus.FAILED,
      lastError: 'PROCESSING_TIMED_OUT',
    });
  });
  it('does not log signed URLs from processor errors', async () => {
    const internalError = 'private error https://storage.example.test/signed?token=secret';
    const created = await createAndUpload(AssetType.IMAGE, 'image/jpeg', JPEG_BYTES);
    const processor = app.get(AssetProcessorRegistry).get(AssetType.IMAGE);
    const process = vi.spyOn(processor, 'process').mockRejectedValueOnce(new Error(internalError));
    const logger = vi.spyOn(app.get(AssetsService)['logger'], 'error');

    try {
      await completeAssetFile(adminCookie, created.asset.id, created.file.id).expect(200);
      const loggedArguments = JSON.stringify(
        logger.mock.calls.map((call) =>
          typeof call[0] === 'object' &&
          call[0] !== null &&
          'err' in call[0] &&
          call[0].err instanceof Error
            ? { ...call[0], err: serializeError(call[0].err) }
            : call[0],
        ),
      );
      expect(loggedArguments).not.toContain('https://storage.example.test/signed?token=secret');
      expect(loggedArguments).not.toContain('token=secret');
      expect(loggedArguments).toContain('https://storage.example.test/signed');
    } finally {
      process.mockRestore();
      logger.mockRestore();
    }
  });

  it('handles concurrent completion requests with one processing winner', async () => {
    const created = await createAndUpload(AssetType.IMAGE, 'image/jpeg', JPEG_BYTES);
    const processor = app.get(AssetProcessorRegistry).get(AssetType.IMAGE);
    const process = vi.spyOn(processor, 'process');
    const [first, second] = await Promise.all([
      completeAssetFile(adminCookie, created.asset.id, created.file.id),
      completeAssetFile(adminCookie, created.asset.id, created.file.id),
    ]);
    const processCallCount = process.mock.calls.length;
    process.mockRestore();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(processCallCount).toBe(1);
    await expect(
      prisma.assetFile.findUniqueOrThrow({ where: { id: created.file.id } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.READY });
  });

  it('returns 404 for foreign or unknown IDs, 400 for malformed IDs, and enforces permissions', async () => {
    const first = await createAndUpload(AssetType.IMAGE, 'image/jpeg', JPEG_BYTES);
    const second = await createAndUpload(AssetType.PDF, 'application/pdf', PDF_BYTES);

    await completeAssetFile(adminCookie, second.asset.id, first.file.id).expect(404);
    await completeAssetFile(
      adminCookie,
      '550e8400-e29b-41d4-a716-446655440099',
      first.file.id,
    ).expect(404);
    await completeAssetFile(
      adminCookie,
      first.asset.id,
      '550e8400-e29b-41d4-a716-446655440099',
    ).expect(404);
    await completeAssetFile(adminCookie, 'invalid-id', first.file.id).expect(400);
    await completeAssetFile(adminCookie, first.asset.id, 'invalid-id').expect(400);
    await completeAssetFile(undefined, first.asset.id, first.file.id).expect(401);
    await completeAssetFile(teacherCookie, first.asset.id, first.file.id).expect(403);
    await completeAssetFile(studentCookie, first.asset.id, first.file.id).expect(403);
    await completeAssetFile(schoolStaffCookie, first.asset.id, first.file.id).expect(403);
  });

  it('replaces a READY file atomically and queues exactly its old prefix for cleanup', async () => {
    const assetId = await createDatabaseAsset();
    const oldFile = await createDatabaseFile(assetId, AssetFileStatus.READY);
    const pendingFile = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING);

    const ready = await app.get(AssetsService).makeReady(pendingFile.id, {
      sizeBytes: 20,
      mimeType: 'image/png',
      playbackKey: null,
    });
    expect(ready).toMatchObject({
      id: pendingFile.id,
      status: AssetFileStatus.READY,
      sizeBytes: 20n,
      mimeType: 'image/png',
    });
    await expect(prisma.assetFile.findUnique({ where: { id: oldFile.id } })).resolves.toBeNull();
    await expect(
      prisma.assetFile.findMany({
        where: { assetId, status: AssetFileStatus.READY },
      }),
    ).resolves.toMatchObject([{ id: pendingFile.id }]);
    const cleanupEntries = await prisma.$queryRaw<
      Array<{ object_key: string; is_prefix: boolean }>
    >`
      SELECT "object_key", "is_prefix"
      FROM "storage_cleanup_queue"
      WHERE "object_key" = ${`assets/${assetId}/${oldFile.id}/`}
    `;
    expect(cleanupEntries).toEqual([
      { object_key: `assets/${assetId}/${oldFile.id}/`, is_prefix: true },
    ]);
  });

  it.each(['FAILED', 'DELETED'] as const)(
    'rolls back the old-file deletion when the replacement is %s',
    async (replacementState) => {
      const assetId = await createDatabaseAsset();
      const oldFile = await createDatabaseFile(assetId, AssetFileStatus.READY);
      const replacement = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING);
      if (replacementState === 'FAILED') {
        await prisma.assetFile.update({
          where: { id: replacement.id },
          data: { status: AssetFileStatus.FAILED },
        });
      } else {
        await prisma.assetFile.delete({ where: { id: replacement.id } });
      }

      await expect(
        app.get(AssetsService).makeReady(replacement.id, {
          sizeBytes: 20,
          mimeType: 'image/png',
          playbackKey: null,
        }),
      ).rejects.toThrow();
      await expect(
        prisma.assetFile.findUnique({ where: { id: oldFile.id } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.READY });
      await expect(
        prisma.storageCleanupQueue.findMany({
          where: { objectKey: `assets/${assetId}/${oldFile.id}/` },
        }),
      ).resolves.toEqual([]);
    },
  );

  it('serializes concurrent makeReady calls for different files of one asset', async () => {
    const assetId = await createDatabaseAsset();
    await createDatabaseFile(assetId, AssetFileStatus.READY);
    const first = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING);
    const second = await createDatabaseFile(assetId, AssetFileStatus.PROCESSING);

    const results = await Promise.all([
      app.get(AssetsService).makeReady(first.id, {
        sizeBytes: 16,
        mimeType: 'image/png',
        playbackKey: null,
      }),
      app.get(AssetsService).makeReady(second.id, {
        sizeBytes: 16,
        mimeType: 'image/png',
        playbackKey: null,
      }),
    ]);
    expect(results.map(({ status }) => status)).toEqual([
      AssetFileStatus.READY,
      AssetFileStatus.READY,
    ]);
    await expect(
      prisma.assetFile.findMany({
        where: { assetId, status: AssetFileStatus.READY },
      }),
    ).resolves.toHaveLength(1);
  });

  it('renames assets with trimmed titles, including archived assets, and validates inputs', async () => {
    const assetId = await createDatabaseAsset(AssetType.IMAGE, {
      status: ContentStatus.ARCHIVED,
      title: 'Original title',
    });
    await createDatabaseFile(assetId, AssetFileStatus.READY);

    const renamed = await patchAsset(adminCookie, assetId, { title: '  New title  ' }).expect(200);
    expect(renamed.body).toMatchObject({ id: assetId, title: 'New title', status: 'ARCHIVED' });
    await expect(getAsset(adminCookie, assetId).then(({ body }) => body.title)).resolves.toBe(
      'New title',
    );
    const archivedLibrary = await getAssets(adminCookie, { status: 'ARCHIVED' }).expect(200);
    expect(
      archivedLibrary.body.items.find((item: { id: string }) => item.id === assetId)?.title,
    ).toBe('New title');

    for (const title of ['', '   ', 't'.repeat(201)]) {
      await patchAsset(adminCookie, assetId, { title }).expect(400);
    }
    await patchAsset(adminCookie, assetId, { title: 'Valid', extra: true }).expect(400);
    await patchAsset(adminCookie, randomUUID(), { title: 'Valid' }).expect(404);
    await patchAsset(adminCookie, 'invalid-id', { title: 'Valid' }).expect(400);
  });

  it('archives and restores assets without changing updatedAt for a repeated status', async () => {
    const assetId = await createDatabaseAsset();
    await createDatabaseFile(assetId, AssetFileStatus.READY);

    const archived = await patchAssetStatus(adminCookie, assetId, { status: 'ARCHIVED' }).expect(
      200,
    );
    expect(archived.body).toMatchObject({ id: assetId, status: 'ARCHIVED' });
    const afterArchive = await prisma.asset.findUniqueOrThrow({ where: { id: assetId } });
    await getAssets(adminCookie)
      .expect(200)
      .then((response) => {
        expect(response.body.items.some((item: { id: string }) => item.id === assetId)).toBe(false);
      });
    const archivedItems = await getAssets(adminCookie, { status: 'ARCHIVED' }).expect(200);
    expect(archivedItems.body.items.some((item: { id: string }) => item.id === assetId)).toBe(true);
    await getAsset(adminCookie, assetId).expect(200);
    await getAssetAccess(adminCookie, assetId).expect(200);

    const repeated = await patchAssetStatus(adminCookie, assetId, { status: 'ARCHIVED' }).expect(
      200,
    );
    expect(repeated.body.updatedAt).toBe(archived.body.updatedAt);
    await expect(prisma.asset.findUniqueOrThrow({ where: { id: assetId } })).resolves.toMatchObject(
      {
        updatedAt: afterArchive.updatedAt,
      },
    );

    await patchAssetStatus(adminCookie, assetId, { status: 'ACTIVE' }).expect(200);
    const activeItems = await getAssets(adminCookie).expect(200);
    expect(activeItems.body.items.some((item: { id: string }) => item.id === assetId)).toBe(true);
    await patchAssetStatus(adminCookie, assetId, { status: 'DRAFT' }).expect(400);
    await patchAssetStatus(adminCookie, assetId, { status: 'junk' }).expect(400);
    await patchAssetStatus(adminCookie, assetId, { status: 'ACTIVE', extra: true }).expect(400);
    await patchAssetStatus(adminCookie, randomUUID(), { status: 'ARCHIVED' }).expect(404);
    await patchAssetStatus(adminCookie, 'invalid-id', { status: 'ARCHIVED' }).expect(400);
  });

  it('deletes eligible files and the asset atomically, queuing each file prefix', async () => {
    const assetId = await createDatabaseAsset();
    const fileStatuses = [AssetFileStatus.READY, AssetFileStatus.UPLOADING, AssetFileStatus.FAILED];
    const files = [];
    for (const status of fileStatuses) {
      files.push(await createDatabaseFile(assetId, status));
    }

    await deleteAsset(adminCookie, assetId).expect(204);
    await expect(prisma.asset.findUnique({ where: { id: assetId } })).resolves.toBeNull();
    await expect(prisma.assetFile.findMany({ where: { assetId } })).resolves.toEqual([]);
    const cleanup = await prisma.$queryRaw<Array<{ object_key: string; is_prefix: boolean }>>`
      SELECT "object_key", "is_prefix"
      FROM "storage_cleanup_queue"
      WHERE "object_key" LIKE ${`assets/${assetId}/%`}
      ORDER BY "object_key" ASC
    `;
    expect(cleanup).toEqual(
      files
        .map(({ id }) => ({
          object_key: `assets/${assetId}/${id}/`,
          is_prefix: true,
        }))
        .sort((a, b) => a.object_key.localeCompare(b.object_key)),
    );

    const emptyAssetId = await createDatabaseAsset();
    await deleteAsset(adminCookie, emptyAssetId).expect(204);
    const archivedAssetId = await createDatabaseAsset(AssetType.IMAGE, {
      status: ContentStatus.ARCHIVED,
    });
    await deleteAsset(adminCookie, archivedAssetId).expect(204);

    await deleteAsset(adminCookie, assetId).expect(404);
    await getAsset(adminCookie, assetId).expect(404);
    await getAssetAccess(adminCookie, assetId).expect(404);
    const library = await getAssets(adminCookie).expect(200);
    expect(library.body.items.some((item: { id: string }) => item.id === assetId)).toBe(false);
    await deleteAsset(adminCookie, randomUUID()).expect(404);
    await deleteAsset(adminCookie, 'invalid-id').expect(400);
  });

  it('rolls back file deletion and cleanup when top-level or child blocks reference an asset', async () => {
    const assetIds: string[] = [];

    for (const nested of [false, true]) {
      const assetId = await createDatabaseAsset();
      assetIds.push(assetId);
      const file = await createDatabaseFile(assetId, AssetFileStatus.READY);
      const lesson = await createLessonWithAssetBlock(prisma, assetId, { nested });
      createdCourseIds.push(lesson.courseId);
      createdModuleIds.push(lesson.moduleId);
      createdLessonIds.push(lesson.lessonId);
      const beforeQueue = await prisma.storageCleanupQueue.findMany({
        where: { objectKey: { startsWith: `assets/${assetId}/` } },
      });

      const response = await deleteAsset(adminCookie, assetId).expect(409);
      expect(response.body).toMatchObject({
        code: 'RESOURCE_IN_USE',
        message: 'asset is used in lessons; remove it from them first',
      });
      await expect(prisma.assetFile.findUnique({ where: { id: file.id } })).resolves.not.toBeNull();
      await expect(
        prisma.storageCleanupQueue.findMany({
          where: { objectKey: { startsWith: `assets/${assetId}/` } },
        }),
      ).resolves.toEqual(beforeQueue);
      await prisma.lessonBlock.delete({ where: { id: lesson.blockId } });
      if (lesson.parentBlockId) {
        await prisma.lessonBlock.delete({ where: { id: lesson.parentBlockId } });
      }
      await deleteAsset(adminCookie, assetId).expect(204);
    }
    expect(assetIds).toHaveLength(2);
  });

  it.each([AssetFileStatus.UPLOADED, AssetFileStatus.PROCESSING])(
    'blocks deletion while a file is %s without changing rows or cleanup queue',
    async (status) => {
      const assetId = await createDatabaseAsset();
      const file = await createDatabaseFile(assetId, status);
      const beforeQueue = await prisma.storageCleanupQueue.findMany({
        where: { objectKey: { startsWith: `assets/${assetId}/` } },
      });

      const response = await deleteAsset(adminCookie, assetId).expect(409);
      expect(response.body.code).toBe('REPLACEMENT_IN_PROGRESS');
      await expect(prisma.asset.findUnique({ where: { id: assetId } })).resolves.not.toBeNull();
      await expect(prisma.assetFile.findUnique({ where: { id: file.id } })).resolves.not.toBeNull();
      await expect(
        prisma.storageCleanupQueue.findMany({
          where: { objectKey: { startsWith: `assets/${assetId}/` } },
        }),
      ).resolves.toEqual(beforeQueue);
    },
  );

  it('serializes delete against starting a replacement without leaving partial state', async () => {
    const assetId = await createDatabaseAsset();
    await createDatabaseFile(assetId, AssetFileStatus.UPLOADING);
    const replacementBody = {
      filename: 'replacement.png',
      mimeType: 'image/png',
      sizeBytes: 16,
    };

    const [deleted, replacement] = await Promise.all([
      deleteAsset(adminCookie, assetId),
      postAssetFile(adminCookie, assetId, replacementBody),
    ]);
    expect([204, 404]).toContain(deleted.status);
    expect([201, 404]).toContain(replacement.status);
    expect(deleted.status).not.toBeGreaterThanOrEqual(500);
    expect(replacement.status).not.toBeGreaterThanOrEqual(500);
    const asset = await prisma.asset.findUnique({ where: { id: assetId } });
    const files = await prisma.assetFile.findMany({ where: { assetId } });
    if (!asset) {
      expect(files).toEqual([]);
    } else {
      expect(files).toHaveLength(1);
      expect(files[0]?.status).toBe(AssetFileStatus.UPLOADING);
    }
  });

  it('requires asset.write for rename, status changes, and deletion', async () => {
    const assetId = await createDatabaseAsset();
    const actions = [
      (cookie: string | undefined) => patchAsset(cookie, assetId, { title: 'Updated' }),
      (cookie: string | undefined) => patchAssetStatus(cookie, assetId, { status: 'ARCHIVED' }),
      (cookie: string | undefined) => deleteAsset(cookie, assetId),
    ];
    for (const action of actions) {
      await action(undefined).expect(401);
      await action(teacherCookie).expect(403);
      await action(studentCookie).expect(403);
      await action(schoolStaffCookie).expect(403);
    }
  });
});
