/** Defines and validates the typed environment configuration used by the backend. */
import { z } from 'zod';
import { createPrivateKey } from 'node:crypto';

const AUTH_TOKEN_TTL_MIN_SECONDS = 60;
const AUTH_TOKEN_TTL_MAX_SECONDS = 7 * 24 * 60 * 60;
const AUTH_TOKEN_TTL_DEFAULT_SECONDS = 86_400;
const DEFAULT_AWS_REGION = 'ap-south-1';
const DEFAULT_S3_MEDIA_BUCKET = 'steamx-local-media';
const DEFAULT_S3_UPLOADS_BUCKET = 'steamx-local-uploads';
const DEFAULT_MEDIA_BASE_URL = 'https://media.example.test';

/** Trims strings and rejects blank or whitespace-only values. */
const requiredEnvironmentString = (error = 'is required', minLength = 1) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value),
    z.string({ error }).min(minLength, {
      error: minLength === 32 ? 'must be at least 32 characters' : error,
    }),
  );

/** Trims strings, maps blank values to omitted, and rejects whitespace-only values. */
const optionalEnvironmentString = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim() || undefined : value),
  z.string().min(1).optional(),
);

const mediaBaseUrlSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim() || undefined : value),
  z
    .string()
    .pipe(z.url({ error: 'must be a valid HTTPS origin' }))
    .refine(
      (value) => {
        const url = new URL(value);
        return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash;
      },
      { error: 'must be a valid HTTPS origin' },
    )
    .transform((value) => new URL(value).origin)
    .optional(),
);

const corsOriginsSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim() : value),
  z
    .string()
    .default('')
    .transform((origins) =>
      origins
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(
      z.array(
        z
          .string()
          .pipe(z.url({ error: 'must be a valid origin' }))
          .refine(
            (value) => {
              const url = new URL(value);
              return (
                ['http:', 'https:'].includes(url.protocol) &&
                url.pathname === '/' &&
                !url.search &&
                !url.hash
              );
            },
            { error: 'must be an HTTP or HTTPS origin without a path, query, or hash' },
          )
          .transform((value) => new URL(value).origin),
      ),
    ),
);

const privateKeySchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().replace(/\\n/g, '\n') : value),
  z.string().min(1).optional(),
);

// ── App ──────────────────────────────────────────────────────────────────────
const appSchema = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  GIT_SHA: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value),
    z.string().default('dev'),
  ),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: corsOriginsSchema,
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
  ADMIN_STEAMX_ID: optionalEnvironmentString,
  ADMIN_PASSWORD: optionalEnvironmentString,
  ADMIN_NAME: optionalEnvironmentString,
};

// ── Database ─────────────────────────────────────────────────────────────────
const databaseSchema = {
  DATABASE_URL: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value),
    z
      .string({ error: 'is required' })
      .min(1, { error: 'is required' })
      .pipe(z.url({ error: 'must be a valid PostgreSQL URL' }))
      .refine(
        (value) => {
          try {
            return ['postgres:', 'postgresql:'].includes(new URL(value).protocol);
          } catch {
            return false;
          }
        },
        {
          error: 'must use postgres: or postgresql:',
        },
      ),
  ),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
};

// ── Authentication ───────────────────────────────────────────────────────────
const authSchema = {
  AUTH_JWT_SECRET: requiredEnvironmentString('is required', 32),
  AUTH_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(AUTH_TOKEN_TTL_MIN_SECONDS, {
      error: `must be at least ${AUTH_TOKEN_TTL_MIN_SECONDS}`,
    })
    .max(AUTH_TOKEN_TTL_MAX_SECONDS, {
      error: `must not exceed ${AUTH_TOKEN_TTL_MAX_SECONDS}`,
    })
    .default(AUTH_TOKEN_TTL_DEFAULT_SECONDS),
};

// ── Throttling ───────────────────────────────────────────────────────────────
const throttlingSchema = {
  THROTTLE_USER_PER_MIN: z.coerce.number().int().min(1).default(120),
  THROTTLE_IP_PER_MIN: z.coerce.number().int().min(1).default(300),
  THROTTLE_LOGIN_PER_MIN: z.coerce.number().int().min(1).default(10),
};

// ── AWS / S3 ────────────────────────────────────────────────────────────────
const awsSchema = {
  AWS_REGION: optionalEnvironmentString,
  S3_MEDIA_BUCKET: optionalEnvironmentString,
  S3_UPLOADS_BUCKET: optionalEnvironmentString,
  AWS_ACCESS_KEY_ID: optionalEnvironmentString,
  AWS_SECRET_ACCESS_KEY: optionalEnvironmentString,
};

// ── MediaConvert ─────────────────────────────────────────────────────────────
const mediaConvertSchema = {
  MEDIACONVERT_ROLE_ARN: optionalEnvironmentString,
  MEDIACONVERT_POLL_ENABLED: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(true),
};

// ── CloudFront ───────────────────────────────────────────────────────────────
const cloudFrontSchema = {
  MEDIA_BASE_URL: mediaBaseUrlSchema,
  CLOUDFRONT_KEY_PAIR_ID: optionalEnvironmentString,
  CLOUDFRONT_PRIVATE_KEY: privateKeySchema,
};

// ── Cleanup ──────────────────────────────────────────────────────────────────
const cleanupSchema = {
  CLEANUP_ENABLED: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(true),
};

export const ENV_VARIABLE_NAMES = [
  ...Object.keys(databaseSchema),
  ...Object.keys(appSchema),
  ...Object.keys(authSchema),
  ...Object.keys(throttlingSchema),
  ...Object.keys(awsSchema),
  ...Object.keys(mediaConvertSchema),
  ...Object.keys(cloudFrontSchema),
  ...Object.keys(cleanupSchema),
] as const;

const envSchema = z
  .object({
    ...databaseSchema,
    ...appSchema,
    ...authSchema,
    ...throttlingSchema,
    ...awsSchema,
    ...mediaConvertSchema,
    ...cloudFrontSchema,
    ...cleanupSchema,
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production') {
      for (const variable of [
        'DATABASE_URL',
        'AUTH_JWT_SECRET',
        'CORS_ORIGINS',
        'AWS_REGION',
        'S3_MEDIA_BUCKET',
        'S3_UPLOADS_BUCKET',
        'MEDIACONVERT_ROLE_ARN',
        'MEDIA_BASE_URL',
        'CLOUDFRONT_KEY_PAIR_ID',
        'CLOUDFRONT_PRIVATE_KEY',
      ] as const) {
        const value = env[variable];
        if (value === undefined || (Array.isArray(value) && value.length === 0)) {
          context.addIssue({
            code: 'custom',
            path: [variable],
            message: 'is required in production',
          });
        }
      }

      for (const origin of env.CORS_ORIGINS) {
        const url = new URL(origin);
        if (
          url.protocol !== 'https:' ||
          url.hostname === 'localhost' ||
          url.hostname === '127.0.0.1'
        ) {
          context.addIssue({
            code: 'custom',
            path: ['CORS_ORIGINS'],
            message: 'must contain HTTPS origins only, without localhost or 127.0.0.1',
          });
        }
      }

      if (env.MEDIA_BASE_URL?.endsWith('.example.test') || env.MEDIA_BASE_URL?.endsWith('.test')) {
        context.addIssue({
          code: 'custom',
          path: ['MEDIA_BASE_URL'],
          message: 'must not use an example.test or .test hostname in production',
        });
      }

      if (env.CLOUDFRONT_PRIVATE_KEY) {
        try {
          createPrivateKey({
            key: env.CLOUDFRONT_PRIVATE_KEY,
            format: 'pem',
          });
        } catch {
          context.addIssue({
            code: 'custom',
            path: ['CLOUDFRONT_PRIVATE_KEY'],
            message: 'must be a valid PEM private key in production',
          });
        }
      }

      if (env.AWS_ACCESS_KEY_ID || env.AWS_SECRET_ACCESS_KEY) {
        context.addIssue({
          code: 'custom',
          path: ['AWS_ACCESS_KEY_ID'],
          message: 'must not be set in production; ECS uses its IAM role',
        });
      }
    }

    if (Boolean(env.AWS_ACCESS_KEY_ID) !== Boolean(env.AWS_SECRET_ACCESS_KEY)) {
      context.addIssue({
        code: 'custom',
        path: ['AWS_ACCESS_KEY_ID'],
        message: 'AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must both be set or both be omitted',
      });
    }
  })
  .transform((env) => ({
    NODE_ENV: env.NODE_ENV,
    GIT_SHA: env.GIT_SHA,
    PORT: env.PORT,
    LOG_LEVEL: env.LOG_LEVEL,
    DATABASE_URL: env.DATABASE_URL,
    DB_POOL_MAX: env.DB_POOL_MAX,
    THROTTLE_USER_PER_MIN: env.THROTTLE_USER_PER_MIN,
    THROTTLE_IP_PER_MIN: env.THROTTLE_IP_PER_MIN,
    THROTTLE_LOGIN_PER_MIN: env.THROTTLE_LOGIN_PER_MIN,
    AUTH_JWT_SECRET: env.AUTH_JWT_SECRET,
    AUTH_TOKEN_TTL_SECONDS: env.AUTH_TOKEN_TTL_SECONDS,
    CORS_ORIGINS: env.CORS_ORIGINS,
    SWAGGER_ENABLED: env.SWAGGER_ENABLED,
    storage: {
      region: env.AWS_REGION ?? DEFAULT_AWS_REGION,
      mediaBucket: env.S3_MEDIA_BUCKET ?? DEFAULT_S3_MEDIA_BUCKET,
      uploadsBucket: env.S3_UPLOADS_BUCKET ?? DEFAULT_S3_UPLOADS_BUCKET,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
    mediaConvert: {
      roleArn: env.MEDIACONVERT_ROLE_ARN ?? '',
      pollEnabled: env.MEDIACONVERT_POLL_ENABLED,
    },
    mediaPlayback: {
      baseUrl: env.MEDIA_BASE_URL ?? DEFAULT_MEDIA_BASE_URL,
      keyPairId: env.CLOUDFRONT_KEY_PAIR_ID ?? '',
      privateKey: env.CLOUDFRONT_PRIVATE_KEY ?? '',
    },
    cleanup: {
      enabled: env.CLEANUP_ENABLED,
    },
  }));

export type Env = z.output<typeof envSchema>;

/** Validates all runtime configuration once, before services read typed values. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const variable = typeof issue.path[0] === 'string' ? issue.path[0] : 'environment';
      return `- ${variable}: ${issue.message}`;
    });

    throw new Error(`Invalid environment configuration:\n${errors.join('\n')}`);
  }

  return result.data;
}
