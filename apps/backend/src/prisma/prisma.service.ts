/** Configures and manages the shared Prisma client and PostgreSQL connection pool. */
import { PrismaPg } from '@prisma/adapter-pg';
import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.schema.js';
import {
  DB_CONNECTION_TIMEOUT_MILLISECONDS,
  DB_STATEMENT_TIMEOUT_MILLISECONDS,
} from '../config/app-constants.js';

const IDLE_TIMEOUT_MS = 30_000;
const MAX_LIFETIME_SECONDS = 1_800;
const IDLE_IN_TRANSACTION_TIMEOUT_MS = 30_000;
const SLOW_QUERY_MS = 1_000;
const MAX_LOGGED_SQL_LENGTH = 500;

type PrismaEventClient = {
  $on(
    event: 'warn' | 'query',
    callback: (event: { target?: string; query?: string; duration?: number }) => void,
  ): void;
};

export function buildSlowQueryLog(
  query: string,
  duration: number,
  target?: string,
): { durationMs: number; operation?: string; target?: string; sql: string } | undefined {
  if (duration <= SLOW_QUERY_MS) return undefined;
  const operation = query.match(/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)?.[1]?.toUpperCase();
  const sql = query.replace(/\s+/g, ' ').trim().slice(0, MAX_LOGGED_SQL_LENGTH);
  return {
    durationMs: duration,
    ...(operation ? { operation } : {}),
    ...(target ? { target } : {}),
    sql,
  };
}

/** Owns the PostgreSQL pool and Prisma client for the lifetime of the Nest application. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: Pool;

  constructor(
    config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    const logLevel = config.get('LOG_LEVEL', { infer: true });
    const pool = new Pool({
      connectionString: config.get('DATABASE_URL', { infer: true }),
      max: config.get('DB_POOL_MAX', { infer: true }),
      connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MILLISECONDS,
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
      maxLifetimeSeconds: MAX_LIFETIME_SECONDS,
      statement_timeout: DB_STATEMENT_TIMEOUT_MILLISECONDS,
      idle_in_transaction_session_timeout: IDLE_IN_TRANSACTION_TIMEOUT_MS,
      keepAlive: true,
      application_name: 'steamx-api',
    });

    super({
      adapter: new PrismaPg(pool),
      // No 'error' event: Prisma emits it for every failed query, including the unique and FK
      // violations the app maps to 409/404. Real failures are thrown and logged once by the caller.
      log: [
        { emit: 'event', level: 'warn' },
        // For local debugging. Deployed databases log slow statements themselves (RDS PostgreSQL log).
        ...(['debug', 'trace'].includes(logLevel)
          ? [{ emit: 'event' as const, level: 'query' as const }]
          : []),
      ],
    });
    this.pool = pool;
    this.logger.setContext(PrismaService.name);

    const eventClient = this as unknown as PrismaEventClient;

    eventClient.$on('warn', (event) => {
      this.logger.warn({ target: event.target }, 'Prisma warning');
    });
    eventClient.$on('query', (event) => {
      if (typeof event.duration !== 'number' || event.duration <= SLOW_QUERY_MS) return;
      if (typeof event.query !== 'string') return;
      const fields = buildSlowQueryLog(event.query, event.duration, event.target);
      if (!fields) return;
      this.logger.warn(fields, 'Slow Prisma query');
    });

    // Without this listener, a dropped idle connection crashes the process. pg discards the client
    // and the next query reconnects; if the database stays down, requests and jobs log at error.
    this.pool.on('error', (err) => {
      this.logger.warn({ err }, 'Idle PostgreSQL client error');
    });
  }

  /**
   * Fails application startup when the database cannot be reached. Not logged here: main.ts logs
   * the startup failure once, and the wrapped message names the dependency.
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1`;
      this.logger.info('Connected to PostgreSQL');
    } catch (error) {
      await this.close();
      throw new Error('Failed to connect to PostgreSQL', { cause: error });
    }
  }

  /**
   * Closes Prisma and the pool in the last shutdown step, after the HTTP server has drained and the
   * schedulers have stopped. `onModuleDestroy` would run before both and fail in-flight work.
   */
  async onApplicationShutdown(): Promise<void> {
    await this.close();
    this.logger.info('Disconnected from PostgreSQL');
  }

  /**
   * Attempts both close operations so a Prisma disconnect failure does not leak the pool.
   * Failures are warnings: the process is stopping and nothing is left to fix.
   */
  private async close(): Promise<void> {
    try {
      await this.$disconnect();
    } catch (err) {
      this.logger.warn({ err }, 'Failed to disconnect Prisma');
    }
    try {
      await this.pool.end();
    } catch (err) {
      this.logger.warn({ err }, 'Failed to close PostgreSQL pool');
    }
  }
}
