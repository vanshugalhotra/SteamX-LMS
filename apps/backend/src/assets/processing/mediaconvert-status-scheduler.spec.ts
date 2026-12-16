import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { MEDIACONVERT_POLL_INTERVAL_SECONDS } from '../../config/app-constants.js';
import { MediaConvertStatusScheduler } from './mediaconvert-status-scheduler.js';
import { MediaConvertStatusService } from './mediaconvert-status.service.js';

const INTERVAL_MS = MEDIACONVERT_POLL_INTERVAL_SECONDS * 1_000;
const IDLE_RESULT = { checked: 0, completed: 0, failed: 0, unchanged: 0, errors: 0 };

describe('MediaConvertStatusScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not poll when polling is disabled', async () => {
    vi.useFakeTimers();
    const { scheduler, status } = await createScheduler(false);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);

    expect(status.run).not.toHaveBeenCalled();
  });

  it('polls after each interval and keeps polling after a failed run', async () => {
    vi.useFakeTimers();
    const { scheduler, status, logger } = await createScheduler(true, {
      run: vi.fn().mockRejectedValueOnce(new Error('transient')).mockResolvedValue(IDLE_RESULT),
    });

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS - 1);
    expect(status.run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(status.run).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0]?.[0]).toMatchObject({
      job: 'mediaconvert-status-poller',
      err: expect.anything(),
    });

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(status.run).toHaveBeenCalledTimes(2);
    scheduler.onApplicationShutdown();
  });

  it('never overlaps a slow poll with the next one', async () => {
    vi.useFakeTimers();
    let finishFirst!: (value: typeof IDLE_RESULT) => void;
    const first = new Promise<typeof IDLE_RESULT>((resolve) => {
      finishFirst = resolve;
    });
    const { scheduler, status } = await createScheduler(true, {
      run: vi.fn().mockReturnValueOnce(first).mockResolvedValue(IDLE_RESULT),
    });

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);
    expect(status.run).toHaveBeenCalledTimes(1);

    finishFirst(IDLE_RESULT);
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(status.run).toHaveBeenCalledTimes(2);
    scheduler.onApplicationShutdown();
  });

  it('logs info only when a poll changed or failed something', async () => {
    vi.useFakeTimers();
    const { scheduler, logger } = await createScheduler(true, {
      run: vi
        .fn()
        .mockResolvedValueOnce(IDLE_RESULT)
        .mockResolvedValue({ ...IDLE_RESULT, checked: 1, completed: 1 }),
    });

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(logger.info).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'mediaconvert-status-poller', completed: 1 }),
      expect.any(String),
    );
    scheduler.onApplicationShutdown();
  });

  it('stops scheduling after shutdown', async () => {
    vi.useFakeTimers();
    const { scheduler, status } = await createScheduler(true);

    scheduler.onApplicationBootstrap();
    scheduler.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);

    expect(status.run).not.toHaveBeenCalled();
  });

  async function createScheduler(
    enabled: boolean,
    status: { run: ReturnType<typeof vi.fn> } = { run: vi.fn().mockResolvedValue(IDLE_RESULT) },
  ) {
    const logger = {
      setContext: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
      runInContext: vi.fn(async (fn: () => unknown) => await fn()),
    };
    const module = await Test.createTestingModule({
      providers: [
        MediaConvertStatusScheduler,
        { provide: MediaConvertStatusService, useValue: status },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => (key === 'mediaConvert' ? { pollEnabled: enabled } : undefined),
          },
        },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();

    return { scheduler: module.get(MediaConvertStatusScheduler), status, logger };
  }
});
