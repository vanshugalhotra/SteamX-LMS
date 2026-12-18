import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './config/env.schema.js';
import { exitOnFatalError, toError } from './logging/fatal-error.js';

export function registerProcessErrorHandlers(
  getLogger: () => PinoLogger<string> | undefined,
): void {
  process.on('uncaughtException', (error) => exitOnFatalError(getLogger(), error));
  process.on('unhandledRejection', (reason) =>
    exitOnFatalError(getLogger(), toError(reason, 'Unhandled rejection')),
  );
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
  // abortOnError: false sends module-construction failures to the catch below instead of Nest's
  // plain-text log and exit; autoFlushLogs: false keeps Nest from printing that same error again.
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    autoFlushLogs: false,
    abortOnError: false,
  });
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
  exitOnFatalError(activeLogger, toError(error, 'Bootstrap failed'));
});
