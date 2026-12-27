/** Storage cleanup queue against a real database: eligibility, retries, paging, workers, privacy. */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import { AppModule } from '../../src/app.module.js';
import {
  ASSET_LIMITS_BYTES,
  UPLOAD_URL_LATE_PUT_GRACE_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
} from '../../src/config/app-constants.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { StorageCleanupQueueService } from '../../src/storage/storage-cleanup-queue.service.js';
import { createTestApp, getTestStorageService } from '../support/create-test-app.js';
import { InMemoryStorageService } from '../support/in-memory-storage.service.js';

const HOUR_MS = 60 * 60 * 1_000;

describe('storage cleanup queue (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let storage: InMemoryStorageService;
  let queue: StorageCleanupQueueService;
  const queuedKeys: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    storage = getTestStorageService(app);
    queue = app.get(StorageCleanupQueueService);
  });

  afterAll(async () => {
    await app?.close();
  });

  afterEach(async () => {
    storage.failDeletes(null);
    vi.restoreAllMocks();
    await prisma.storageCleanupQueue.deleteMany({ where: { objectKey: { in: queuedKeys } } });
    queuedKeys.length = 0;
  });

  describe('enqueueObjects', () => {
    // Retried submission failures must not pile up duplicate pending deletions.
    it('queues each key once, keeps an already pending entry, and re-queues a completed key', async () => {
      const prefix = `submissions/${uuid()}/`;
      const pendingKey = `${prefix}pending`;
      const newKey = `${prefix}new`;
      const completedKey = `${prefix}completed`;
      const pending = await queueEntry({ objectKey: pendingKey, isPrefix: false });
      const completed = await queueEntry({
        objectKey: completedKey,
        isPrefix: false,
        doneAt: new Date(),
      });
      queuedKeys.push(newKey);

      await queue.enqueueObjects([pendingKey, newKey, newKey, completedKey]);

      const rows = await prisma.storageCleanupQueue.findMany({
        where: { objectKey: { in: [pendingKey, newKey, completedKey] }, doneAt: null },
      });
      expect(rows.map(({ objectKey }) => objectKey).sort()).toEqual(
        [pendingKey, newKey, completedKey].sort(),
      );
      expect(rows.find(({ objectKey }) => objectKey === pendingKey)?.id).toBe(pending.id);
      expect(rows.find(({ objectKey }) => objectKey === completedKey)?.id).not.toBe(completed.id);
      expect(rows.every(({ isPrefix }) => !isPrefix)).toBe(true);
    });
  });

  describe('drain', () => {
    it('deletes eligible prefixes, including empty ones, and leaves young and completed entries alone', async () => {
      const eligible = await queueEntry({ queuedAt: eligibleAt() });
      const emptyPrefix = await queueEntry({ queuedAt: eligibleAt() });
      const young = await queueEntry({ queuedAt: new Date() });
      const completed = await queueEntry({ queuedAt: eligibleAt(), doneAt: new Date() });
      upload(`${eligible.objectKey}object`);
      upload(`${young.objectKey}object`);

      await expect(queue.drain()).resolves.toEqual({ done: 2, failed: 0 });

      await expectDone(eligible.id, true);
      await expectDone(emptyPrefix.id, true);
      await expectDone(young.id, false);
      await expect(findEntry(completed.id)).resolves.toMatchObject({ doneAt: completed.doneAt });
      expect(storage.has(`${eligible.objectKey}object`)).toBe(false);
      expect(storage.has(`${young.objectKey}object`)).toBe(true);
    });

    it('deletes an exact-key entry without touching neighboring keys', async () => {
      const key = `${assetPrefix()}object`;
      const neighbor = `${key}-neighbor`;
      upload(key);
      upload(neighbor);
      const entry = await queueEntry({ objectKey: key, isPrefix: false, queuedAt: eligibleAt() });

      await expect(queue.drain()).resolves.toEqual({ done: 1, failed: 0 });

      await expectDone(entry.id, true);
      expect(storage.has(key)).toBe(false);
      expect(storage.has(neighbor)).toBe(true);
    });

    // S3 accepts a PUT that started before its URL expired, so cleanup must outlast the slowest upload.
    it('keeps a prefix queued while the largest allowed upload could still be finishing', async () => {
      const slowLinkBitsPerSecond = 5_000_000;
      const largestUploadMs = ((ASSET_LIMITS_BYTES.video * 8) / slowLinkBitsPerSecond) * 1_000;
      const stillStreaming = await queueEntry({
        queuedAt: new Date(Date.now() - UPLOAD_URL_TTL_SECONDS * 1_000 - largestUploadMs + 60_000),
      });

      await queue.drain();

      await expectDone(stillStreaming.id, false);
    });

    // S3 can delete objects and still report an error; the retry must be a harmless no-op.
    it('leaves a failed entry pending and completes it on the next drain after a partial delete', async () => {
      const entry = await queueEntry({ queuedAt: eligibleAt() });
      const objectKey = `${entry.objectKey}object`;
      upload(objectKey);
      const deletePrefix = storage.deleteByPrefix.bind(storage);
      vi.spyOn(storage, 'deleteByPrefix').mockImplementationOnce(async (prefix) => {
        await deletePrefix(prefix);
        throw new Error('S3 reported 1 object deletion error(s); first code: InternalError');
      });

      await expect(queue.drain()).resolves.toEqual({ done: 0, failed: 1 });
      await expectDone(entry.id, false);
      expect(storage.has(objectKey)).toBe(false);

      await expect(queue.drain()).resolves.toEqual({ done: 1, failed: 0 });
      await expectDone(entry.id, true);
    });

    it('keeps working past entries that keep failing and tries each entry once per drain', async () => {
      const base = eligibleAt().getTime();
      // Invalid prefixes model rows that can never succeed; they must not block later work.
      const failing = await Promise.all(
        [0, 1, 2, 3, 4].map((index) =>
          queueEntry({ objectKey: `invalid-prefix-${uuid()}`, queuedAt: new Date(base + index) }),
        ),
      );
      const succeeding = await Promise.all(
        [10, 11].map((offset) => queueEntry({ queuedAt: new Date(base + offset) })),
      );

      await expect(queue.drain({ batchSize: 2, maxBatches: 4 })).resolves.toEqual({
        done: 2,
        failed: 5,
      });

      for (const entry of [...failing, ...succeeding]) {
        expect(storage.deleteCallsForPrefix(entry.objectKey)).toBe(1);
      }
      for (const entry of failing) {
        await expectDone(entry.id, false);
      }
      for (const entry of succeeding) {
        await expectDone(entry.id, true);
      }
    });

    it('stops after the page limit and leaves the remainder for the next drain', async () => {
      const base = eligibleAt().getTime();
      const entries = await Promise.all(
        [0, 1, 2, 3, 4, 5, 6].map((index) => queueEntry({ queuedAt: new Date(base + index) })),
      );
      const pendingCount = () =>
        prisma.storageCleanupQueue.count({
          where: { id: { in: entries.map(({ id }) => id) }, doneAt: null },
        });

      await expect(queue.drain({ batchSize: 2, maxBatches: 2 })).resolves.toEqual({
        done: 4,
        failed: 0,
      });
      await expect(pendingCount()).resolves.toBe(3);

      await expect(queue.drain({ batchSize: 2, maxBatches: 2 })).resolves.toEqual({
        done: 3,
        failed: 0,
      });
      await expect(pendingCount()).resolves.toBe(0);
    });

    // Several API instances drain the same queue; only the first completion counts.
    it('does not count or overwrite an entry another worker completed during the drain', async () => {
      const key = `${assetPrefix()}object`;
      const entry = await queueEntry({ objectKey: key, isPrefix: false, queuedAt: eligibleAt() });
      const peerDoneAt = new Date(Date.now() - 1_000);
      const deleteObject = storage.deleteObject.bind(storage);
      vi.spyOn(storage, 'deleteObject').mockImplementationOnce(async (objectKey) => {
        await deleteObject(objectKey);
        await prisma.storageCleanupQueue.update({
          where: { id: entry.id },
          data: { doneAt: peerDoneAt },
        });
      });

      await expect(queue.drain()).resolves.toEqual({ done: 0, failed: 0 });
      await expect(findEntry(entry.id)).resolves.toMatchObject({ doneAt: peerDoneAt });
    });

    // logging.md forbids submission storage keys in logs; the entry id is enough to find the row.
    it('warns about a failing entry by id and area without the submission key or school prefix', async () => {
      const warnLog = vi.spyOn(PinoLogger.prototype, 'warn');
      const schoolId = uuid();
      const objectKey = `submissions/${schoolId}/${uuid()}/${uuid()}/file.pdf`;
      const entry = await queueEntry({ objectKey, isPrefix: false, queuedAt: eligibleAt() });
      const reason = new Error('S3 reported 1 object deletion error(s); first code: AccessDenied');
      storage.failDeletes(reason);

      await queue.drain();

      const failureLog = warnLog.mock.calls.find(
        ([fields]) => (fields as { entryId?: string }).entryId === entry.id,
      );
      expect(failureLog).toEqual([
        expect.objectContaining({ area: 'submissions', isPrefix: false, err: reason }),
        'Storage cleanup entry failed',
      ]);
      expect(JSON.stringify(failureLog?.[0])).not.toContain(schoolId);
    });

    // A retried failure must not write a line per drain; "stuck" is the alarm-worthy signal.
    it('logs a repeatedly failing entry once, and an old one once at error as stuck', async () => {
      const warnLog = vi.spyOn(PinoLogger.prototype, 'warn');
      const errorLog = vi.spyOn(PinoLogger.prototype, 'error');
      const fresh = await queueEntry({ objectKey: assetPrefix(), queuedAt: eligibleAt() });
      const old = await queueEntry({
        objectKey: assetPrefix(),
        queuedAt: new Date(Date.now() - 7 * 60 * 60 * 1_000),
      });
      storage.failDeletes(new Error('S3 unavailable'));

      for (let run = 0; run < 3; run += 1) {
        await queue.drain();
      }

      const linesFor = (calls: unknown[][], id: string) =>
        calls.filter(([fields]) => (fields as { entryId?: string }).entryId === id);
      expect(linesFor(warnLog.mock.calls, fresh.id)).toHaveLength(1);
      expect(linesFor(errorLog.mock.calls, fresh.id)).toHaveLength(0);
      expect(linesFor(warnLog.mock.calls, old.id)).toHaveLength(0);
      expect(linesFor(errorLog.mock.calls, old.id)).toEqual([
        [expect.objectContaining({ entryId: old.id, stuck: true }), 'Storage cleanup entry failed'],
      ]);
    });
  });

  describe('table constraints', () => {
    it('rejects an entry completed before it was queued', async () => {
      const objectKey = assetPrefix();
      queuedKeys.push(objectKey);
      const queuedAt = new Date();

      await expect(
        prisma.storageCleanupQueue.create({
          data: { objectKey, isPrefix: true, queuedAt, doneAt: new Date(queuedAt.getTime() - 1) },
        }),
      ).rejects.toThrow();
      await expect(prisma.storageCleanupQueue.count({ where: { objectKey } })).resolves.toBe(0);
    });
  });

  async function queueEntry(options: {
    objectKey?: string;
    isPrefix?: boolean;
    queuedAt?: Date;
    doneAt?: Date;
  }) {
    const objectKey = options.objectKey ?? assetPrefix();
    queuedKeys.push(objectKey);
    return prisma.storageCleanupQueue.create({
      data: {
        objectKey,
        isPrefix: options.isPrefix ?? true,
        // The caller reads doneAt first; a later queuedAt would break the done_at >= queued_at check.
        queuedAt: options.queuedAt ?? options.doneAt ?? new Date(),
        doneAt: options.doneAt,
      },
    });
  }

  function findEntry(id: string) {
    return prisma.storageCleanupQueue.findUnique({ where: { id } });
  }

  async function expectDone(id: string, done: boolean): Promise<void> {
    await expect(findEntry(id)).resolves.toMatchObject({
      doneAt: done ? expect.any(Date) : null,
    });
  }

  function upload(key: string): void {
    storage.simulateUpload(key, {
      bytes: Buffer.from('object'),
      contentType: 'application/octet-stream',
    });
  }

  /** One hour past the cleanup window, so the entry is eligible however the window is tuned. */
  function eligibleAt(): Date {
    return new Date(
      Date.now() - (UPLOAD_URL_TTL_SECONDS + UPLOAD_URL_LATE_PUT_GRACE_SECONDS) * 1_000 - HOUR_MS,
    );
  }

  function assetPrefix(): string {
    return `assets/${uuid()}/${uuid()}/`;
  }

  function uuid(): string {
    return randomUUID().toLowerCase();
  }
});
