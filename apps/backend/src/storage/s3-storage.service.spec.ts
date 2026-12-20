/** S3StorageService against a faked S3 client (the external boundary) plus real presigning. */
import { serializeError } from '../logging/serialize-error.js';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { PinoLogger } from 'nestjs-pino';
import { describe, expect, it, vi } from 'vitest';
import { UPLOAD_URL_TTL_SECONDS } from '../config/app-constants.js';
import type { Env } from '../config/env.schema.js';
import { validateEnv } from '../config/env.schema.js';
import { S3StorageService, createS3Client } from './s3-storage.service.js';
import { StorageInvalidArgumentError } from './storage-keys.js';
import {
  MAX_DOWNLOAD_URL_TTL_SECONDS,
  MAX_SNIFF_BYTES,
  StorageObjectNotFoundError,
} from './storage.service.js';

const UUID = '123e4567-e89b-12d3-a456-426614174000';
const ASSET_KEY = `assets/${UUID}/original`;
const PENDING_KEY = `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`;
const FINAL_KEY = `submissions/${UUID}/${UUID}/${UUID}/${UUID}.pdf`;
const MEDIA_BUCKET = 'media-test-bucket';
const UPLOADS_BUCKET = 'uploads-test-bucket';

function createLogger() {
  return {
    setContext: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

function createConfig() {
  return new ConfigService<Env, true>(
    validateEnv({
      DATABASE_URL: 'postgresql://localhost/steamx_test',
      AUTH_JWT_SECRET: 'test-auth-secret-with-at-least-thirty-two-characters',
      AWS_REGION: 'ap-south-1',
      S3_MEDIA_BUCKET: MEDIA_BUCKET,
      S3_UPLOADS_BUCKET: UPLOADS_BUCKET,
      MEDIACONVERT_ROLE_ARN: 'arn:aws:iam::000000000000:role/mediaconvert-test',
      MEDIA_BASE_URL: 'https://media.example.test',
      CLOUDFRONT_KEY_PAIR_ID: 'test-key-pair-id',
      CLOUDFRONT_PRIVATE_KEY: 'test-private-key',
    }),
  );
}

/** Service whose S3 client is a `send` fake; use for every operation that talks to S3. */
function createService() {
  const send = vi.fn();
  const logger = createLogger();
  const client = { send } as unknown as S3Client;
  const service = new S3StorageService(createConfig(), client, logger as unknown as PinoLogger);
  return { service, send, logger };
}

/** Service with a real client; presigning is local, so no request leaves the process. */
function createPresigningService(logger = createLogger()) {
  const client = createS3Client({
    region: 'ap-south-1',
    accessKeyId: 'dummy-access-key',
    secretAccessKey: 'dummy-secret-key',
  });
  return new S3StorageService(createConfig(), client, logger as unknown as PinoLogger);
}

function makeS3Error(name: string, statusCode?: number, extra: Record<string, unknown> = {}) {
  const error = Object.assign(new Error(name), extra) as Error & {
    $metadata?: { httpStatusCode: number };
  };
  error.name = name;
  if (statusCode !== undefined) {
    error.$metadata = { httpStatusCode: statusCode };
  }
  return error;
}

function sentCommands<T>(send: ReturnType<typeof vi.fn>, type: new (...args: never[]) => T): T[] {
  return send.mock.calls.flatMap(([command]) => (command instanceof type ? [command as T] : []));
}

describe('createS3Client', () => {
  // Timeouts bound every external call; default checksums would break browser presigned PUTs.
  it('sets connection and request timeouts and only adds checksums when S3 requires them', async () => {
    const client = createS3Client({ region: 'ap-south-1' });
    const handler = client.config.requestHandler as unknown as {
      configProvider: Promise<{ connectionTimeout: number; requestTimeout: number }>;
    };

    expect(client.config.requestHandler).toBeInstanceOf(NodeHttpHandler);
    await expect(handler.configProvider).resolves.toMatchObject({
      connectionTimeout: 5_000,
      requestTimeout: 15_000,
    });
    await expect(client.config.requestChecksumCalculation()).resolves.toBe('WHEN_REQUIRED');
    await expect(client.config.responseChecksumValidation()).resolves.toBe('WHEN_REQUIRED');
  });

  // Several S3 calls run in a row per request; three attempts each could outlast the ALB timeout.
  it('caps each call at two attempts', async () => {
    const client = createS3Client({ region: 'ap-south-1' });

    await expect(client.config.maxAttempts()).resolves.toBe(2);
  });
});

describe('S3StorageService.createUploadUrl', () => {
  it('signs content type, exact length and If-None-Match so the browser cannot change or overwrite the object', async () => {
    const before = Date.now();
    const result = await createPresigningService().createUploadUrl({
      key: ASSET_KEY,
      contentType: 'application/pdf',
      sizeBytes: 1234,
    });
    const url = new URL(result.url);
    const signedHeaders = url.searchParams.get('X-Amz-SignedHeaders')?.split(';') ?? [];

    expect(result.method).toBe('PUT');
    expect(result.headers).toEqual({ 'Content-Type': 'application/pdf', 'If-None-Match': '*' });
    expect(signedHeaders).toEqual(
      expect.arrayContaining(['content-type', 'content-length', 'if-none-match']),
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe(String(UPLOAD_URL_TTL_SECONDS));
    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + UPLOAD_URL_TTL_SECONDS * 1_000,
    );
    expect([...url.searchParams.keys()].some((name) => /checksum/i.test(name))).toBe(false);
  });

  // The uploads lifecycle rule expires only `pending` objects; a final submission must never carry it.
  it.each([
    ['an asset', ASSET_KEY, MEDIA_BUCKET, false],
    ['a final submission', FINAL_KEY, UPLOADS_BUCKET, false],
    ['a pending submission', PENDING_KEY, UPLOADS_BUCKET, true],
  ])(
    'sends %s to its bucket and tags it pending only when it is a pending submission',
    async (_case, key, bucket, tagged) => {
      const upload = await createPresigningService().createUploadUrl({
        key,
        contentType: 'application/pdf',
        sizeBytes: 123,
      });
      const url = new URL(upload.url);

      expect(url.hostname).toContain(bucket);
      expect(upload.headers['x-amz-tagging']).toBe(tagged ? 'submission-state=pending' : undefined);
      expect(url.searchParams.get('X-Amz-SignedHeaders')?.includes('x-amz-tagging')).toBe(tagged);
      // The tag must travel as a signed header, not a query parameter the client could drop.
      expect(url.searchParams.has('x-amz-tagging')).toBe(false);
    },
  );
});

describe('S3StorageService.createDownloadUrl', () => {
  it.each([
    {
      name: 'an inline asset with a type, within the 12-hour cap',
      input: {
        key: ASSET_KEY,
        expiresInSeconds: MAX_DOWNLOAD_URL_TTL_SECONDS,
        contentType: 'application/pdf',
        filename: 'report; final.pdf',
      },
      bucket: MEDIA_BUCKET,
      disposition: 'inline; filename="report__final.pdf"',
      contentType: 'application/pdf',
    },
    {
      name: 'a submission as an attachment without a type',
      input: {
        key: FINAL_KEY,
        expiresInSeconds: 120,
        filename: 'student report.pdf',
        disposition: 'attachment' as const,
      },
      bucket: UPLOADS_BUCKET,
      disposition: 'attachment; filename="student_report.pdf"',
      contentType: null,
    },
  ])('signs $name with the requested lifetime and response headers', async (testCase) => {
    const { url } = await createPresigningService().createDownloadUrl(testCase.input);
    const parsed = new URL(url);

    expect(parsed.hostname).toContain(testCase.bucket);
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe(String(testCase.input.expiresInSeconds));
    expect(parsed.searchParams.get('response-content-disposition')).toContain(testCase.disposition);
    expect(parsed.searchParams.get('response-content-type')).toBe(testCase.contentType);
  });
});

describe('S3StorageService argument checks', () => {
  type Call = (service: S3StorageService) => Promise<unknown>;
  const upload =
    (key: string, contentType = 'text/plain', sizeBytes = 10): Call =>
    (service) =>
      service.createUploadUrl({ key, contentType, sizeBytes });
  const download =
    (key: string, expiresInSeconds = 60): Call =>
    (service) =>
      service.createDownloadUrl({ key, expiresInSeconds });

  it.each<[string, Call]>([
    ['an invalid upload key', upload('bad/key')],
    ['an invalid download key', download('bad/key')],
    ['an invalid HEAD key', (s) => s.head('bad/key')],
    ['an invalid read key', (s) => s.readFirstBytes('bad/key', 4)],
    ['an invalid delete key', (s) => s.deleteObject('bad/key')],
    ['an invalid delete prefix', (s) => s.deleteByPrefix('assets/')],
    ['an empty content type', upload(ASSET_KEY, '')],
    ...[0, -1, 1.5].map((size): [string, Call] => [
      `upload size ${size}`,
      upload(ASSET_KEY, 'text/plain', size),
    ]),
    ...[0, -1, 1.5, MAX_DOWNLOAD_URL_TTL_SECONDS + 1].map((ttl): [string, Call] => [
      `download lifetime ${ttl}s`,
      download(ASSET_KEY, ttl),
    ]),
    ...[0, -1, 1.5, MAX_SNIFF_BYTES + 1].map((length): [string, Call] => [
      `read length ${length}`,
      (s) => s.readFirstBytes(ASSET_KEY, length),
    ]),
    // Copies exist only to promote a pending submission; anything else is a programming error.
    ['a copy from an asset', (s) => s.copyObject(ASSET_KEY, FINAL_KEY)],
    ['a copy to another pending key', (s) => s.copyObject(PENDING_KEY, `${PENDING_KEY}.copy`)],
  ])('rejects %s before contacting S3', async (_case, call) => {
    const { service, send } = createService();

    await expect(call(service)).rejects.toThrow(StorageInvalidArgumentError);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('S3StorageService.copyObject', () => {
  it('promotes a pending submission to its final key and retags it so the lifecycle rule ignores it', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});

    await service.copyObject(PENDING_KEY, FINAL_KEY);

    expect(sentCommands(send, CopyObjectCommand)[0]?.input).toMatchObject({
      Bucket: UPLOADS_BUCKET,
      Key: FINAL_KEY,
      CopySource: `${UPLOADS_BUCKET}/${PENDING_KEY}`,
      TaggingDirective: 'REPLACE',
      Tagging: 'submission-state=final',
    });
  });

  it('reports a missing pending upload as StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));

    await expect(service.copyObject(PENDING_KEY, FINAL_KEY)).rejects.toThrow(
      StorageObjectNotFoundError,
    );
  });
});

describe('S3StorageService.head', () => {
  it('returns size and content type from the media bucket', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({ ContentLength: 512, ContentType: 'image/png' });

    await expect(service.head(ASSET_KEY)).resolves.toEqual({
      sizeBytes: 512,
      contentType: 'image/png',
    });
    expect(sentCommands(send, HeadObjectCommand)[0]?.input).toEqual({
      Bucket: MEDIA_BUCKET,
      Key: ASSET_KEY,
    });
  });

  // A zero size and a generic type both fail upload verification, so missing metadata is never trusted.
  it('falls back to size 0 and application/octet-stream when S3 omits metadata', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});

    await expect(service.head(ASSET_KEY)).resolves.toEqual({
      sizeBytes: 0,
      contentType: 'application/octet-stream',
    });
  });

  it('returns null when the object does not exist', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NotFound', 404));

    await expect(service.head(ASSET_KEY)).resolves.toBeNull();
  });
});

describe('S3StorageService.readFirstBytes', () => {
  it('requests only the first bytes of the object', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => Uint8Array.from([1, 2, 3]) },
    });

    await expect(service.readFirstBytes(ASSET_KEY, MAX_SNIFF_BYTES)).resolves.toEqual(
      Buffer.from([1, 2, 3]),
    );
    expect(sentCommands(send, GetObjectCommand)[0]?.input.Range).toBe(
      `bytes=0-${MAX_SNIFF_BYTES - 1}`,
    );
  });

  it.each([
    ['S3 returns no body', () => Promise.resolve({})],
    [
      'the object is empty (416 InvalidRange)',
      () => Promise.reject(makeS3Error('InvalidRange', 416)),
    ],
  ])('returns no bytes when %s', async (_case, response) => {
    const { service, send } = createService();
    send.mockImplementationOnce(response);

    await expect(service.readFirstBytes(ASSET_KEY, 12)).resolves.toEqual(Buffer.alloc(0));
  });

  it('reports a missing object as StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));

    await expect(service.readFirstBytes(ASSET_KEY, 12)).rejects.toThrow(StorageObjectNotFoundError);
  });

  it('turns a timeout while reading the body into 503 STORAGE_UNAVAILABLE', async () => {
    const { service, send } = createService();
    const timeout = makeS3Error('TimeoutError');
    send.mockResolvedValueOnce({ Body: { transformToByteArray: () => Promise.reject(timeout) } });

    const error = await service.readFirstBytes(ASSET_KEY, 12).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(503);
    expect((error as HttpException).cause).toBe(timeout);
  });
});

describe('S3StorageService deletes', () => {
  it.each([
    [ASSET_KEY, MEDIA_BUCKET],
    [FINAL_KEY, UPLOADS_BUCKET],
  ])('deletes exactly %s from %s', async (key, bucket) => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});

    await service.deleteObject(key);

    expect(sentCommands(send, DeleteObjectCommand)[0]?.input).toEqual({ Bucket: bucket, Key: key });
  });

  it.each([
    [`assets/${UUID}/`, MEDIA_BUCKET],
    [`submissions/${UUID}/`, UPLOADS_BUCKET],
  ])('deletes every object under %s in %s across all list pages', async (prefix, bucket) => {
    const { service, send } = createService();
    const pages = [
      { Contents: [{ Key: `${prefix}one` }], IsTruncated: true, NextContinuationToken: 'p2' },
      { Contents: [{ Key: `${prefix}two` }], IsTruncated: false, NextContinuationToken: 'unused' },
    ];
    send.mockImplementation(async (command) =>
      command instanceof ListObjectsV2Command ? pages.shift() : {},
    );

    await expect(service.deleteByPrefix(prefix)).resolves.toBe(2);

    const lists = sentCommands(send, ListObjectsV2Command);
    expect(lists.map(({ input }) => [input.Bucket, input.Prefix, input.ContinuationToken])).toEqual(
      [
        [bucket, prefix, undefined],
        [bucket, prefix, 'p2'],
      ],
    );
    const deletes = sentCommands(send, DeleteObjectsCommand);
    expect(deletes.flatMap(({ input }) => input.Delete?.Objects?.map(({ Key }) => Key))).toEqual([
      `${prefix}one`,
      `${prefix}two`,
    ]);
    expect(deletes.every(({ input }) => input.Bucket === bucket)).toBe(true);
  });

  it('sends no delete request when nothing is listed under the prefix', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({ Contents: [], IsTruncated: false });

    await expect(service.deleteByPrefix(`assets/${UUID}/`)).resolves.toBe(0);
    expect(sentCommands(send, DeleteObjectsCommand)).toHaveLength(0);
  });

  // The cleanup queue logs this message; without the code a stuck entry cannot be diagnosed.
  it('fails with the first S3 error code when some objects could not be deleted', async () => {
    const { service, send } = createService();
    send
      .mockResolvedValueOnce({ Contents: [{ Key: `${ASSET_KEY}/one` }], IsTruncated: false })
      .mockResolvedValueOnce({ Errors: [{ Key: `${ASSET_KEY}/one`, Code: 'AccessDenied' }] });

    await expect(service.deleteByPrefix(`assets/${UUID}/`)).rejects.toThrow(
      'S3 reported 1 object deletion error(s); first code: AccessDenied',
    );
  });
});

describe('S3StorageService provider failures', () => {
  it.each<[string, (service: S3StorageService) => Promise<unknown>]>([
    ['head', (s) => s.head(ASSET_KEY)],
    ['readFirstBytes', (s) => s.readFirstBytes(ASSET_KEY, 4)],
    ['copyObject', (s) => s.copyObject(PENDING_KEY, FINAL_KEY)],
    ['deleteObject', (s) => s.deleteObject(ASSET_KEY)],
    ['deleteByPrefix', (s) => s.deleteByPrefix(`assets/${UUID}/`)],
  ])(
    'turns S3 throttling in %s into 503 STORAGE_UNAVAILABLE that keeps the cause',
    async (_operation, call) => {
      const { service, send } = createService();
      const outage = makeS3Error('SlowDown', 503);
      send.mockRejectedValueOnce(outage);

      const error = await call(service).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(503);
      expect((error as HttpException).getResponse()).toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
      expect((error as HttpException).cause).toBe(outage);
    },
  );

  it.each([
    ['HTTP 429 rate limiting', makeS3Error('TooManyRequests', 429)],
    ['a server-side fault', makeS3Error('UnknownFault', undefined, { $fault: 'server' })],
    ['an S3 500', makeS3Error('InternalError', 500)],
    ['an S3 request timeout', makeS3Error('RequestTimeout', 400)],
    ['a client timeout', makeS3Error('TimeoutError')],
    ['a dropped connection', Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })],
  ])('treats %s as temporary (503)', async (_case, failure) => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(failure);

    await expect(service.head(ASSET_KEY)).rejects.toMatchObject({ status: 503, cause: failure });
  });

  // Retrying cannot fix configuration errors, so they stay unexpected 500s instead of 503s.
  it.each([
    ['AccessDenied', makeS3Error('AccessDenied', 403)],
    ['InvalidAccessKeyId', makeS3Error('InvalidAccessKeyId', 403)],
    ['SignatureDoesNotMatch', makeS3Error('SignatureDoesNotMatch', 403)],
    ['missing credentials', makeS3Error('CredentialsProviderError')],
    ['a non-Error value', 'unexpected string error'],
  ])('rethrows %s unchanged', async (_case, failure) => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(failure);

    await expect(service.head(ASSET_KEY)).rejects.toBe(failure);
  });

  // A missing bucket is a misconfiguration; reading it as "object missing" would hide it as a 409.
  it.each<[string, (service: S3StorageService) => Promise<unknown>]>([
    ['head', (s) => s.head(ASSET_KEY)],
    ['readFirstBytes', (s) => s.readFirstBytes(ASSET_KEY, 1)],
    ['copyObject', (s) => s.copyObject(PENDING_KEY, FINAL_KEY)],
  ])('does not mistake NoSuchBucket for a missing object in %s', async (_operation, call) => {
    const { service, send } = createService();
    const missingBucket = makeS3Error('NoSuchBucket', 404);
    send.mockRejectedValueOnce(missingBucket);

    await expect(call(service)).rejects.toBe(missingBucket);
  });
});

describe('S3StorageService logging', () => {
  // logging.md forbids submission storage keys in logs; pending keys also contain the student id.
  it('never logs a submission storage key', async () => {
    const { service, send, logger } = createService();
    send.mockImplementation(async (command) => {
      if (command instanceof ListObjectsV2Command) {
        return { Contents: [{ Key: FINAL_KEY }], IsTruncated: false };
      }
      if (command instanceof GetObjectCommand) {
        return { Body: { transformToByteArray: async () => Uint8Array.from([1]) } };
      }
      return { ContentLength: 1, ContentType: 'application/pdf' };
    });
    const presignLogger = createLogger();
    const presigning = createPresigningService(presignLogger);

    await presigning.createUploadUrl({
      key: PENDING_KEY,
      contentType: 'application/pdf',
      sizeBytes: 1,
    });
    await presigning.createDownloadUrl({ key: FINAL_KEY, expiresInSeconds: 60 });
    await service.head(FINAL_KEY);
    await service.readFirstBytes(FINAL_KEY, 1);
    await service.deleteObject(FINAL_KEY);
    await service.deleteByPrefix(FINAL_KEY.slice(0, FINAL_KEY.lastIndexOf('/') + 1));
    send.mockRejectedValueOnce(Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' }));
    const notFound = await service.readFirstBytes(FINAL_KEY, 1).catch((error: unknown) => error);

    const logged = JSON.stringify([
      serializeError(notFound as Error),
      ...Object.values(logger).map((fn) => fn.mock.calls),
      ...Object.values(presignLogger).map((fn) => fn.mock.calls),
    ]);
    expect(logged).not.toContain(PENDING_KEY);
    expect(logged).not.toContain(FINAL_KEY);
    expect(logged).toContain('"area":"submissions"');
  });
});
