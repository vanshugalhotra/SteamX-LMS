import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import type { Env } from '../../config/env.schema.js';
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
    this.intervalMs = mediaConvert.pollIntervalSeconds * 1_000;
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

  async runOnce(): Promise<boolean> {
    if (!this.enabled || this.running) return false;
    this.running = true;
    try {
      await this.status.run();
      return true;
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
    try {
      await this.runOnce();
    } catch {
      this.logger.error('MediaConvert status poll run failed');
    } finally {
      this.timer = undefined;
      if (!this.stopped) this.scheduleNext();
      else this.started = false;
    }
  }
}
