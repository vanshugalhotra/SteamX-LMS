/** Performs time-bounded dependency checks for the readiness endpoint. */
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RepeatedFailures } from '../common/repeated-failures.js';
import { PrismaService } from '../prisma/prisma.service.js';

const RESPONSE_TIMEOUT_MS = 2_000;
const STATEMENT_TIMEOUT_MS = 1_500;
const CONNECTION_WAIT_MS = 1_000;
const DATABASE_CHECK = 'database';

/** Runs bounded readiness checks for dependencies required to serve requests. */
@Injectable()
export class HealthService {
  // Probes run every few seconds. A database outage is raised at error by failing requests and
  // background jobs, so the probe only marks when readiness was lost and when it came back.
  private readonly failures = new RepeatedFailures();

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(HealthService.name);
  }

  /** Returns false when the database check fails or exceeds its deadline; logs only state changes. */
  async isDatabaseReady(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Database readiness check timed out')),
          RESPONSE_TIMEOUT_MS,
        );
      });

      await Promise.race([this.runDatabaseCheck(), timeout]);
      const failingForMs = this.failures.resolve(DATABASE_CHECK);
      if (failingForMs !== undefined) {
        this.logger.info({ failingForMs }, 'Database readiness check recovered');
      }
      return true;
    } catch (error) {
      if (this.failures.record(DATABASE_CHECK)?.kind === 'first') {
        this.logger.warn({ err: error }, 'Database readiness check failed');
      }
      return false;
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  /** Uses a transaction-local timeout so a readiness probe cannot run an unbounded query. */
  private async runDatabaseCheck(): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
        await tx.$queryRaw`SELECT 1`;
      },
      { maxWait: CONNECTION_WAIT_MS, timeout: RESPONSE_TIMEOUT_MS },
    );
  }
}
