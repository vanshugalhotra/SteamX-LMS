import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import type { INestApplication } from '@nestjs/common';
import { validateEnv, type Env } from '../../src/config/env.schema.js';
import { mapPrismaError } from '../../src/common/errors/prisma-error.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { getTestDatabaseUrl } from '../support/setup/setup-env.js';

describe('database pool exhaustion (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const environment: Env = validateEnv({
      ...process.env,
      NODE_ENV: 'test',
      DB_POOL_MAX: '1',
    });
    app = await createTestApp(undefined, undefined, environment);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('reports the real pool timeout and its HTTP status when the only connection is occupied', async () => {
    const prisma = app.get(PrismaService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const origin = config.get('CORS_ORIGINS', { infer: true })[0];
    expect(config.get('DB_POOL_MAX', { infer: true })).toBe(1);
    if (!origin) {
      throw new Error('Pool exhaustion E2E test requires a configured CORS_ORIGINS entry.');
    }

    const observer = new Pool({ connectionString: getTestDatabaseUrl() });
    const activeConnection = Promise.resolve(prisma.$queryRaw`SELECT pg_sleep(12)`);
    try {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const activeBefore = await observer.query(
        "SELECT count(*)::int AS count FROM pg_stat_activity WHERE application_name = 'steamx-api' AND state = 'active' AND query LIKE '%pg_sleep%'",
      );
      expect(activeBefore.rows[0]?.count).toBe(1);
      const [poolError, transactionError, response] = await Promise.all([
        prisma.$queryRaw`SELECT 1`.then(
          () => undefined,
          (error: unknown) => error,
        ),
        // Transactions give up earlier than plain queries and with a different Prisma error.
        prisma
          .$transaction((tx) => tx.$queryRaw`SELECT 1`)
          .then(
            () => undefined,
            (error: unknown) => error,
          ),
        request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('Origin', origin)
          .send({ steamxId: 'LOADTEST1', password: 'NotARealPassword123!' }),
      ]);
      expect(poolError instanceof Error ? poolError.constructor.name : typeof poolError).toBe(
        'Error',
      );
      expect(poolError).toMatchObject({
        message: 'timeout exceeded when trying to connect',
      });
      expect(transactionError).toMatchObject({ code: 'P2028' });
      expect(mapPrismaError(transactionError)?.getResponse()).toMatchObject({
        code: 'DATABASE_UNAVAILABLE',
      });
      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({
        statusCode: 503,
        code: 'DATABASE_UNAVAILABLE',
        requestId: response.headers['x-request-id'],
      });
    } finally {
      await Promise.allSettled([activeConnection]);
      await observer.end();
    }
  }, 20_000);
});
