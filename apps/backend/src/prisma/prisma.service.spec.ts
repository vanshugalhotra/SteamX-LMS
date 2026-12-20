import { Injectable, type BeforeApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import type { Env } from '../config/env.schema.js';
import { buildSlowQueryLog, PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  const createConfig = () =>
    new ConfigService<Env, true>({
      NODE_ENV: 'test',
      PORT: 3333,
      LOG_LEVEL: 'silent',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
      CORS_ORIGINS: [],
      SWAGGER_ENABLED: false,
    });

  const createLogger = () => new PinoLogger({ pinoHttp: { level: 'silent' } });

  // One event, one line: the failure is not logged here; main.ts logs it once at fatal, and the
  // wrapped message names the dependency while keeping the driver error as the cause.
  it('throws a named error with the connection error as cause, closes its pool, and does not log', async () => {
    const poolEnd = vi.spyOn(Pool.prototype, 'end');
    const logger = createLogger();
    const logError = vi.spyOn(logger, 'error');
    const prisma = new PrismaService(createConfig(), logger);

    try {
      const error = await prisma.onModuleInit().catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe('Failed to connect to PostgreSQL');
      expect(String((error as Error).cause)).toMatch(
        /P1001|Can't reach database server|ECONNREFUSED/,
      );
      expect(poolEnd).toHaveBeenCalledOnce();
      expect(logError).not.toHaveBeenCalled();
    } finally {
      poolEnd.mockRestore();
      logError.mockRestore();
    }
  });

  it('builds bounded slow-query fields without parameters', () => {
    const query = `SELECT * FROM users WHERE email = $1 ${'x'.repeat(700)}`;
    const fields = buildSlowQueryLog(query, 1_001, 'postgres');

    expect(fields).toMatchObject({
      durationMs: 1_001,
      operation: 'SELECT',
      target: 'postgres',
    });
    expect(fields?.sql).toHaveLength(500);
    expect(fields).not.toHaveProperty('params');
  });

  it('does not build slow-query fields at or below the threshold', () => {
    expect(buildSlowQueryLog('SELECT 1', 1_000, 'postgres')).toBeUndefined();
  });

  it('disconnects Prisma and closes its pool during shutdown', async () => {
    const logger = createLogger();
    const logInfo = vi.spyOn(logger, 'info');
    const prisma = new PrismaService(createConfig(), logger);
    const disconnect = vi.spyOn(prisma, '$disconnect').mockResolvedValue();
    const poolEnd = vi.spyOn(Pool.prototype, 'end').mockResolvedValue();

    try {
      await prisma.onApplicationShutdown();

      expect(disconnect).toHaveBeenCalledOnce();
      expect(poolEnd).toHaveBeenCalledOnce();
      expect(logInfo).toHaveBeenCalledWith('Disconnected from PostgreSQL');
    } finally {
      disconnect.mockRestore();
      poolEnd.mockRestore();
      logInfo.mockRestore();
    }
  });

  // Schedulers stop in beforeApplicationShutdown and Nest closes HTTP after it; the DB must outlive both.
  it('keeps the database open until the last shutdown step', async () => {
    const disconnect = vi.spyOn(PrismaService.prototype, '$disconnect').mockResolvedValue();
    const poolEnd = vi.spyOn(Pool.prototype, 'end').mockResolvedValue();
    const closedBeforeSchedulersStopped: boolean[] = [];

    @Injectable()
    class SchedulerProbe implements BeforeApplicationShutdown {
      beforeApplicationShutdown(): void {
        closedBeforeSchedulersStopped.push(disconnect.mock.calls.length > 0);
      }
    }

    try {
      const moduleRef = await Test.createTestingModule({
        providers: [
          PrismaService,
          SchedulerProbe,
          { provide: ConfigService, useValue: createConfig() },
          { provide: PinoLogger, useValue: createLogger() },
        ],
      }).compile();

      await moduleRef.close();

      expect(closedBeforeSchedulersStopped).toEqual([false]);
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      disconnect.mockRestore();
      poolEnd.mockRestore();
    }
  });
});
