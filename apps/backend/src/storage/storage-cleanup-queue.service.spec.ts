import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageCleanupQueueService } from './storage-cleanup-queue.service.js';
import { StorageService } from './storage.service.js';

describe('StorageCleanupQueueService', () => {
  it('does not count an entry completed by another worker', async () => {
    const prisma = {
      storageCleanupQueue: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: 'entry-id', objectKey: 'assets/test/object', isPrefix: false },
          ]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const storage = {
      deleteObject: vi.fn().mockResolvedValue(undefined),
      deleteByPrefix: vi.fn().mockResolvedValue(0),
    };
    const logger = { setContext: vi.fn(), error: vi.fn() };
    const module = await Test.createTestingModule({
      providers: [
        StorageCleanupQueueService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'storage.uploadUrlTtlSeconds' ? 900 : key === 'cleanup.batchSize' ? 50 : 0,
          },
        },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();

    await expect(module.get(StorageCleanupQueueService).drain()).resolves.toEqual({
      done: 0,
      failed: 0,
      skipped: 0,
    });
    expect(prisma.storageCleanupQueue.updateMany).toHaveBeenCalledOnce();
    await module.close();
  });
});
