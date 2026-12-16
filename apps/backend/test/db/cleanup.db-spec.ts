import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../../src/app.module.js';
import { AssetCleanupService } from '../../src/assets/asset-cleanup.service.js';
import { buildOriginalKey } from '../../src/assets/asset-rules.js';
import { AssetFileStatus, AssetType, BlockType } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  ASSET_PROCESSING_TIMEOUT_MINUTES,
  CLEANUP_BATCH_SIZE,
} from '../../src/config/app-constants.js';
import { AssetsRepository } from '../../src/assets/assets.repository.js';
import { createTestApp, getTestStorageService } from '../support/create-test-app.js';
import { InMemoryStorageService } from '../support/in-memory-storage.service.js';

describe('asset cleanup (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let storage: InMemoryStorageService;
  let assets: AssetCleanupService;
  let cleanupBatchSize: number;
  const assetIds: string[] = [];
  const lessonIds: string[] = [];
  const moduleIds: string[] = [];
  const courseIds: string[] = [];
  const storagePrefixes: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    storage = getTestStorageService(app);
    assets = app.get(AssetCleanupService);
    cleanupBatchSize = CLEANUP_BATCH_SIZE;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  afterEach(async () => {
    storage.failDeletes(null);
    if (lessonIds.length > 0) {
      await prisma.lessonBlock.deleteMany({ where: { lessonId: { in: lessonIds } } });
      await prisma.lesson.deleteMany({ where: { id: { in: lessonIds } } });
      lessonIds.length = 0;
    }
    if (moduleIds.length > 0) {
      await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
      moduleIds.length = 0;
    }
    if (courseIds.length > 0) {
      await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
      courseIds.length = 0;
    }
    if (assetIds.length > 0) {
      await prisma.assetFile.deleteMany({ where: { assetId: { in: assetIds } } });
      await prisma.asset.deleteMany({ where: { id: { in: assetIds } } });
      assetIds.length = 0;
    }
    if (storagePrefixes.length > 0) {
      await prisma.storageCleanupQueue.deleteMany({
        where: {
          OR: storagePrefixes.map((prefix) => ({ objectKey: { startsWith: prefix } })),
        },
      });
    }
    for (const prefix of storagePrefixes) {
      await storage.deleteByPrefix(prefix);
    }
    storagePrefixes.length = 0;
  });

  it('deletes stale abandoned files but preserves PROCESSING video, recent, and READY files', async () => {
    const nonReadyStatuses = [
      AssetFileStatus.UPLOADING,
      AssetFileStatus.UPLOADED,
      AssetFileStatus.FAILED,
    ];
    const stale = await Promise.all(
      nonReadyStatuses.map(async (status) => {
        const oldUpdatedAt = new Date(Date.now() - 48 * 60 * 60 * 1_000);
        const created = await createAssetFile(
          status,
          status === AssetFileStatus.FAILED ? oldUpdatedAt : undefined,
        );
        if (status !== AssetFileStatus.FAILED) {
          await prisma.assetFile.update({
            where: { id: created.fileId },
            data: { updatedAt: oldUpdatedAt },
          });
        }
        return created;
      }),
    );
    // The MediaConvert poller owns PROCESSING videos, so cleanup never touches them.
    const processing = await createAssetFile(
      AssetFileStatus.PROCESSING,
      new Date(Date.now() - 48 * 60 * 60 * 1_000),
      AssetType.VIDEO,
    );
    await prisma.$executeRaw`
      UPDATE "asset_files"
      SET "updated_at" = ${new Date(Date.now() - 48 * 60 * 60 * 1_000)}
      WHERE "id" = ${processing.fileId}::uuid
    `;
    const recent = await createAssetFile(AssetFileStatus.UPLOADING);
    const ready = await createAssetFile(
      AssetFileStatus.READY,
      new Date(Date.now() - 48 * 60 * 60 * 1_000),
    );

    const referenced = await createEmptyAsset();
    await createLessonBlock(referenced.assetId);

    const result = await assets.run();
    expect(result.staleFilesDeleted).toBe(3);
    expect(result.ghostAssetsDeleted).toBe(3);
    for (const entry of stale) {
      await expect(
        prisma.assetFile.findUnique({ where: { id: entry.fileId } }),
      ).resolves.toBeNull();
      await expect(
        prisma.storageCleanupQueue.findMany({ where: { objectKey: entry.prefix } }),
      ).resolves.toHaveLength(1);
      await expect(prisma.asset.findUnique({ where: { id: entry.assetId } })).resolves.toBeNull();
    }
    await expect(
      prisma.assetFile.findUnique({ where: { id: processing.fileId } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.PROCESSING });
    await expect(
      prisma.storageCleanupQueue.findMany({ where: { objectKey: processing.prefix } }),
    ).resolves.toHaveLength(0);
    await expect(
      prisma.asset.findUnique({ where: { id: processing.assetId } }),
    ).resolves.not.toBeNull();
    await expect(
      prisma.assetFile.findUnique({ where: { id: recent.fileId } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.UPLOADING });
    await expect(
      prisma.assetFile.findUnique({ where: { id: ready.fileId } }),
    ).resolves.toMatchObject({ status: AssetFileStatus.READY });
    await expect(
      prisma.asset.findUnique({ where: { id: referenced.assetId } }),
    ).resolves.not.toBeNull();

    await expect(assets.run()).resolves.toEqual({
      stuckProcessingFailed: 0,
      staleFilesDeleted: 0,
      ghostAssetsDeleted: 0,
    });
  });

  // Image/PDF processing finishes inside the complete request; a PROCESSING row that outlives it
  // would otherwise block replace and delete forever.
  it('marks image and PDF files stuck in PROCESSING FAILED so the asset can be replaced again', async () => {
    const overAnHourAgo = new Date(
      Date.now() - (ASSET_PROCESSING_TIMEOUT_MINUTES + 1) * 60 * 1_000,
    );
    const backdate = async (fileId: string, at: Date) => prisma.$executeRaw`
      UPDATE "asset_files" SET "updated_at" = ${at} WHERE "id" = ${fileId}::uuid
    `;
    const stuckImage = await createAssetFile(AssetFileStatus.PROCESSING);
    const stuckPdf = await createAssetFile(AssetFileStatus.PROCESSING, undefined, AssetType.PDF);
    const video = await createAssetFile(AssetFileStatus.PROCESSING, undefined, AssetType.VIDEO);
    const recentImage = await createAssetFile(AssetFileStatus.PROCESSING);
    for (const entry of [stuckImage, stuckPdf, video]) {
      await backdate(entry.fileId, overAnHourAgo);
    }
    await backdate(recentImage.fileId, new Date(Date.now() - 30 * 60 * 1_000));

    const result = await assets.run();

    expect(result.stuckProcessingFailed).toBe(2);
    for (const entry of [stuckImage, stuckPdf]) {
      await expect(
        prisma.assetFile.findUniqueOrThrow({ where: { id: entry.fileId } }),
      ).resolves.toMatchObject({
        status: AssetFileStatus.FAILED,
        lastError: 'PROCESSING_TIMED_OUT',
      });
    }
    for (const entry of [video, recentImage]) {
      await expect(
        prisma.assetFile.findUniqueOrThrow({ where: { id: entry.fileId } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.PROCESSING });
    }

    const newFileId = randomUUID().toLowerCase();
    await expect(
      app.get(AssetsRepository).replaceAssetFile({
        id: newFileId,
        assetId: stuckImage.assetId,
        storageKey: buildOriginalKey(stuckImage.assetId, newFileId),
        originalFilename: 'replacement.png',
        mimeType: 'image/png',
        sizeBytes: 16,
      }),
    ).resolves.toMatchObject({ status: 'created' });
  });

  it('applies the stale cutoff strictly with lt on either side of the boundary', async () => {
    const fresh = await createAssetFile(AssetFileStatus.UPLOADING);
    const stale = await createAssetFile(AssetFileStatus.UPLOADING);
    const fixedNow = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(fixedNow);
    try {
      await prisma.assetFile.update({
        where: { id: fresh.fileId },
        data: { updatedAt: new Date(fixedNow - 24 * 60 * 60 * 1_000) },
      });
      await prisma.assetFile.update({
        where: { id: stale.fileId },
        data: { updatedAt: new Date(fixedNow - 24 * 60 * 60 * 1_000 - 1) },
      });

      const result = await assets.run();
      expect(result.staleFilesDeleted).toBe(1);
      await expect(
        prisma.assetFile.findUnique({ where: { id: fresh.fileId } }),
      ).resolves.toMatchObject({ status: AssetFileStatus.UPLOADING });
      await expect(
        prisma.assetFile.findUnique({ where: { id: stale.fileId } }),
      ).resolves.toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('deletes no more than the configured batch of stale files per run', async () => {
    const staleFiles = await Promise.all(
      Array.from({ length: cleanupBatchSize + 1 }, () =>
        createAssetFile(AssetFileStatus.FAILED, new Date(Date.now() - 48 * 60 * 60 * 1_000)),
      ),
    );

    const firstRun = await assets.run();
    expect(firstRun.staleFilesDeleted).toBe(cleanupBatchSize);
    await expect(
      prisma.assetFile.count({ where: { id: { in: staleFiles.map(({ fileId }) => fileId) } } }),
    ).resolves.toBe(1);

    const secondRun = await assets.run();
    expect(secondRun.staleFilesDeleted).toBe(1);
    await expect(
      prisma.assetFile.count({ where: { id: { in: staleFiles.map(({ fileId }) => fileId) } } }),
    ).resolves.toBe(0);
  });

  async function createEmptyAsset(type: AssetType = AssetType.IMAGE): Promise<{ assetId: string }> {
    const assetId = randomUUID().toLowerCase();
    await prisma.asset.create({
      data: { id: assetId, type, title: `Cleanup ${assetId}` },
    });
    assetIds.push(assetId);
    return { assetId };
  }

  async function createAssetFile(
    status: AssetFileStatus,
    backdate?: Date,
    type: AssetType = AssetType.IMAGE,
  ): Promise<{
    assetId: string;
    fileId: string;
    prefix: string;
  }> {
    const { assetId } = await createEmptyAsset(type);
    const fileId = randomUUID().toLowerCase();
    const storageKey = buildOriginalKey(assetId, fileId);
    const prefix = `assets/${assetId}/${fileId}/`;
    storagePrefixes.push(`assets/${assetId}/`);
    await prisma.assetFile.create({
      data: {
        id: fileId,
        assetId,
        storageKey,
        originalFilename: 'cleanup-test.png',
        mimeType: 'image/png',
        sizeBytes: 16n,
      },
    });

    if (status !== AssetFileStatus.UPLOADING) {
      await prisma.assetFile.update({
        where: { id: fileId },
        data: { status: AssetFileStatus.UPLOADED },
      });
    }
    if (status === AssetFileStatus.PROCESSING || status === AssetFileStatus.READY) {
      await prisma.assetFile.update({
        where: { id: fileId },
        data: { status: AssetFileStatus.PROCESSING },
      });
    }
    if (status === AssetFileStatus.READY) {
      await prisma.$executeRaw`
        UPDATE "asset_files"
        SET "status" = 'READY', "updated_at" = ${backdate ?? new Date()}
        WHERE "id" = ${fileId}::uuid
      `;
    } else if (status === AssetFileStatus.FAILED) {
      await prisma.$executeRaw`
        UPDATE "asset_files"
        SET "status" = 'FAILED', "last_error" = 'test failure',
            "updated_at" = ${backdate ?? new Date()}
        WHERE "id" = ${fileId}::uuid
      `;
    }
    return { assetId, fileId, prefix };
  }

  async function createLessonBlock(assetId: string): Promise<void> {
    const course = await prisma.course.create({
      data: { title: `Cleanup course ${randomUUID()}` },
    });
    courseIds.push(course.id);
    const module = await prisma.module.create({
      data: { courseId: course.id, title: `Cleanup module ${randomUUID()}`, position: 1 },
    });
    moduleIds.push(module.id);
    const lesson = await prisma.lesson.create({
      data: {
        courseId: course.id,
        moduleId: module.id,
        title: `Cleanup lesson ${randomUUID()}`,
        position: 1,
      },
    });
    lessonIds.push(lesson.id);
    await prisma.lessonBlock.create({
      data: {
        lessonId: lesson.id,
        type: BlockType.IMAGE,
        assetId,
        content: {},
        position: 1,
      },
    });
  }
});
