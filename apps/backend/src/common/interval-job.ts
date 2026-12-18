/**
 * Runs one in-process background job on a fixed interval. The next run is scheduled only after the
 * current one finishes, so runs never overlap. A failing job keeps retrying; it logs a warning on the
 * first failure, one error once it has failed for STUCK_AFTER_MS, and an info line when it recovers.
 */
import { randomUUID } from 'node:crypto';
import type { PinoLogger } from 'nestjs-pino';
import { RepeatedFailures } from './repeated-failures.js';

// Long enough to ride out a short database blip or deploy; short enough to page the same day.
const STUCK_AFTER_MS = 15 * 60 * 1_000;

export interface IntervalJobRun {
  /** True when the run did work worth an info log; idle runs log at debug. */
  changed: boolean;
  counts: Record<string, number>;
}

export interface IntervalJobOptions {
  /** Log `job` field, for example 'storage-cleanup'. */
  job: string;
  intervalMs: number;
  logger: PinoLogger;
  run: () => Promise<IntervalJobRun>;
}

export class IntervalJob {
  private timer: NodeJS.Timeout | undefined;
  private started = false;
  private stopped = false;
  private readonly failures = new RepeatedFailures(STUCK_AFTER_MS);

  constructor(private readonly options: IntervalJobOptions) {}

  /** Starts the timer once; the first run happens after one interval. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.stopped = false;
    this.scheduleNext();
  }

  /** Cancels a waiting timer; a run in progress finishes without scheduling another. */
  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.started = false;
    }
  }

  private scheduleNext(): void {
    if (this.stopped) {
      return;
    }
    // unref so a waiting timer never blocks process shutdown.
    this.timer = setTimeout(() => void this.tick(), this.options.intervalMs);
    this.timer.unref();
  }

  private async tick(): Promise<void> {
    const { job, logger } = this.options;
    const runId = randomUUID().slice(0, 8);
    const startedAt = Date.now();
    await logger.runInContext(
      async () => {
        try {
          const { changed, counts } = await this.options.run();
          const fields = { ...counts, job, runId, durationMs: Date.now() - startedAt };
          const failingForMs = this.failures.resolve(job);
          if (failingForMs !== undefined) {
            logger.info({ ...fields, failingForMs }, 'Scheduled job recovered');
          } else if (changed) {
            logger.info(fields, 'Scheduled job completed');
          } else {
            logger.debug(fields, 'Scheduled job completed with no changes');
          }
        } catch (error) {
          this.reportFailure(error, runId, Date.now() - startedAt);
        } finally {
          this.timer = undefined;
          if (!this.stopped) {
            this.scheduleNext();
          } else {
            this.started = false;
          }
        }
      },
      { bindings: { job, runId } },
    );
  }

  private reportFailure(error: unknown, runId: string, durationMs: number): void {
    const { job, logger } = this.options;
    const report = this.failures.record(job);
    if (report?.kind === 'first') {
      logger.warn({ err: error, job, runId, durationMs }, 'Scheduled job failed; will retry');
    } else if (report?.kind === 'stuck') {
      logger.error(
        {
          err: error,
          job,
          runId,
          durationMs,
          failingForMs: report.failingForMs,
          repeats: report.repeats,
        },
        'Scheduled job keeps failing',
      );
    }
  }
}
