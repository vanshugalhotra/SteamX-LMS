/** Configures and manages the shared Prisma client and PostgreSQL connection pool. */
import { PrismaPg } from '@prisma/adapter-pg';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.schema.js';

const IDLE_TIMEOUT_MS = 30_000;
const MAX_LIFETIME_SECONDS = 1_800;
const IDLE_IN_TRANSACTION_TIMEOUT_MS = 30_000;
const SLOW_QUERY_MS = 1_000;

type PrismaEventClient = {
  $on(
    event: 'warn' | 'error' | 'query',
    callback: (event: { target?: string; query?: string; duration?: number }) => void,
  ): void;
};

/** Owns the PostgreSQL pool and Prisma client for the lifetime of the Nest application. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor(
    config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    const pool = new Pool({
      connectionString: config.get('DATABASE_URL', { infer: true }),
      max: config.get('DB_POOL_MAX', { infer: true }),
      connectionTimeoutMillis: config.get('DB_CONNECTION_TIMEOUT_MS', { infer: true }),
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
      maxLifetimeSeconds: MAX_LIFETIME_SECONDS,
      statement_timeout: config.get('DB_STATEMENT_TIMEOUT_MS', { infer: true }),
      idle_in_transaction_session_timeout: IDLE_IN_TRANSACTION_TIMEOUT_MS,
      keepAlive: true,
      application_name: 'steamx-api',
    });

    super({
      adapter: new PrismaPg(pool),
      log: [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
        { emit: 'event', level: 'query' },
      ],
    });
    this.pool = pool;
    this.logger.setContext(PrismaService.name);

    const eventClient = this as unknown as PrismaEventClient;

    eventClient.$on('warn', (event) => {
      this.logger.warn({ target: event.target }, 'Prisma warning');
    });
    eventClient.$on('error', (event) => {
      this.logger.error({ target: event.target }, 'Prisma error');
    });
    eventClient.$on('query', (event) => {
      if (typeof event.duration !== 'number' || event.duration <= SLOW_QUERY_MS) return;
      if (typeof event.query !== 'string') return;
      const operation = event.query
        .match(/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)?.[1]
        ?.toUpperCase();
      const sql = event.query.replace(/\s+/g, ' ').trim();
      this.logger.warn(
        {
          durationMs: event.duration,
          ...(operation ? { operation } : {}),
          target: event.target,
          sql,
        },
        'Slow Prisma query',
      );
    });

    // Without this listener, a dropped idle connection crashes the process.
    this.pool.on('error', (err) => {
      this.logger.error({ err }, 'Idle PostgreSQL client error');
    });
  }

  /** Fails application startup when the database cannot be reached. */
  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1`;
      this.logger.info('Connected to PostgreSQL');
    } catch (error) {
      this.logger.error({ err: error }, 'Failed to connect to PostgreSQL');
      await this.close();
      throw error;
    }
  }

  /** Closes both Prisma and the underlying pool during application shutdown. */
  async onModuleDestroy(): Promise<void> {
    await this.close();
    this.logger.info('Disconnected from PostgreSQL');
  }

  /** Attempts both close operations so a Prisma disconnect failure does not leak the pool. */
  private async close(): Promise<void> {
    try {
      await this.$disconnect();
    } catch (err) {
      this.logger.error({ err }, 'Failed to disconnect Prisma');
    }
    try {
      await this.pool.end();
    } catch (err) {
      this.logger.error({ err }, 'Failed to close PostgreSQL pool');
    }
  }
}
