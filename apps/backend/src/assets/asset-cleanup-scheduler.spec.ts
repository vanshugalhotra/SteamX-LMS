import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { CLEANUP_INTERVAL_SECONDS } from '../config/app-constants.js';
import { AssetCleanupScheduler } from './asset-cleanup-scheduler.js';
import { AssetCleanupService } from './asset-cleanup.service.js';

const INTERVAL_MS = CLEANUP_INTERVAL_SECONDS * 1_000;

describe('AssetCleanupScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not run when cleanup is disabled', async () => {
    vi.useFakeTimers();
    const { scheduler, cleanup } = await createScheduler(false);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 2);

    expect(cleanup.run).not.toHaveBeenCalled();
  });

  it('runs asset cleanup each interval and logs its counts as asset-cleanup', async () => {
    vi.useFakeTimers();
    const { scheduler, cleanup, logger } = await createScheduler(true);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(cleanup.run).toHaveBeenCalledOnce();
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        job: 'asset-cleanup',
        staleFilesDeleted: 1,
        ghostAssetsDeleted: 0,
      }),
      'Scheduled job completed',
    );
    scheduler.onApplicationShutdown();
  });

  async function createScheduler(enabled: boolean) {
    const cleanup = {
      run: vi
        .fn()
        .mockResolvedValue({
          stuckProcessingFailed: 0,
          staleFilesDeleted: 1,
          ghostAssetsDeleted: 0,
        }),
    };
    const logger = {
      setContext: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
      runInContext: vi.fn(async (fn: () => unknown) => await fn()),
    };
    const module = await Test.createTestingModule({
      providers: [
        AssetCleanupScheduler,
        { provide: AssetCleanupService, useValue: cleanup },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => (key === 'cleanup' ? { enabled } : undefined) },
        },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    return { scheduler: module.get(AssetCleanupScheduler), cleanup, logger };
  }
});
