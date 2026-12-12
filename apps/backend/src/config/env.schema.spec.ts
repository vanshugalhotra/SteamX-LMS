import { validateEnv } from './env.schema.js';

const VALID_SECRET = 'test-auth-secret-with-at-least-thirty-two-characters';
const MEDIA_CONFIG = {
  MEDIACONVERT_ROLE_ARN: 'arn:aws:iam::000000000000:role/mediaconvert-test',
  MEDIA_BASE_URL: 'https://media.example.test',
  CLOUDFRONT_KEY_PAIR_ID: 'test-key-pair-id',
  CLOUDFRONT_PRIVATE_KEY: 'test-private-key',
};

const STORAGE_CONFIG = {
  AWS_REGION: 'ap-south-1',
  S3_MEDIA_BUCKET: 'media-test-bucket',
  S3_UPLOADS_BUCKET: 'uploads-test-bucket',
  ...MEDIA_CONFIG,
};

describe('validateEnv', () => {
  it('applies defaults and transforms environment values', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      PORT: '4300',
      CORS_ORIGINS: 'http://localhost:5173, https://steamx.example',
    });

    expect(env).toEqual({
      NODE_ENV: 'development',
      GIT_SHA: 'dev',
      PORT: 4300,
      LOG_LEVEL: 'info',
      DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      DB_POOL_MAX: 10,
      DB_CONNECTION_TIMEOUT_MS: 5_000,
      DB_STATEMENT_TIMEOUT_MS: 15_000,
      THROTTLE_USER_PER_MIN: 120,
      THROTTLE_IP_PER_MIN: 300,
      THROTTLE_LOGIN_PER_MIN: 10,
      AUTH_JWT_SECRET: VALID_SECRET,
      AUTH_TOKEN_TTL_SECONDS: 86_400,
      CORS_ORIGINS: ['http://localhost:5173', 'https://steamx.example'],
      SWAGGER_ENABLED: true,
      storage: {
        region: 'ap-south-1',
        mediaBucket: 'media-test-bucket',
        uploadsBucket: 'uploads-test-bucket',
        accessKeyId: undefined,
        secretAccessKey: undefined,
        uploadUrlTtlSeconds: 900,
      },
      mediaConvert: {
        roleArn: STORAGE_CONFIG.MEDIACONVERT_ROLE_ARN,
        hlsSegmentSeconds: 6,
        hlsRenditions: [720, 480],
        pollEnabled: true,
        pollIntervalSeconds: 30,
        processingTimeoutMinutes: 120,
      },
      mediaPlayback: {
        baseUrl: 'https://media.example.test',
        keyPairId: STORAGE_CONFIG.CLOUDFRONT_KEY_PAIR_ID,
        privateKey: STORAGE_CONFIG.CLOUDFRONT_PRIVATE_KEY,
        cookieTtlSeconds: 7_200,
      },
      cleanup: {
        enabled: true,
        intervalSeconds: 300,
        batchSize: 50,
        assetStaleFileAfterHours: 24,
      },
      assetLimits: {
        image: 10 * 1024 * 1024,
        pdf: 50 * 1024 * 1024,
        video: 1024 * 1024 * 1024,
      },
      assetAccess: {
        imageTtlSeconds: 600,
        pdfTtlSeconds: 1800,
      },
    });
  });

  it('parses configured database pool values', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      DB_POOL_MAX: '25',
      DB_CONNECTION_TIMEOUT_MS: '8000',
    });
    expect(env.DB_POOL_MAX).toBe(25);
    expect(env.DB_CONNECTION_TIMEOUT_MS).toBe(8_000);
  });

  it('rejects a statement timeout below one second', () => {
    expect(() =>
      validateEnv({
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
        DB_STATEMENT_TIMEOUT_MS: '999',
      }),
    ).toThrow('- DB_STATEMENT_TIMEOUT_MS: must be at least 1000');
  });

  it('accepts a statement timeout of one second', () => {
    const env = validateEnv({
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      DB_STATEMENT_TIMEOUT_MS: '1000',
    });

    expect(env.DB_STATEMENT_TIMEOUT_MS).toBe(1_000);
  });

  it('rejects throttling values below one', () => {
    for (const variable of [
      'THROTTLE_USER_PER_MIN',
      'THROTTLE_IP_PER_MIN',
      'THROTTLE_LOGIN_PER_MIN',
    ] as const) {
      expect(() =>
        validateEnv({
          AUTH_JWT_SECRET: VALID_SECRET,
          DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
          [variable]: '0',
        }),
      ).toThrow(`- ${variable}:`);
    }
  });

  it('uses the supplied Git SHA as the application version', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      GIT_SHA: 'abc1234',
    });

    expect(env.GIT_SHA).toBe('abc1234');
  });

  it('parses cleanup settings and rejects values below their minimums', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: '******localhost:5432/steamx_lms',
      CLEANUP_ENABLED: 'false',
      CLEANUP_INTERVAL_SECONDS: '10',
      CLEANUP_BATCH_SIZE: '1',
      ASSET_STALE_FILE_AFTER_HOURS: '1',
    });

    expect(env.cleanup).toEqual({
      enabled: false,
      intervalSeconds: 10,
      batchSize: 1,
      assetStaleFileAfterHours: 1,
    });

    for (const invalid of [
      { CLEANUP_INTERVAL_SECONDS: '9' },
      { CLEANUP_BATCH_SIZE: '0' },
      { ASSET_STALE_FILE_AFTER_HOURS: '0' },
    ]) {
      expect(() =>
        validateEnv({
          ...STORAGE_CONFIG,
          AUTH_JWT_SECRET: VALID_SECRET,
          DATABASE_URL: '******localhost:5432/steamx_lms',
          ...invalid,
        }),
      ).toThrow('Invalid environment configuration');
    }
  });

  it('parses false as false and disables Swagger outside development', () => {
    expect(
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
        CORS_ORIGINS: 'https://steamx.example',
        SWAGGER_ENABLED: 'false',
      }).SWAGGER_ENABLED,
    ).toBe(false);

    expect(
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_lms',
      }).SWAGGER_ENABLED,
    ).toBe(false);
  });

  it('requires at least one CORS origin in production', () => {
    expect(() =>
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://localhost/steamx_lms',
      }),
    ).toThrow('- CORS_ORIGINS: must contain at least one allowed origin in production');

    expect(
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://localhost/steamx_lms',
      }).CORS_ORIGINS,
    ).toEqual([]);
  });

  it('accepts silent logging', () => {
    expect(
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: '******localhost:5432/steamx_lms',
        LOG_LEVEL: 'silent',
      }).LOG_LEVEL,
    ).toBe('silent');
  });

  it('reports every invalid or missing variable without exposing values', () => {
    const sensitiveValue = 'private-environment-value';
    let message = '';

    try {
      validateEnv({
        ...STORAGE_CONFIG,
        NODE_ENV: 'invalid',
        PORT: 'not-a-number',
        LOG_LEVEL: 'verbose',
        CORS_ORIGINS: sensitiveValue,
        SWAGGER_ENABLED: 'yes',
        DB_POOL_MAX: '51',
        DB_CONNECTION_TIMEOUT_MS: '999',
      });
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    expect(message).toContain('Invalid environment configuration');
    expect(message).toContain('NODE_ENV');
    expect(message).toContain('PORT');
    expect(message).toContain('LOG_LEVEL');
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('CORS_ORIGINS');
    expect(message).toContain('SWAGGER_ENABLED');
    expect(message).toContain('DB_POOL_MAX');
    expect(message).toContain('DB_CONNECTION_TIMEOUT_MS');
    expect(message).toContain('AUTH_JWT_SECRET');
    expect(message).not.toContain(sensitiveValue);
  });

  it('rejects a missing auth secret', () => {
    expect(() =>
      validateEnv({
        ...STORAGE_CONFIG,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
      }),
    ).toThrow('- AUTH_JWT_SECRET: is required');
  });

  it('rejects a short auth secret without exposing its value', () => {
    const shortSecret = 'short-secret';
    let message = '';

    try {
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: shortSecret,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
      });
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    expect(message).toContain('- AUTH_JWT_SECRET: must be at least 32 characters');
    expect(message).not.toContain(shortSecret);
  });

  it('defaults auth token lifetime to one day', () => {
    expect(
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
      }).AUTH_TOKEN_TTL_SECONDS,
    ).toBe(86_400);
  });

  it('defaults AWS and media settings for local development', () => {
    const requiredConfig = {
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://localhost/steamx_test',
    };
    const env = validateEnv({
      ...requiredConfig,
      AWS_REGION: '',
      S3_MEDIA_BUCKET: '',
      S3_UPLOADS_BUCKET: '',
      MEDIACONVERT_ROLE_ARN: '',
      MEDIA_BASE_URL: '',
      CLOUDFRONT_KEY_PAIR_ID: '',
      CLOUDFRONT_PRIVATE_KEY: '',
      AWS_ACCESS_KEY_ID: '',
      AWS_SECRET_ACCESS_KEY: '',
    });
    const envWithoutAwsVariables = validateEnv(requiredConfig);

    expect(env.storage).toMatchObject({
      region: 'ap-south-1',
      mediaBucket: 'steamx-local-media',
      uploadsBucket: 'steamx-local-uploads',
      accessKeyId: undefined,
      secretAccessKey: undefined,
    });
    expect(env.mediaConvert.roleArn).toBe('');
    expect(env.mediaPlayback).toMatchObject({
      baseUrl: 'https://media.example.test',
      keyPairId: '',
      privateKey: '',
    });
    expect(env.storage).toEqual(envWithoutAwsVariables.storage);
    expect(env.mediaConvert).toEqual(envWithoutAwsVariables.mediaConvert);
    expect(env.mediaPlayback).toEqual(envWithoutAwsVariables.mediaPlayback);
  });

  it('requires AWS credentials to be supplied together', () => {
    for (const credentials of [
      { AWS_ACCESS_KEY_ID: 'test-access-key' },
      { AWS_SECRET_ACCESS_KEY: 'test-secret-key' },
    ]) {
      expect(() =>
        validateEnv({
          ...STORAGE_CONFIG,
          ...credentials,
          AUTH_JWT_SECRET: VALID_SECRET,
          DATABASE_URL: 'postgresql://localhost/steamx_test',
        }),
      ).toThrow('AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must both be set or both be omitted');
    }
  });

  it.each([
    ['ASSET_ACCESS_TTL_IMAGE_SECONDS', '0'],
    ['ASSET_ACCESS_TTL_IMAGE_SECONDS', '-1'],
    ['ASSET_ACCESS_TTL_IMAGE_SECONDS', '1.5'],
    ['ASSET_ACCESS_TTL_IMAGE_SECONDS', '43201'],
    ['ASSET_ACCESS_TTL_PDF_SECONDS', '0'],
    ['ASSET_ACCESS_TTL_PDF_SECONDS', '-1'],
    ['ASSET_ACCESS_TTL_PDF_SECONDS', '1.5'],
    ['ASSET_ACCESS_TTL_PDF_SECONDS', '43201'],
    ['MEDIA_COOKIE_TTL_SECONDS', '0'],
    ['MEDIA_COOKIE_TTL_SECONDS', '-1'],
    ['MEDIA_COOKIE_TTL_SECONDS', '1.5'],
    ['MEDIA_COOKIE_TTL_SECONDS', '86401'],
  ])('rejects invalid %s value %s', (variable, value) => {
    expect(() =>
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
        [variable]: value,
      }),
    ).toThrow(`- ${variable}:`);
  });

  it('accepts the maximum media cookie TTL', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://localhost/steamx_test',
      MEDIA_COOKIE_TTL_SECONDS: '86400',
    });

    expect(env.mediaPlayback.cookieTtlSeconds).toBe(86_400);
  });

  it('parses, de-duplicates, and sorts video renditions', () => {
    const env = validateEnv({
      ...STORAGE_CONFIG,
      AUTH_JWT_SECRET: VALID_SECRET,
      DATABASE_URL: 'postgresql://localhost/steamx_test',
      VIDEO_HLS_RENDITIONS: '480, 1080,720,480',
    });

    expect(env.mediaConvert.hlsRenditions).toEqual([1080, 720, 480]);
  });

  it.each(['', '480,', '240', '720,abc'])('rejects invalid video renditions %s', (value) => {
    expect(() =>
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
        VIDEO_HLS_RENDITIONS: value,
      }),
    ).toThrow('- VIDEO_HLS_RENDITIONS:');
  });

  it.each([
    ['VIDEO_HLS_SEGMENT_SECONDS', '1'],
    ['VIDEO_HLS_SEGMENT_SECONDS', '11'],
    ['MEDIACONVERT_POLL_INTERVAL_SECONDS', '4'],
    ['VIDEO_PROCESSING_TIMEOUT_MINUTES', '0'],
  ])('rejects invalid video-processing setting %s=%s', (variable, value) => {
    expect(() =>
      validateEnv({
        ...STORAGE_CONFIG,
        AUTH_JWT_SECRET: VALID_SECRET,
        DATABASE_URL: 'postgresql://localhost/steamx_test',
        [variable]: value,
      }),
    ).toThrow(`- ${variable}:`);
  });

  it('requires all AWS and media settings in production', () => {
    for (const variable of [
      'AWS_REGION',
      'S3_MEDIA_BUCKET',
      'S3_UPLOADS_BUCKET',
      'MEDIACONVERT_ROLE_ARN',
      'MEDIA_BASE_URL',
      'CLOUDFRONT_KEY_PAIR_ID',
      'CLOUDFRONT_PRIVATE_KEY',
    ] as const) {
      const { [variable]: _omitted, ...remaining } = {
        ...STORAGE_CONFIG,
        AWS_REGION: 'ap-south-1',
        S3_MEDIA_BUCKET: 'media-test-bucket',
        S3_UPLOADS_BUCKET: 'uploads-test-bucket',
      };
      expect(() =>
        validateEnv({
          ...remaining,
          AUTH_JWT_SECRET: VALID_SECRET,
          DATABASE_URL: 'postgresql://localhost/steamx_test',
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://steamx.example',
        }),
      ).toThrow(`- ${variable}: is required in production`);
    }
  });
});
