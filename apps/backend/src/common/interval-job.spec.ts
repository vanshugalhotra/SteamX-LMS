import type { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { IntervalJob } from './interval-job.js';
import type { IntervalJobRun } from './interval-job.js';

const INTERVAL_MS = 300_000;
const IDLE: IntervalJobRun = { changed: false, counts: { done: 0 } };

describe('IntervalJob', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs the first time after one interval and waits for each run before scheduling the next', async () => {
    vi.useFakeTimers();
    let finishFirst!: (value: IntervalJobRun) => void;
    const first = new Promise<IntervalJobRun>((resolve) => {
      finishFirst = resolve;
    });
    const { job, run } = createJob(vi.fn().mockReturnValueOnce(first).mockResolvedValue(IDLE));

    job.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(1);

    finishFirst(IDLE);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    job.stop();
  });

  it('warns on a failed run with job, runId and duration, and keeps scheduling', async () => {
    vi.useFakeTimers();
    const { job, run, logger } = createJob(
      vi.fn().mockRejectedValueOnce(new Error('transient')).mockResolvedValue(IDLE),
    );

    job.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn.mock.calls[0]?.[0]).toMatchObject({
      job: 'test-job',
      runId: expect.stringMatching(/^[0-9a-f]{8}$/i),
      err: expect.anything(),
      durationMs: expect.any(Number),
    });

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'test-job', failingForMs: expect.any(Number) }),
      'Scheduled job recovered',
    );
    job.stop();
  });

  // One problem, one signal: a job failing every run must not write a line per run.
  it('logs a job that keeps failing once at warn, then once at error when stuck', async () => {
    vi.useFakeTimers();
    const { job, logger } = createJob(vi.fn().mockRejectedValue(new Error('database down')));

    job.start();
    // 300 s interval: the 15 min threshold is reached three runs after the first failure.
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 10);

    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        job: 'test-job',
        stuck: true,
        failingForMs: 3 * INTERVAL_MS,
        repeats: 3,
      }),
      'Scheduled job failed',
    );
    job.stop();
  });

  it('logs idle runs at debug and runs that changed something at info, with their counts', async () => {
    vi.useFakeTimers();
    const { job, logger } = createJob(
      vi
        .fn()
        .mockResolvedValueOnce(IDLE)
        .mockResolvedValue({ changed: true, counts: { done: 3 } }),
    );

    job.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.debug).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'test-job', done: 0, durationMs: expect.any(Number) }),
      'Scheduled job completed with no changes',
    );

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        job: 'test-job',
        runId: expect.stringMatching(/^[0-9a-f]{8}$/i),
        done: 3,
      }),
      'Scheduled job completed',
    );
    job.stop();
  });

  it('does not reschedule a run that is still going when stopped', async () => {
    vi.useFakeTimers();
    let finishFirst!: (value: IntervalJobRun) => void;
    const first = new Promise<IntervalJobRun>((resolve) => {
      finishFirst = resolve;
    });
    const { job, run } = createJob(vi.fn().mockReturnValue(first));

    job.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    job.stop();
    finishFirst(IDLE);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(run).toHaveBeenCalledOnce();
  });

  it('starts only once and unrefs its timer', () => {
    const unref = vi.fn();
    const setTimeoutSpy = vi
      .spyOn(globalThis, 'setTimeout')
      .mockReturnValue({ unref } as unknown as NodeJS.Timeout);
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => undefined);
    const { job } = createJob(vi.fn().mockResolvedValue(IDLE));

    job.start();
    job.start();

    expect(setTimeoutSpy).toHaveBeenCalledOnce();
    expect(unref).toHaveBeenCalledOnce();
    job.stop();
  });

  function createJob(run: ReturnType<typeof vi.fn>) {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      runInContext: vi.fn(async (fn: () => unknown) => await fn()),
    };
    const job = new IntervalJob({
      job: 'test-job',
      intervalMs: INTERVAL_MS,
      logger: logger as unknown as PinoLogger,
      run: run as () => Promise<IntervalJobRun>,
    });
    return { job, run, logger };
  }
});
