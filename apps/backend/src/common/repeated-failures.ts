/**
 * Decides which repeats of a self-retrying failure get a log line: the first occurrence, and once
 * more when it has been failing for too long. The retries in between stay silent and are counted.
 * State is in memory, per process.
 */

// Keeps memory bounded if keys are never resolved; the worst case is one repeated "first" line.
const MAX_TRACKED_KEYS = 1_000;

export type RepeatedFailureReport =
  { kind: 'first' } | { kind: 'stuck'; failingForMs: number; repeats: number };

interface FailureState {
  since: number;
  repeats: number;
  stuckReported: boolean;
}

export class RepeatedFailures {
  private readonly failing = new Map<string, FailureState>();

  /** Omit `stuckAfterMs` when a failure never needs a "stuck" line. */
  constructor(private readonly stuckAfterMs = Number.POSITIVE_INFINITY) {}

  /**
   * Records one failure and returns what to log, or undefined when this repeat stays silent.
   * Pass `failingSince` when the caller has a durable start time (for example a queue row's
   * queuedAt), so a restart does not reset the stuck clock.
   */
  record(key: string, failingSince?: Date): RepeatedFailureReport | undefined {
    const now = Date.now();
    let state = this.failing.get(key);
    if (!state) {
      if (this.failing.size >= MAX_TRACKED_KEYS) {
        this.failing.clear();
      }
      state = { since: failingSince?.getTime() ?? now, repeats: 0, stuckReported: false };
      this.failing.set(key, state);
      // One line per episode: a failure that is already old is reported as stuck, not as new.
      return this.isStuck(state, now) ? this.reportStuck(state, now) : { kind: 'first' };
    }

    state.repeats += 1;
    if (state.stuckReported || !this.isStuck(state, now)) {
      return undefined;
    }
    return this.reportStuck(state, now);
  }

  /** Forgets a key after success; returns how long it had been failing, or undefined if it was not. */
  resolve(key: string): number | undefined {
    const state = this.failing.get(key);
    if (!state) {
      return undefined;
    }
    this.failing.delete(key);
    return Date.now() - state.since;
  }

  private isStuck(state: FailureState, now: number): boolean {
    return now - state.since >= this.stuckAfterMs;
  }

  private reportStuck(state: FailureState, now: number): RepeatedFailureReport {
    state.stuckReported = true;
    return { kind: 'stuck', failingForMs: now - state.since, repeats: state.repeats };
  }
}
