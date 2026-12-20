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
  });

  it('does not poll when polling is disabled', async () => {
    vi.useFakeTimers();
    const { scheduler, status } = await createScheduler(false);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);

    expect(status.run).not.toHaveBeenCalled();
  });

  it('polls each interval and logs changed results as mediaconvert-status-poller', async () => {
    vi.useFakeTimers();
    const { scheduler, status, logger } = await createScheduler(true, {
      run: vi.fn().mockResolvedValue({ ...IDLE_RESULT, checked: 1, completed: 1 }),
    });

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(status.run).toHaveBeenCalledOnce();
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'mediaconvert-status-poller', completed: 1 }),
      'Scheduled job completed',
    );
    scheduler.beforeApplicationShutdown();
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
