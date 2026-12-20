import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { CLEANUP_INTERVAL_SECONDS } from '../config/app-constants.js';
import { StorageCleanupQueueService } from './storage-cleanup-queue.service.js';
import { StorageCleanupScheduler } from './storage-cleanup-scheduler.js';

const INTERVAL_MS = CLEANUP_INTERVAL_SECONDS * 1_000;

describe('StorageCleanupScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not drain when cleanup is disabled', async () => {
    vi.useFakeTimers();
    const { scheduler, queue } = await createScheduler(false);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 2);

    expect(queue.drain).not.toHaveBeenCalled();
  });

  it('drains the queue each interval and logs its counts as storage-cleanup', async () => {
    vi.useFakeTimers();
    const { scheduler, queue, logger } = await createScheduler(true);

    scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(queue.drain).toHaveBeenCalledOnce();
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'storage-cleanup', queueDone: 2, queueFailed: 1 }),
      'Scheduled job completed',
    );
    scheduler.beforeApplicationShutdown();
  });

  async function createScheduler(enabled: boolean) {
    const queue = { drain: vi.fn().mockResolvedValue({ done: 2, failed: 1 }) };
    const logger = {
      setContext: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
      runInContext: vi.fn(async (fn: () => unknown) => await fn()),
    };
    const module = await Test.createTestingModule({
      providers: [
        StorageCleanupScheduler,
        { provide: StorageCleanupQueueService, useValue: queue },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => (key === 'cleanup' ? { enabled } : undefined) },
        },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    return { scheduler: module.get(StorageCleanupScheduler), queue, logger };
  }
});
