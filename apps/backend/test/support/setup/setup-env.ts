import { config } from 'dotenv';
import { generateKeyPairSync } from 'node:crypto';

const testEnv = config({ path: '.env.test', quiet: true });
if (testEnv.error || !testEnv.parsed) {
  throw new Error('Could not load the required .env.test file.');
}

process.env.ASSET_ACCESS_TTL_IMAGE_SECONDS ??= '600';
process.env.ASSET_ACCESS_TTL_PDF_SECONDS ??= '1800';
process.env.S3_MEDIA_BUCKET ??= 'media-test-bucket';
process.env.S3_UPLOADS_BUCKET ??= 'uploads-test-bucket';
process.env.MEDIACONVERT_ROLE_ARN = 'arn:aws:iam::000000000000:role/mediaconvert-test';
process.env.MEDIA_BASE_URL = 'https://media.example.test';
process.env.CLOUDFRONT_KEY_PAIR_ID = 'test-key-pair-id';
const testSigningKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
process.env.CLOUDFRONT_PRIVATE_KEY = testSigningKey
  .export({ type: 'pkcs8', format: 'pem' })
  .toString();
process.env.MEDIACONVERT_POLL_ENABLED = 'false';
process.env.CLEANUP_ENABLED = 'false';
process.env.THROTTLE_USER_PER_MIN ??= '1000000';
process.env.THROTTLE_IP_PER_MIN ??= '1000000';
process.env.THROTTLE_LOGIN_PER_MIN ??= '1000000';

export function getTestDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must be set in .env.test or the test environment.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL for a test database.');
  }

  const databaseName = decodeURIComponent(parsedUrl.pathname.slice(1));
  if (
    !['postgres:', 'postgresql:'].includes(parsedUrl.protocol) ||
    !/(?:^|_)test$/i.test(databaseName)
  ) {
    throw new Error(
      'Refusing to run tests unless DATABASE_URL targets a *_test PostgreSQL database.',
    );
  }

  return databaseUrl;
}

getTestDatabaseUrl();
