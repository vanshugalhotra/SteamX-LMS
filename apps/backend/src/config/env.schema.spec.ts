import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { ENV_VARIABLE_NAMES, validateEnv } from './env.schema.js';

const VALID_SECRET = 'test-auth-secret-with-at-least-thirty-two-characters';
const VALID_PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();

function validProductionEnv() {
  return {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:password@db.example.test:5432/steamx',
    AUTH_JWT_SECRET: VALID_SECRET,
    CORS_ORIGINS: 'https://learn.example.com',
    AWS_REGION: 'ap-south-1',
    S3_MEDIA_BUCKET: 'steamx-media',
    S3_UPLOADS_BUCKET: 'steamx-uploads',
    MEDIACONVERT_ROLE_ARN: 'arn:aws:iam::111111111111:role/MediaConvert',
    MEDIA_BASE_URL: 'https://media.example.com',
    CLOUDFRONT_KEY_PAIR_ID: 'key-pair-id',
    CLOUDFRONT_PRIVATE_KEY: VALID_PRIVATE_KEY,
  };
}

describe('validateEnv production behavior', () => {
  it('accepts a valid minimal production environment', () => {
    expect(() => validateEnv(validProductionEnv())).not.toThrow();
  });

  it.each([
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
  ] as const)('rejects missing production variable %s', (variable) => {
    const env = { ...validProductionEnv() } as Record<string, unknown>;
    delete env[variable];

    expect(() => validateEnv(env)).toThrow(`- ${variable}:`);
  });

  it('reports all problems without exposing a supplied secret', () => {
    const fakeSecret = 'never-print-this-production-secret';

    let message = '';
    try {
      validateEnv({
        NODE_ENV: 'production',
        PORT: 'not-a-number',
        AUTH_JWT_SECRET: fakeSecret,
        CORS_ORIGINS: 'http://localhost:5173',
        DATABASE_URL: 'mysql://db.example.test/steamx',
        MEDIA_BASE_URL: 'https://media.example.test',
        SWAGGER_ENABLED: 'invalid',
      });
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    expect(message).toContain('Invalid environment configuration');
    expect(message).toContain('- DATABASE_URL:');
    expect(message).toContain('- PORT:');
    expect(message).toContain('- SWAGGER_ENABLED:');
    expect(message).not.toContain(fakeSecret);
  });

  it('parses false and true booleans and rejects every other value', () => {
    expect(validateEnv({ ...validProductionEnv(), SWAGGER_ENABLED: 'false' }).SWAGGER_ENABLED).toBe(
      false,
    );
    expect(validateEnv({ ...validProductionEnv(), SWAGGER_ENABLED: 'true' }).SWAGGER_ENABLED).toBe(
      true,
    );

    expect(() => validateEnv({ ...validProductionEnv(), SWAGGER_ENABLED: 'yes' })).toThrow(
      '- SWAGGER_ENABLED:',
    );

    expect(validateEnv({ ...validProductionEnv(), CLEANUP_ENABLED: 'false' }).cleanup.enabled).toBe(
      false,
    );
  });

  it.each(['http://learn.example.com', 'https://localhost:5173', 'http://127.0.0.1:5173'])(
    'rejects unsafe production CORS origin %s',
    (origin) => {
      expect(() => validateEnv({ ...validProductionEnv(), CORS_ORIGINS: origin })).toThrow(
        '- CORS_ORIGINS:',
      );
    },
  );

  it('allows an HTTP localhost origin outside production', () => {
    expect(
      validateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://user:password@localhost:5432/steamx_test',
        AUTH_JWT_SECRET: VALID_SECRET,
        CORS_ORIGINS: 'http://localhost:5173',
      }).CORS_ORIGINS,
    ).toEqual(['http://localhost:5173']);
  });

  it('normalizes a trailing slash in a production CORS origin', () => {
    expect(
      validateEnv({
        ...validProductionEnv(),
        CORS_ORIGINS: 'https://learn.example.com/',
      }).CORS_ORIGINS,
    ).toEqual(['https://learn.example.com']);
  });

  it.each(['https://learn.example.com/app', 'https://learn.example.com?x=1'])(
    'rejects production CORS URL with a path or suffix %s',
    (origin) => {
      expect(() => validateEnv({ ...validProductionEnv(), CORS_ORIGINS: origin })).toThrow(
        '- CORS_ORIGINS:',
      );
    },
  );

  it('rejects a malformed production CloudFront private key', () => {
    expect(() =>
      validateEnv({ ...validProductionEnv(), CLOUDFRONT_PRIVATE_KEY: 'not-a-pem-key' }),
    ).toThrow('- CLOUDFRONT_PRIVATE_KEY:');
  });

  it('rejects placeholder media origins in production', () => {
    expect(() =>
      validateEnv({ ...validProductionEnv(), MEDIA_BASE_URL: 'https://media.example.test' }),
    ).toThrow('- MEDIA_BASE_URL:');
  });

  it('rejects static AWS keys in production', () => {
    expect(() =>
      validateEnv({
        ...validProductionEnv(),
        AWS_ACCESS_KEY_ID: 'fake-access-key',
        AWS_SECRET_ACCESS_KEY: 'fake-secret-key',
      }),
    ).toThrow('- AWS_ACCESS_KEY_ID:');
  });

  it('rejects a wrong DATABASE_URL protocol', () => {
    expect(() =>
      validateEnv({ ...validProductionEnv(), DATABASE_URL: 'mysql://db.example.test/steamx' }),
    ).toThrow('- DATABASE_URL:');
  });

  it('rejects a whitespace-only JWT secret', () => {
    expect(() => validateEnv({ ...validProductionEnv(), AUTH_JWT_SECRET: '   ' })).toThrow(
      '- AUTH_JWT_SECRET:',
    );
  });

  it('rejects AUTH_TOKEN_TTL_SECONDS above seven days', () => {
    expect(() =>
      validateEnv({ ...validProductionEnv(), AUTH_TOKEN_TTL_SECONDS: '604801' }),
    ).toThrow('- AUTH_TOKEN_TTL_SECONDS:');
  });

  it('keeps apps/backend/.env.example in sync with the schema', () => {
    const example = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8');
    const exampleVariables = new Set(
      example
        .split(/\r?\n/)
        .filter((line) => /^[A-Z][A-Z0-9_]*=/.test(line))
        .map((line) => line.split('=', 1)[0]!),
    );
    const schemaVariables = new Set(ENV_VARIABLE_NAMES);

    expect([...exampleVariables].filter((name) => !schemaVariables.has(name))).toEqual([]);
    expect([...schemaVariables].filter((name) => !exampleVariables.has(name))).toEqual([]);
  });
});
