/** Drains the storage cleanup queue (asset prefixes, submission keys, school purges) on a timer. */
import { Injectable, OnApplicationBootstrap, BeforeApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { IntervalJob } from '../common/interval-job.js';
import type { Env } from '../config/env.schema.js';
import { CLEANUP_INTERVAL_SECONDS } from '../config/app-constants.js';
import { StorageCleanupQueueService } from './storage-cleanup-queue.service.js';

@Injectable()
export class StorageCleanupScheduler implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly enabled: boolean;
  private readonly job: IntervalJob;

  constructor(
    queue: StorageCleanupQueueService,
    config: ConfigService<Env, true>,
    logger: PinoLogger,
  ) {
    logger.setContext(StorageCleanupScheduler.name);
    this.enabled = config.get('cleanup', { infer: true }).enabled;
    this.job = new IntervalJob({
      job: 'storage-cleanup',
      intervalMs: CLEANUP_INTERVAL_SECONDS * 1_000,
      logger,
      run: async () => {
        const { done, failed } = await queue.drain();
        return { changed: done > 0, counts: { queueDone: done, queueFailed: failed } };
      },
    });
  }

  onApplicationBootstrap(): void {
    if (this.enabled) {
      this.job.start();
    }
  }

  // Runs before the HTTP server and the DB pool close, so no new run starts on a closing pool.
  beforeApplicationShutdown(): void {
    this.job.stop();
  }
}
