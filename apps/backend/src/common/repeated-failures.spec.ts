import { vi } from 'vitest';
import { RepeatedFailures } from './repeated-failures.js';

const STUCK_AFTER_MS = 60_000;

describe('RepeatedFailures', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports the first failure, stays silent on repeats, then reports stuck exactly once', () => {
    vi.useFakeTimers();
    const failures = new RepeatedFailures(STUCK_AFTER_MS);

    expect(failures.record('a')).toEqual({ kind: 'first' });
    expect(failures.record('a')).toBeUndefined();
    vi.advanceTimersByTime(STUCK_AFTER_MS);
    expect(failures.record('a')).toEqual({
      kind: 'stuck',
      failingForMs: STUCK_AFTER_MS,
      repeats: 2,
    });
    vi.advanceTimersByTime(STUCK_AFTER_MS);
    expect(failures.record('a')).toBeUndefined();
  });

  it('tracks keys separately and starts a new episode after resolve', () => {
    vi.useFakeTimers();
    const failures = new RepeatedFailures(STUCK_AFTER_MS);

    expect(failures.record('a')).toEqual({ kind: 'first' });
    expect(failures.record('b')).toEqual({ kind: 'first' });
    vi.advanceTimersByTime(1_000);
    expect(failures.resolve('a')).toBe(1_000);
    expect(failures.resolve('a')).toBeUndefined();
    expect(failures.record('a')).toEqual({ kind: 'first' });
  });

  it('reports an already-old failure once, as stuck, using the durable start time', () => {
    vi.useFakeTimers();
    const failures = new RepeatedFailures(STUCK_AFTER_MS);
    const since = new Date(Date.now() - 2 * STUCK_AFTER_MS);

    expect(failures.record('a', since)).toEqual({
      kind: 'stuck',
      failingForMs: 2 * STUCK_AFTER_MS,
      repeats: 0,
    });
    expect(failures.record('a', since)).toBeUndefined();
  });

  it('never reports stuck without a threshold', () => {
    vi.useFakeTimers();
    const failures = new RepeatedFailures();

    expect(failures.record('a')).toEqual({ kind: 'first' });
    vi.advanceTimersByTime(365 * 24 * 60 * 60 * 1_000);
    expect(failures.record('a')).toBeUndefined();
  });
});
