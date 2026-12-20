/** Runs stale-file and empty-asset cleanup on the shared cleanup interval. */
import { Injectable, OnApplicationBootstrap, BeforeApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { IntervalJob } from '../common/interval-job.js';
import type { Env } from '../config/env.schema.js';
import { CLEANUP_INTERVAL_SECONDS } from '../config/app-constants.js';
import { AssetCleanupService } from './asset-cleanup.service.js';

@Injectable()
export class AssetCleanupScheduler implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly enabled: boolean;
  private readonly job: IntervalJob;

  constructor(cleanup: AssetCleanupService, config: ConfigService<Env, true>, logger: PinoLogger) {
    logger.setContext(AssetCleanupScheduler.name);
    this.enabled = config.get('cleanup', { infer: true }).enabled;
    this.job = new IntervalJob({
      job: 'asset-cleanup',
      intervalMs: CLEANUP_INTERVAL_SECONDS * 1_000,
      logger,
      run: async () => {
        const counts = await cleanup.run();
        return {
          changed:
            counts.stuckProcessingFailed > 0 ||
            counts.staleFilesDeleted > 0 ||
            counts.ghostAssetsDeleted > 0,
          counts: { ...counts },
        };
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
