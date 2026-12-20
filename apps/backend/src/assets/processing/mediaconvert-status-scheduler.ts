/** Polls MediaConvert for in-flight video files on a timer in the API process. */
import { Injectable, OnApplicationBootstrap, BeforeApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { IntervalJob } from '../../common/interval-job.js';
import type { Env } from '../../config/env.schema.js';
import { MEDIACONVERT_POLL_INTERVAL_SECONDS } from '../../config/app-constants.js';
import { MediaConvertStatusService } from './mediaconvert-status.service.js';

@Injectable()
export class MediaConvertStatusScheduler
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly enabled: boolean;
  private readonly job: IntervalJob;

  constructor(
    status: MediaConvertStatusService,
    config: ConfigService<Env, true>,
    logger: PinoLogger,
  ) {
    logger.setContext(MediaConvertStatusScheduler.name);
    this.enabled = config.get('mediaConvert', { infer: true }).pollEnabled;
    this.job = new IntervalJob({
      job: 'mediaconvert-status-poller',
      intervalMs: MEDIACONVERT_POLL_INTERVAL_SECONDS * 1_000,
      logger,
      run: async () => {
        const counts = await status.run();
        // Poll errors are logged per file by the service; they alone are not worth an info line every run.
        return {
          changed: counts.completed > 0 || counts.failed > 0,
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
