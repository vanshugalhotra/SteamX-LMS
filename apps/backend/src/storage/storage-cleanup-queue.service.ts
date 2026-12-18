import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  CLEANUP_BATCH_SIZE,
  UPLOAD_URL_LATE_PUT_GRACE_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
} from '../config/app-constants.js';
import { RepeatedFailures } from '../common/repeated-failures.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from './storage.service.js';

// Cap queue pages per run so a large backlog cannot keep one cleanup run busy indefinitely.
const DEFAULT_MAX_BATCHES = 20;
// Measured from queuedAt. A row is first eligible ~75 min after queueing, so this allows many retries.
const ENTRY_STUCK_AFTER_MS = 6 * 60 * 60 * 1_000;

/** Optional limits for one queue drain; omitted values use the configured batch size and default page cap. */
export interface StorageCleanupDrainOptions {
  batchSize?: number;
  maxBatches?: number;
}

/** Counts entries handled by this drain. */
export interface StorageCleanupDrainResult {
  done: number;
  failed: number;
}

/** Drains delayed S3 deletion jobs and leaves failures pending for a later retry. */
@Injectable()
export class StorageCleanupQueueService {
  /** How long clients can upload, before the extra late-upload grace period. */
  private readonly uploadUrlTtlSeconds: number;
  /** Maximum queue entries fetched per page. */
  private readonly defaultBatchSize: number;
  private readonly failures = new RepeatedFailures(ENTRY_STUCK_AFTER_MS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly logger: PinoLogger,
  ) {
    // Use the same upload URL lifetime as asset creation so queued prefixes remain safe to delete.
    this.uploadUrlTtlSeconds = UPLOAD_URL_TTL_SECONDS;
    this.defaultBatchSize = CLEANUP_BATCH_SIZE;
    this.logger.setContext(StorageCleanupQueueService.name);
  }

  /** Queues exact object keys for delayed cleanup after a failed storage/database operation. */
  async enqueueObjects(objectKeys: string[]): Promise<void> {
    if (objectKeys.length === 0) {
      return;
    }
    await this.prisma.storageCleanupQueue.createMany({
      data: objectKeys.map((objectKey) => ({ objectKey, isPrefix: false })),
      skipDuplicates: true,
    });
  }

  /**
   * Deletes eligible queued prefixes and marks successful entries complete.
   * Failures stay pending for a later retry.
   */
  async drain(options: StorageCleanupDrainOptions = {}): Promise<StorageCleanupDrainResult> {
    const batchSize = options.batchSize ?? this.defaultBatchSize;
    const maxBatches = options.maxBatches ?? DEFAULT_MAX_BATCHES;
    // A prefix is safe to remove only after its upload URL and late-PUT grace period have expired.
    const eligibleBefore = new Date(
      Date.now() - (this.uploadUrlTtlSeconds + UPLOAD_URL_LATE_PUT_GRACE_SECONDS) * 1_000,
    );
    let done = 0;
    let failed = 0;
    let cursorId: string | undefined;
    const entriesToProcess: QueueEntry[] = [];

    // Read all selected pages before changing doneAt; otherwise completed rows leave the result set and
    // can shift later rows past the cursor, causing eligible work to be skipped until another drain.
    for (let batchIndex = 0; batchIndex < maxBatches; batchIndex += 1) {
      const entries = await this.prisma.storageCleanupQueue.findMany({
        where: {
          doneAt: null,
          queuedAt: { lte: eligibleBefore },
        },
        orderBy: [{ queuedAt: 'asc' }, { id: 'asc' }],
        take: batchSize,
        ...(cursorId === undefined ? {} : { cursor: { id: cursorId }, skip: 1 }),
      });

      if (entries.length === 0) {
        break;
      }

      entriesToProcess.push(...entries);
      cursorId = entries.at(-1)?.id; // last entry in this batch becomes the cursor for the next batch
      if (entries.length < batchSize) {
        break;
      }
    }

    for (const entry of entriesToProcess) {
      try {
        if (entry.isPrefix) {
          await this.storage.deleteByPrefix(entry.objectKey);
        } else {
          await this.storage.deleteObject(entry.objectKey);
        }
        // Only mark it complete if another worker has not already done so.
        const completion = await this.prisma.storageCleanupQueue.updateMany({
          where: { id: entry.id, doneAt: null },
          data: { doneAt: new Date() },
        });
        if (completion.count === 1) {
          done += 1;
        }
        this.failures.resolve(entry.id);
      } catch (error) {
        failed += 1;
        // Leave the row pending so the next scheduled drain can retry it.
        this.reportFailure(entry, error);
      }
    }

    return { done, failed };
  }

  /**
   * A failed entry is retried every run, so only its first failure (warn) and the moment it counts
   * as stuck (error) are logged. The key is never logged: submission keys identify schools and students.
   */
  private reportFailure(entry: QueueEntry, error: unknown): void {
    const report = this.failures.record(entry.id, entry.queuedAt);
    const fields = {
      entryId: entry.id,
      area: entry.objectKey.split('/', 1)[0],
      isPrefix: entry.isPrefix,
      err: error,
    };
    if (report?.kind === 'first') {
      this.logger.warn(fields, 'Storage cleanup entry failed; will retry');
    } else if (report?.kind === 'stuck') {
      this.logger.error(
        { ...fields, failingForMs: report.failingForMs, repeats: report.repeats },
        'Storage cleanup entry is stuck',
      );
    }
  }
}

interface QueueEntry {
  id: string;
  objectKey: string;
  isPrefix: boolean;
  queuedAt: Date;
}
