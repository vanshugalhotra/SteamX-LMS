import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { validateEnv } from '../config/env.schema.js';
import type { Env } from '../config/env.schema.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

const VALID_SECRET = 'test-auth-secret-with-at-least-thirty-two-characters';

describe('HealthController', () => {
  it('includes the configured image tag in the liveness response', async () => {
    const config = new ConfigService<Env, true>(
      validateEnv({
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms_test',
        AWS_REGION: 'ap-south-1',
        S3_MEDIA_BUCKET: 'media-test-bucket',
        S3_UPLOADS_BUCKET: 'uploads-test-bucket',
        MEDIACONVERT_ROLE_ARN: 'arn:aws:iam::000000000000:role/mediaconvert-test',
        MEDIA_BASE_URL: 'https://media.example.test',
        CLOUDFRONT_KEY_PAIR_ID: 'test-key-pair-id',
        CLOUDFRONT_PRIVATE_KEY: 'test-private-key',
        GIT_SHA: 'abc1234',
      }),
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthService, useValue: { isDatabaseReady: vi.fn() } },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    const controller = moduleRef.get(HealthController);

    expect(controller.getLiveness()).toEqual({ status: 'ok', version: 'abc1234' });
    await moduleRef.close();
  });
});
