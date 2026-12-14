import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import type { Env } from '../../config/env.schema.js';
import { MEDIACONVERT_POLL_INTERVAL_SECONDS } from '../../config/app-constants.js';
import { MediaConvertStatusService } from './mediaconvert-status.service.js';

/** Schedules non-overlapping MediaConvert status polls in the API process. */
@Injectable()
export class MediaConvertStatusScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly enabled: boolean;
  private readonly intervalMs: number;
  private timer: NodeJS.Timeout | undefined;
  private started = false;
  private stopped = false;
  private running = false;

  constructor(
    private readonly status: MediaConvertStatusService,
    config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    const mediaConvert = config.get('mediaConvert', { infer: true });
    this.enabled = mediaConvert.pollEnabled;
    this.intervalMs = MEDIACONVERT_POLL_INTERVAL_SECONDS * 1_000;
    this.logger.setContext(MediaConvertStatusScheduler.name);
  }

  onApplicationBootstrap(): void {
    if (this.enabled) this.start();
  }

  onApplicationShutdown(): void {
    this.stop();
  }

  start(): void {
    if (!this.enabled || this.started) return;
    this.started = true;
    this.stopped = false;
    this.scheduleNext();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.started = false;
    }
  }

  async runOnce(): Promise<Awaited<ReturnType<MediaConvertStatusService['run']>> | undefined> {
    if (!this.enabled || this.running) return undefined;
    this.running = true;
    try {
      return await this.status.run();
    } finally {
      this.running = false;
    }
  }

  private scheduleNext(): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), this.intervalMs);
    this.timer.unref();
  }

  private async tick(): Promise<void> {
    const runId = randomUUID().slice(0, 8);
    const startedAt = Date.now();
    await this.logger.runInContext(
      async () => {
        try {
          const result = await this.runOnce();
          const durationMs = Date.now() - startedAt;
          if (!result) {
            this.logger.debug(
              { job: 'mediaconvert-status-poller', runId, durationMs },
              'MediaConvert status poll idle',
            );
          } else if (result.completed > 0 || result.failed > 0 || result.errors > 0) {
            this.logger.info(
              {
                job: 'mediaconvert-status-poller',
                runId,
                durationMs,
                checked: result.checked,
                completed: result.completed,
                failed: result.failed,
                unchanged: result.unchanged,
                errors: result.errors,
              },
              'MediaConvert status poll completed',
            );
          } else {
            this.logger.debug(
              {
                job: 'mediaconvert-status-poller',
                runId,
                durationMs,
                checked: result.checked,
                unchanged: result.unchanged,
              },
              'MediaConvert status poll idle',
            );
          }
        } catch (error) {
          this.logger.error(
            {
              err: error,
              job: 'mediaconvert-status-poller',
              runId,
              durationMs: Date.now() - startedAt,
            },
            'MediaConvert status poll run failed',
          );
        } finally {
          this.timer = undefined;
          if (!this.stopped) this.scheduleNext();
          else this.started = false;
        }
      },
      { bindings: { job: 'mediaconvert-status-poller', runId } },
    );
  }
}
