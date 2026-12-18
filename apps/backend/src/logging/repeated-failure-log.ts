/**
 * Logs a failure that is retried automatically without writing a line per retry: warn on the first
 * failure, one error once it has lasted `stuckAfterMs`, nothing in between. Callers only report
 * failed/succeeded; the level policy lives here (docs/operations/logging.md). State is per process.
 */
import type { PinoLogger } from 'nestjs-pino';

// Keeps memory bounded if keys are never cleared; the worst case is one repeated warn line.
const MAX_TRACKED_KEYS = 1_000;

interface FailureState {
  since: number;
  repeats: number;
  stuckReported: boolean;
}

export interface RepeatedFailureLogOptions {
  /** Message for both lines; the level says whether the failure is new (warn) or stuck (error). */
  message: string;
  /** Omit when something else already ends the failure, such as a processing timeout. */
  stuckAfterMs?: number;
}

export class RepeatedFailureLog {
  private readonly failing = new Map<string, FailureState>();

  constructor(
    private readonly logger: PinoLogger,
    private readonly options: RepeatedFailureLogOptions,
  ) {}

  /**
   * Records one failure of `key`. Pass `failingSince` when there is a durable start time (such as a
   * queue row's queuedAt), so a restart does not reset the stuck clock.
   */
  failed(key: string, fields: Record<string, unknown>, failingSince?: Date): void {
    const now = Date.now();
    let state = this.failing.get(key);
    const isNew = state === undefined;
    if (!state) {
      if (this.failing.size >= MAX_TRACKED_KEYS) {
        this.failing.clear();
      }
      state = { since: failingSince?.getTime() ?? now, repeats: 0, stuckReported: false };
      this.failing.set(key, state);
    } else {
      state.repeats += 1;
    }

    const failingForMs = now - state.since;
    const stuckAfterMs = this.options.stuckAfterMs ?? Number.POSITIVE_INFINITY;
    // An already-old failure seen for the first time gets the error line only: one line per episode.
    if (!state.stuckReported && failingForMs >= stuckAfterMs) {
      state.stuckReported = true;
      this.logger.error(
        { ...fields, stuck: true, failingForMs, repeats: state.repeats },
        this.options.message,
      );
    } else if (isNew) {
      this.logger.warn(fields, this.options.message);
    }
  }

  /** Clears `key` after a success; returns how long it had been failing, or undefined if it was not. */
  succeeded(key: string): number | undefined {
    const state = this.failing.get(key);
    if (!state) {
      return undefined;
    }
    this.failing.delete(key);
    return Date.now() - state.since;
  }
}
