import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './config/env.schema.js';

export function registerProcessErrorHandlers(logger: PinoLogger<string>): void {
  const exitAfterFlush = (error: Error): void => {
    logger.fatal({ err: error }, 'Fatal process error');
    logger.logger.flush(() => process.exit(1));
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
  const port = config.get('PORT', { infer: true });

  registerProcessErrorHandlers(logger);

  await app.listen(port);
  logStartup(logger, config, port);
}
await bootstrap();
