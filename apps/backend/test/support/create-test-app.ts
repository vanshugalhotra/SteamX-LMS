import type { INestApplication, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { MediaConvertClient } from '@aws-sdk/client-mediaconvert';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import type { Env } from '../../src/config/env.schema.js';
import type { DestinationStream } from 'pino';
import { PINO_HTTP_STREAM, setPinoHttpStreamForTests } from '../../src/logging/logging.module.js';
import { StorageService } from '../../src/storage/storage.service.js';
import { InMemoryStorageService } from './in-memory-storage.service.js';

export async function createTestApp(
  rootModule: Type<unknown> = AppModule,
  mediaConvertClient?: MediaConvertClient,
  environment?: Env,
  logStream?: DestinationStream,
): Promise<INestApplication> {
  const storage = new InMemoryStorageService();
  const builder = Test.createTestingModule({ imports: [rootModule] })
    .overrideProvider(StorageService)
    .useValue(storage);
  if (environment) {
    builder.overrideProvider(ConfigService).useValue(new ConfigService<Env, true>(environment));
  }
  if (mediaConvertClient) {
    builder.overrideProvider(MediaConvertClient).useValue(mediaConvertClient);
  }
  if (logStream) {
    setPinoHttpStreamForTests(logStream);
    builder.overrideProvider(PINO_HTTP_STREAM).useValue(logStream);
  }
  const moduleFixture = await builder.compile();
  const app = moduleFixture.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function getTestStorageService(app: INestApplication): InMemoryStorageService {
  return app.get<InMemoryStorageService>(StorageService);
}
