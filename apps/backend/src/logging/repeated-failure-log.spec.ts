import type { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { RepeatedFailureLog } from './repeated-failure-log.js';

const STUCK_AFTER_MS = 60_000;
const MESSAGE = 'Thing failed';

describe('RepeatedFailureLog', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // One problem, one signal: first failure at warn, stuck once at error, silent in between.
  it('warns on the first failure, stays silent on repeats, then errors once when stuck', () => {
    vi.useFakeTimers();
    const { log, logger } = create(STUCK_AFTER_MS);

    log.failed('a', { id: 'a' });
    log.failed('a', { id: 'a' });
    vi.advanceTimersByTime(STUCK_AFTER_MS);
    log.failed('a', { id: 'a' });
    vi.advanceTimersByTime(STUCK_AFTER_MS);
    log.failed('a', { id: 'a' });

    expect(logger.warn).toHaveBeenCalledExactlyOnceWith({ id: 'a' }, MESSAGE);
    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      { id: 'a', stuck: true, failingForMs: STUCK_AFTER_MS, repeats: 2 },
      MESSAGE,
    );
  });

  it('tracks keys separately and starts a new episode after success', () => {
    vi.useFakeTimers();
    const { log, logger } = create(STUCK_AFTER_MS);

    log.failed('a', {});
    log.failed('b', {});
    vi.advanceTimersByTime(1_000);
    expect(log.succeeded('a')).toBe(1_000);
    expect(log.succeeded('a')).toBeUndefined();
    log.failed('a', {});

    expect(logger.warn).toHaveBeenCalledTimes(3);
  });

  it('reports an already-old failure once, at error only, using the durable start time', () => {
    vi.useFakeTimers();
    const { log, logger } = create(STUCK_AFTER_MS);
    const since = new Date(Date.now() - 2 * STUCK_AFTER_MS);

    log.failed('a', {}, since);
    log.failed('a', {}, since);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('never errors without a stuck threshold', () => {
    vi.useFakeTimers();
    const { log, logger } = create(undefined);

    log.failed('a', {});
    vi.advanceTimersByTime(365 * 24 * 60 * 60 * 1_000);
    log.failed('a', {});

    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
  });

  function create(stuckAfterMs: number | undefined) {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const log = new RepeatedFailureLog(logger as unknown as PinoLogger, {
      message: MESSAGE,
      ...(stuckAfterMs === undefined ? {} : { stuckAfterMs }),
    });
    return { log, logger };
  }
});
