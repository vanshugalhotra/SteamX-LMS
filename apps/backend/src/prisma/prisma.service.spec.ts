import { ConfigService } from '@nestjs/config';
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

  it('logs and preserves the connection error while closing its pool when PostgreSQL is unreachable', async () => {
    const poolEnd = vi.spyOn(Pool.prototype, 'end');
    const logger = createLogger();
    const logError = vi.spyOn(logger, 'error');
    const prisma = new PrismaService(createConfig(), logger);

    try {
      await expect(prisma.onModuleInit()).rejects.toThrow(/P1001|Can't reach database server/);
      expect(poolEnd).toHaveBeenCalledOnce();
      expect(logError).toHaveBeenCalledWith(
        expect.objectContaining({ err: expect.anything() }),
        'Failed to connect to PostgreSQL',
      );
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
      await prisma.onModuleDestroy();

      expect(disconnect).toHaveBeenCalledOnce();
      expect(poolEnd).toHaveBeenCalledOnce();
      expect(logInfo).toHaveBeenCalledWith('Disconnected from PostgreSQL');
    } finally {
      disconnect.mockRestore();
      poolEnd.mockRestore();
      logInfo.mockRestore();
    }
  });
});
