import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  it('reports the database as unavailable, warning once per outage and noting recovery', async () => {
    const prisma = {
      $transaction: vi
        .fn()
        .mockRejectedValueOnce(new Error('Database connection failed'))
        .mockRejectedValueOnce(new Error('Database connection failed'))
        .mockResolvedValue(undefined),
    };
    const logger = { setContext: vi.fn(), warn: vi.fn(), info: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prisma },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(HealthService);

    await expect(service.isDatabaseReady()).resolves.toBe(false);
    await expect(service.isDatabaseReady()).resolves.toBe(false);
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      'Database readiness check failed',
    );
    await expect(service.isDatabaseReady()).resolves.toBe(true);
    expect(logger.info).toHaveBeenCalledWith(
      { failingForMs: expect.any(Number) },
      'Database readiness check recovered',
    );
    await moduleRef.close();
  });
});
