import {
  DeleteObjectCommand,
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { describe, expect, it, vi } from 'vitest';
import { UPLOAD_URL_TTL_SECONDS } from '../config/app-constants.js';
import type { Env } from '../config/env.schema.js';
import { validateEnv } from '../config/env.schema.js';
import { StorageInvalidArgumentError } from './storage-keys.js';
import { S3StorageService, createS3Client } from './s3-storage.service.js';
import {
  MAX_DOWNLOAD_URL_TTL_SECONDS,
  MAX_SNIFF_BYTES,
  StorageObjectNotFoundError,
} from './storage.service.js';

const UUID = '123e4567-e89b-12d3-a456-426614174000';
const KEY = `assets/${UUID}/original`;
const SUBMISSION_KEY = `submissions/${UUID}/submission.pdf`;
const MEDIA_BUCKET = 'media-test-bucket';
const UPLOADS_BUCKET = 'uploads-test-bucket';

describe('createS3Client', () => {
  it('configures shared timeouts, checksum behavior, and explicit credentials', async () => {
    const client = createS3Client({
      region: 'ap-south-1',
      accessKeyId: 'dummy-access-key',
      secretAccessKey: 'dummy-secret-key',
    });
    const handler = client.config.requestHandler;

    expect(handler).toBeInstanceOf(NodeHttpHandler);
    const configs = await (
      handler as unknown as {
        configProvider: Promise<{ connectionTimeout: number; requestTimeout: number }>;
      }
    ).configProvider;
    expect(configs).toMatchObject({
      connectionTimeout: 5_000,
      requestTimeout: 15_000,
    });
    await expect(client.config.requestChecksumCalculation()).resolves.toBe('WHEN_REQUIRED');
    await expect(client.config.responseChecksumValidation()).resolves.toBe('WHEN_REQUIRED');
    await expect(client.config.credentials()).resolves.toMatchObject({
      accessKeyId: 'dummy-access-key',
      secretAccessKey: 'dummy-secret-key',
    });
  });
});

function createStorageConfig(overrides: Record<string, string> = {}) {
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
      ...overrides,
    }),
  );
}

function createService(send = vi.fn(), destroy = vi.fn()) {
  const config = createStorageConfig({
    AWS_ACCESS_KEY_ID: 'dummy-access-key',
    AWS_SECRET_ACCESS_KEY: 'dummy-secret-key',
  });
  const client = { send, destroy } as unknown as S3Client;
  const warn = vi.fn();
  const logger = { setContext: vi.fn(), debug: vi.fn(), warn } as unknown as PinoLogger;
  return { service: new S3StorageService(config, client, logger), send, destroy, warn };
}

function createPresigningService() {
  const config = createStorageConfig();
  const client = createS3Client({
    region: 'ap-south-1',
    accessKeyId: 'dummy-access-key',
    secretAccessKey: 'dummy-secret-key',
  });
  const logger = { setContext: vi.fn(), debug: vi.fn(), warn: vi.fn() } as unknown as PinoLogger;
  return new S3StorageService(config, client, logger);
}

function makeS3Error(
  name: string,
  statusCode?: number,
  extra: Record<string, unknown> = {},
): Error & {
  $metadata?: { httpStatusCode: number };
} {
  const error = new Error(name) as Error & { $metadata?: { httpStatusCode: number } };
  error.name = name;
  if (statusCode !== undefined) {
    error.$metadata = { httpStatusCode: statusCode };
  }
  return Object.assign(error, extra);
}

describe('S3StorageService presigned URLs', () => {
  it('signs PUT content type and content length with the configured TTL', async () => {
    const service = createPresigningService();
    const beforeMs = Date.now();
    const result = await service.createUploadUrl({
      key: KEY,
      contentType: 'application/pdf',
      sizeBytes: 1234,
    });
    const url = new URL(result.url);

    expect(result.method).toBe('PUT');
    expect(url.hostname).toContain(MEDIA_BUCKET);
    expect(result.headers).toEqual({
      'Content-Type': 'application/pdf',
      'If-None-Match': '*',
    });
    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(
      beforeMs + UPLOAD_URL_TTL_SECONDS * 1_000,
    );
    expect(url.pathname).toContain(KEY);
    expect(url.searchParams.get('X-Amz-Expires')).toBe(String(UPLOAD_URL_TTL_SECONDS));
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('if-none-match');
    expect(
      [...url.searchParams.keys()].some((name) =>
        /x-amz-checksum|x-amz-sdk-checksum-algorithm/i.test(name),
      ),
    ).toBe(false);
  });

  it('presigns GET with response disposition and optional type', async () => {
    const service = createPresigningService();
    const { url } = await service.createDownloadUrl({
      key: KEY,
      expiresInSeconds: 120,
      contentType: 'application/pdf',
      filename: 'report; final.pdf',
    });

    const parsed = new URL(url);

    expect(parsed.searchParams.get('response-content-disposition')).toContain(
      'filename="report__final.pdf"',
    );
    expect(parsed.searchParams.get('response-content-type')).toBe('application/pdf');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('120');
    expect(parsed.hostname).toContain(MEDIA_BUCKET);
  });

  it('omits response-content-type when contentType is omitted and accepts max 12-hour TTL', async () => {
    const service = createPresigningService();
    const { url } = await service.createDownloadUrl({
      key: KEY,
      expiresInSeconds: MAX_DOWNLOAD_URL_TTL_SECONDS,
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('response-content-disposition')).toBe('inline');
    expect(parsed.searchParams.has('response-content-type')).toBe(false);
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe(String(MAX_DOWNLOAD_URL_TTL_SECONDS));
  });

  it('uses attachment disposition when requested for submission downloads', async () => {
    const service = createPresigningService();
    const { url } = await service.createDownloadUrl({
      key: SUBMISSION_KEY,
      expiresInSeconds: 120,
      filename: 'student report.pdf',
      disposition: 'attachment',
    });

    expect(new URL(url).searchParams.get('response-content-disposition')).toContain('attachment;');
  });

  it('presigns submission PUT and GET requests against the uploads bucket', async () => {
    const service = createPresigningService();
    const upload = await service.createUploadUrl({
      key: SUBMISSION_KEY,
      contentType: 'application/pdf',
      sizeBytes: 123,
    });

    const download = await service.createDownloadUrl({
      key: SUBMISSION_KEY,
      expiresInSeconds: 120,
    });

    expect(new URL(upload.url).hostname).toContain(UPLOADS_BUCKET);
    expect(new URL(download.url).hostname).toContain(UPLOADS_BUCKET);
    // Only pending uploads carry the lifecycle tag; final submission objects must never expire.
    expect(upload.headers).not.toHaveProperty('x-amz-tagging');
    expect(new URL(upload.url).searchParams.get('X-Amz-SignedHeaders')).not.toContain(
      'x-amz-tagging',
    );
  });

  it('tags pending submission PUTs for lifecycle expiration and keeps the header unhoisted', async () => {
    const service = createPresigningService();
    const key = `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`;
    const upload = await service.createUploadUrl({
      key,
      contentType: 'application/pdf',
      sizeBytes: 123,
    });
    const parsed = new URL(upload.url);

    expect(upload.headers['x-amz-tagging']).toBe('submission-state=pending');
    expect(parsed.searchParams.get('X-Amz-SignedHeaders')).toContain('x-amz-tagging');
    expect(parsed.searchParams.has('x-amz-tagging')).toBe(false);
  });

  it('copies pending submission objects to final keys and removes lifecycle tags', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});
    const sourceKey = `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`;
    const destinationKey = `submissions/${UUID}/${UUID}/${UUID}/${UUID}.pdf`;

    await service.copyObject(sourceKey, destinationKey);

    const command = send.mock.calls[0]?.[0] as CopyObjectCommand;
    expect(command).toBeInstanceOf(CopyObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: UPLOADS_BUCKET,
      Key: destinationKey,
      CopySource: `${UPLOADS_BUCKET}/${sourceKey}`,
      TaggingDirective: 'REPLACE',
      Tagging: 'submission-state=final',
    });
  });

  it.each([
    [
      'an asset source',
      `assets/${UUID}/original`,
      `submissions/${UUID}/${UUID}/${UUID}/${UUID}.pdf`,
    ],
    [
      'a pending destination',
      `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`,
      `submissions/${UUID}/pending/${UUID}/${UUID}/other.pdf`,
    ],
  ])('refuses to promote %s before contacting S3', async (_case, sourceKey, destinationKey) => {
    const { service, send } = createService();

    await expect(service.copyObject(sourceKey, destinationKey)).rejects.toThrow(
      StorageInvalidArgumentError,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, MAX_DOWNLOAD_URL_TTL_SECONDS + 1])(
    'rejects download TTL %s',
    async (expiresInSeconds) => {
      const { service } = createService();
      await expect(service.createDownloadUrl({ key: KEY, expiresInSeconds })).rejects.toThrow(
        StorageInvalidArgumentError,
      );
    },
  );

  it.each([0, -1, 1.5])(
    'rejects non-positive or non-integer upload size %s',
    async (sizeBytes) => {
      const { service } = createService();
      await expect(
        service.createUploadUrl({ key: KEY, contentType: 'text/plain', sizeBytes }),
      ).rejects.toThrow(StorageInvalidArgumentError);
    },
  );

  it('rejects empty contentType when creating an upload URL', async () => {
    const { service } = createService();
    await expect(
      service.createUploadUrl({ key: KEY, contentType: '', sizeBytes: 10 }),
    ).rejects.toThrow(StorageInvalidArgumentError);
  });

  it.each([
    ['createUploadUrl', (s: S3StorageService) => s.createUploadUrl({ key: 'bad/key', contentType: 'text/plain', sizeBytes: 10 })],
    ['createDownloadUrl', (s: S3StorageService) => s.createDownloadUrl({ key: 'bad/key', expiresInSeconds: 60 })],
    ['head', (s: S3StorageService) => s.head('bad/key')],
    ['readFirstBytes', (s: S3StorageService) => s.readFirstBytes('bad/key', 4)],
    ['deleteObject', (s: S3StorageService) => s.deleteObject('bad/key')],
    ['copyObject', (s: S3StorageService) => s.copyObject('bad/key', SUBMISSION_KEY)],
  ])('rejects invalid key in %s before contacting S3', async (_method, call) => {
    const { service, send } = createService();

    await expect(call(service)).rejects.toThrow(StorageInvalidArgumentError);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('S3StorageService provider failures', () => {
  const PENDING_KEY = `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`;
  const FINAL_KEY = `submissions/${UUID}/${UUID}/${UUID}/${UUID}.pdf`;

  it.each([
    ['head', (service: S3StorageService) => service.head(KEY)],
    ['readFirstBytes', (service: S3StorageService) => service.readFirstBytes(KEY, 4)],
    ['copyObject', (service: S3StorageService) => service.copyObject(PENDING_KEY, FINAL_KEY)],
    ['deleteObject', (service: S3StorageService) => service.deleteObject(KEY)],
    ['deleteByPrefix', (service: S3StorageService) => service.deleteByPrefix(`assets/${UUID}/`)],
  ])('maps an S3 outage in %s to a typed 503 STORAGE_UNAVAILABLE', async (_name, call) => {
    const { service, send } = createService();
    const outage = makeS3Error('SlowDown', 503);
    send.mockRejectedValueOnce(outage);

    const error = await call(service).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(503);
    expect((error as HttpException).getResponse()).toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
    expect((error as HttpException).cause).toBe(outage);
  });

  it.each([
    ['throttling', makeS3Error('SlowDown', 503)],
    ['HTTP 429 rate limiting', makeS3Error('TooManyRequests', 429)],
    ['an S3 server fault', makeS3Error('UnknownFault', undefined, { $fault: 'server' })],
    ['an S3 server error', makeS3Error('InternalError', 500)],
    ['an S3 request timeout', makeS3Error('RequestTimeout', 400)],
    ['a client timeout', makeS3Error('TimeoutError')],
    ['a dropped connection', Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })],
  ])('treats %s as a temporary outage (503)', async (_case, failure) => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(failure);

    await expect(service.head(KEY)).rejects.toMatchObject({ status: 503, cause: failure });
  });

  // Retrying cannot fix configuration errors, so they stay unexpected 500s instead of 503s.
  it.each([
    ['AccessDenied', 403],
    ['NoSuchBucket', 404],
    ['InvalidAccessKeyId', 403],
    ['SignatureDoesNotMatch', 403],
    ['CredentialsProviderError', undefined],
  ])('rethrows permanent error %s unchanged', async (name, status) => {
    const { service, send } = createService();
    const failure = makeS3Error(name, status);
    send.mockRejectedValueOnce(failure);

    await expect(service.head(KEY)).rejects.toBe(failure);
  });

  it('rethrows non-object errors unchanged', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce('unexpected string error');

    await expect(service.head(KEY)).rejects.toBe('unexpected string error');
  });

  it.each([
    ['head', (service: S3StorageService) => service.head(KEY)],
    ['readFirstBytes', (service: S3StorageService) => service.readFirstBytes(KEY, 1)],
    ['copyObject', (service: S3StorageService) => service.copyObject(PENDING_KEY, FINAL_KEY)],
  ])('does not mistake NoSuchBucket for a missing object in %s', async (_name, call) => {
    const { service, send } = createService();
    const missingBucket = makeS3Error('NoSuchBucket', 404);
    send.mockRejectedValueOnce(missingBucket);

    await expect(call(service)).rejects.toBe(missingBucket);
  });

  it('maps a missing copy source to StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));

    await expect(service.copyObject(PENDING_KEY, FINAL_KEY)).rejects.toThrow(
      StorageObjectNotFoundError,
    );
  });
});

describe('S3StorageService object operations', () => {
  it.each([
    [KEY, MEDIA_BUCKET],
    [SUBMISSION_KEY, UPLOADS_BUCKET],
  ])('deletes %s from bucket %s', async (key, expectedBucket) => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});

    await service.deleteObject(key);

    const command = send.mock.calls[0]?.[0] as DeleteObjectCommand;
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toMatchObject({ Bucket: expectedBucket, Key: key });
  });

  it('returns object metadata on HEAD hit', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({ ContentLength: 512, ContentType: 'image/png' });

    await expect(service.head(KEY)).resolves.toEqual({
      sizeBytes: 512,
      contentType: 'image/png',
    });
    const command = send.mock.calls[0]?.[0] as HeadObjectCommand;
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command.input).toMatchObject({ Bucket: MEDIA_BUCKET, Key: KEY });
  });

  it('defaults missing ContentLength and ContentType on HEAD and logs a warning', async () => {
    const { service, send, warn } = createService();
    send.mockResolvedValueOnce({});

    await expect(service.head(KEY)).resolves.toEqual({
      sizeBytes: 0,
      contentType: 'application/octet-stream',
    });
    expect(warn).toHaveBeenCalledWith(
      { operation: 'head', key: KEY },
      'S3 returned no ContentLength',
    );
  });

  it('returns null when HEAD reports a missing object', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NotFound', 404));

    await expect(service.head(KEY)).resolves.toBeNull();
  });

  it('reads only the requested byte range up to MAX_SNIFF_BYTES', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => Uint8Array.from([1, 2, 3]) },
    });

    await expect(service.readFirstBytes(KEY, MAX_SNIFF_BYTES)).resolves.toEqual(
      Buffer.from([1, 2, 3]),
    );
    const command = send.mock.calls[0]?.[0] as GetObjectCommand;
    expect(command.input.Range).toBe(`bytes=0-${MAX_SNIFF_BYTES - 1}`);
    expect(command.input.Bucket).toBe(MEDIA_BUCKET);
  });

  it.each([0, -1, 1.5, MAX_SNIFF_BYTES + 1])(
    'rejects invalid sniff length %s before contacting S3',
    async (length) => {
      const { service, send } = createService();
      await expect(service.readFirstBytes(KEY, length)).rejects.toThrow(
        StorageInvalidArgumentError,
      );
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('returns empty bytes when GET omits Body or reports InvalidRange 416', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});
    await expect(service.readFirstBytes(KEY, 12)).resolves.toEqual(Buffer.alloc(0));

    send.mockRejectedValueOnce(makeS3Error('InvalidRange', 416));
    await expect(service.readFirstBytes(KEY, 12)).resolves.toEqual(Buffer.alloc(0));
  });

  it('maps a missing GET object to StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));
    await expect(service.readFirstBytes(KEY, 12)).rejects.toThrow(StorageObjectNotFoundError);
  });

  it('paginates deletion across list pages and stops when IsTruncated is false', async () => {
    const { service, send } = createService();
    const pages = [
      {
        Contents: [{ Key: `${KEY}/one` }],
        IsTruncated: true,
        NextContinuationToken: 'page-two',
      },
      {
        Contents: [{ Key: `${KEY}/two` }],
        IsTruncated: true,
        NextContinuationToken: 'page-three',
      },
      {
        Contents: [{ Key: `${KEY}/three` }],
        IsTruncated: false,
        NextContinuationToken: 'ignored-when-not-truncated',
      },
    ];
    let pageIndex = 0;
    send.mockImplementation(async (command) => {
      if (command instanceof ListObjectsV2Command) {
        return pages[pageIndex++];
      }
      return {};
    });

    await expect(service.deleteByPrefix(`assets/${UUID}/`)).resolves.toBe(3);
    const listCommands = send.mock.calls.flatMap(([command]) =>
      command instanceof ListObjectsV2Command ? [command] : [],
    );
    expect(listCommands).toHaveLength(3);
    expect(listCommands.map((command) => command.input.Bucket)).toEqual([
      MEDIA_BUCKET,
      MEDIA_BUCKET,
      MEDIA_BUCKET,
    ]);
    expect(
      send.mock.calls.filter(([command]) => command instanceof DeleteObjectsCommand),
    ).toHaveLength(3);
    expect(listCommands.map((command) => command.input.ContinuationToken)).toEqual([
      undefined,
      'page-two',
      'page-three',
    ]);
  });

  it('batches delete requests at 1000 objects', async () => {
    const { service, send } = createService();
    send
      .mockResolvedValueOnce({
        Contents: Array.from({ length: 2_001 }, (_, index) => ({ Key: `${KEY}/${index}` })),
        IsTruncated: false,
      })
      .mockResolvedValue({ Errors: [] });

    await expect(service.deleteByPrefix(`assets/${UUID}/`)).resolves.toBe(2_001);
    const batches = send.mock.calls
      .filter(([command]) => command instanceof DeleteObjectsCommand)
      .map(([command]) => command as DeleteObjectsCommand);
    expect(batches.map((command) => command.input.Bucket)).toEqual([
      MEDIA_BUCKET,
      MEDIA_BUCKET,
      MEDIA_BUCKET,
    ]);
    expect(batches.map((command) => command.input.Delete?.Objects?.length)).toEqual([
      1_000, 1_000, 1,
    ]);
  });

  it('throws when S3 reports per-object delete errors', async () => {
    const { service, send } = createService();
    send
      .mockResolvedValueOnce({ Contents: [{ Key: `${KEY}/one` }], IsTruncated: false })
      .mockResolvedValueOnce({ Errors: [{ Key: `${KEY}/one`, Code: 'AccessDenied' }] });
    await expect(service.deleteByPrefix(`assets/${UUID}/`)).rejects.toThrow(
      'S3 reported 1 object deletion error(s); first code: AccessDenied',
    );
  });

  it('does not call DeleteObjects when no valid keys are found', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({ Contents: [{ Key: undefined }], IsTruncated: false });
    await expect(service.deleteByPrefix(`assets/${UUID}/`)).resolves.toBe(0);
    expect(send.mock.calls.some(([command]) => command instanceof DeleteObjectsCommand)).toBe(
      false,
    );
  });

  it('rejects an invalid prefix before contacting S3', async () => {
    const { service, send } = createService();
    await expect(service.deleteByPrefix('assets/')).rejects.toThrow(StorageInvalidArgumentError);
    expect(send).not.toHaveBeenCalled();
  });

  it('deletes submission prefixes from the uploads bucket', async () => {
    const { service, send } = createService();
    send
      .mockResolvedValueOnce({
        Contents: [{ Key: `${SUBMISSION_KEY}/page-1` }],
        IsTruncated: false,
      })
      .mockResolvedValueOnce({});

    await expect(service.deleteByPrefix(`submissions/${UUID}/`)).resolves.toBe(1);
    const listCommand = send.mock.calls[0]?.[0] as ListObjectsV2Command;
    const deleteCommand = send.mock.calls[1]?.[0] as DeleteObjectsCommand;
    expect(listCommand.input.Bucket).toBe(UPLOADS_BUCKET);
    expect(deleteCommand.input.Bucket).toBe(UPLOADS_BUCKET);
  });

  it('destroys the S3 client on module shutdown', async () => {
    const { service, destroy } = createService();

    await service.onModuleDestroy();

    expect(destroy).toHaveBeenCalledOnce();
  });
});
