import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './config/env.schema.js';
import { scrubErrorText } from './logging/serialize-error.js';

export function registerProcessErrorHandlers(
  getLogger: () => PinoLogger<string> | undefined,
): void {
  const exitAfterFlush = (error: Error): void => {
    const logger = getLogger();
    if (logger) {
      logger.fatal({ err: error }, 'Fatal process error');
      logger.logger.flush(() => process.exit(1));
      return;
    }
    process.stderr.write(
      `Fatal process error ${error.name}: ${scrubErrorText(error.message)}\n`,
    );
    process.exit(1);
  };

  process.on('uncaughtException', (error) => exitAfterFlush(error));
  process.on('unhandledRejection', (reason) => {
    const error =
      reason instanceof Error
        ? reason
        : new Error(typeof reason === 'string' ? reason : 'Unhandled rejection');
    exitAfterFlush(error);
  });
}

export function logStartup(
  logger: PinoLogger<string>,
  config: ConfigService<Env, true>,
  port: number,
): void {
  logger.info(
    {
      version: config.get('GIT_SHA', { infer: true }),
      env: config.get('NODE_ENV', { infer: true }),
      port,
      logLevel: config.get('LOG_LEVEL', { infer: true }),
    },
    'Server started',
  );
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const logger = await app.resolve(PinoLogger);
  activeLogger = logger;
  const port = config.get('PORT', { infer: true });

  await app.listen(port);
  logStartup(logger, config, port);
}

let activeLogger: PinoLogger<string> | undefined;
registerProcessErrorHandlers(() => activeLogger);

bootstrap().catch((error: unknown) => {
  const normalized =
    error instanceof Error
      ? error
      : new Error(typeof error === 'string' ? error : 'Bootstrap failed');
  const logger = activeLogger;
  if (logger) {
    logger.fatal({ err: normalized }, 'Fatal process error');
    logger.logger.flush(() => process.exit(1));
    return;
  }
  process.stderr.write(
    `Fatal process error ${normalized.name}: ${scrubErrorText(normalized.message)}\n`,
  );
  process.exit(1);
});
