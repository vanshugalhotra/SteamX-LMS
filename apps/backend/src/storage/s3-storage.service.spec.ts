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
import type { Env } from '../config/env.schema.js';
import { validateEnv } from '../config/env.schema.js';
import { StorageInvalidArgumentError } from './storage-keys.js';
import { S3StorageService, createS3Client } from './s3-storage.service.js';
import { MAX_SNIFF_BYTES, StorageObjectNotFoundError } from './storage.service.js';

const UUID = '123e4567-e89b-12d3-a456-426614174000';
const KEY = `assets/${UUID}/original`;
const SUBMISSION_KEY = `submissions/${UUID}/submission.pdf`;
const MEDIA_BUCKET = 'media-test-bucket';
const UPLOADS_BUCKET = 'uploads-test-bucket';

describe('createS3Client', () => {
  it('configures shared connection and request timeouts on every S3 command', async () => {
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
  });
});

function createService(send = vi.fn()) {
  const config = new ConfigService<Env, true>(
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
      AWS_ACCESS_KEY_ID: 'dummy-access-key',
      AWS_SECRET_ACCESS_KEY: 'dummy-secret-key',
    }),
  );
  const client = { send } as unknown as S3Client;
  const logger = { setContext: vi.fn(), debug: vi.fn() } as unknown as PinoLogger;
  return { service: new S3StorageService(config, client, logger), send };
}

function createPresigningService() {
  const config = new ConfigService<Env, true>(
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
  const client = createS3Client({
    region: 'ap-south-1',
    accessKeyId: 'dummy-access-key',
    secretAccessKey: 'dummy-secret-key',
  });

  const logger = { setContext: vi.fn(), debug: vi.fn() } as unknown as PinoLogger;
  return new S3StorageService(config, client, logger);
}

function makeS3Error(
  name: string,
  statusCode?: number,
): Error & {
  $metadata?: { httpStatusCode: number };
} {
  const error = new Error(name) as Error & { $metadata?: { httpStatusCode: number } };
  error.name = name;
  if (statusCode !== undefined) {
    error.$metadata = { httpStatusCode: statusCode };
  }
  return error;
}

describe('S3StorageService presigned URLs', () => {
  it('signs PUT content type and content length with the configured TTL', async () => {
    const service = createPresigningService();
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
    expect(url.pathname).toContain(KEY);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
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

  it('tags pending submission PUTs for lifecycle expiration and signs the required header', async () => {
    const service = createPresigningService();
    const key = `submissions/${UUID}/pending/${UUID}/${UUID}/${UUID}.pdf`;
    const upload = await service.createUploadUrl({
      key,
      contentType: 'application/pdf',
      sizeBytes: 123,
    });

    expect(upload.headers['x-amz-tagging']).toBe('submission-state=pending');
    expect(new URL(upload.url).searchParams.get('X-Amz-SignedHeaders')).toContain('x-amz-tagging');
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
      TaggingDirective: 'REPLACE',
      Tagging: 'submission-state=final',
    });
    expect(command.input.CopySource).toContain(encodeURIComponent(sourceKey).replace(/%2F/g, '/'));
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

  it.each([0, -1, 1.5, 12 * 60 * 60 + 1])('rejects download TTL %s', async (expiresInSeconds) => {
    const { service } = createService();
    await expect(service.createDownloadUrl({ key: KEY, expiresInSeconds })).rejects.toThrow(
      StorageInvalidArgumentError,
    );
  });

  it('rejects non-positive and non-integer upload sizes', async () => {
    const { service } = createService();
    for (const sizeBytes of [0, -1, 1.5]) {
      await expect(
        service.createUploadUrl({ key: KEY, contentType: 'text/plain', sizeBytes }),
      ).rejects.toThrow(StorageInvalidArgumentError);
    }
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

  it('maps a missing copy source to StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));

    await expect(service.copyObject(PENDING_KEY, FINAL_KEY)).rejects.toThrow(
      StorageObjectNotFoundError,
    );
  });
});

describe('S3StorageService object operations', () => {
  it('deletes exactly one submission object from the uploads bucket', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({});

    await service.deleteObject(SUBMISSION_KEY);

    const command = send.mock.calls[0]?.[0] as DeleteObjectCommand;
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toMatchObject({ Bucket: UPLOADS_BUCKET, Key: SUBMISSION_KEY });
  });

  it('returns null when HEAD reports a missing object and rethrows other errors', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NotFound', 404));
    await expect(service.head(KEY)).resolves.toBeNull();

    const failure = new Error('unexpected failure');
    send.mockRejectedValueOnce(failure);
    await expect(service.head(KEY)).rejects.toBe(failure);
    const command = send.mock.calls[0]?.[0] as HeadObjectCommand;
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command.input.Bucket).toBe(MEDIA_BUCKET);
  });

  it('does not mistake a missing bucket for a missing object', async () => {
    const { service, send } = createService();
    const missingBucket = makeS3Error('NoSuchBucket', 404);
    send.mockRejectedValueOnce(missingBucket);

    await expect(service.head(KEY)).rejects.toBe(missingBucket);
  });

  it('does not translate a missing bucket during byte reads to a missing object', async () => {
    const { service, send } = createService();
    const missingBucket = makeS3Error('NoSuchBucket', 404);
    send.mockRejectedValueOnce(missingBucket);

    await expect(service.readFirstBytes(KEY, 1)).rejects.toBe(missingBucket);
  });

  it('reads only the requested byte range', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => Uint8Array.from([1, 2, 3]) },
    });

    await expect(service.readFirstBytes(KEY, 3)).resolves.toEqual(Buffer.from([1, 2, 3]));
    const command = send.mock.calls[0]?.[0] as GetObjectCommand;
    expect(command.input.Range).toBe('bytes=0-2');
    expect(command.input.Bucket).toBe(MEDIA_BUCKET);
  });

  it('rejects invalid sniff lengths', async () => {
    const { service, send } = createService();
    for (const length of [0, -1, 1.5, MAX_SNIFF_BYTES + 1]) {
      await expect(service.readFirstBytes(KEY, length)).rejects.toThrow(
        StorageInvalidArgumentError,
      );
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('returns a short body unchanged', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => Uint8Array.from([7, 8]) },
    });
    await expect(service.readFirstBytes(KEY, 12)).resolves.toEqual(Buffer.from([7, 8]));
  });

  it('returns empty bytes for an empty object range response', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('InvalidRange', 416));
    await expect(service.readFirstBytes(KEY, 12)).resolves.toEqual(Buffer.alloc(0));
  });

  it('maps a missing GET object to StorageObjectNotFoundError', async () => {
    const { service, send } = createService();
    send.mockRejectedValueOnce(makeS3Error('NoSuchKey', 404));
    await expect(service.readFirstBytes(KEY, 12)).rejects.toThrow(StorageObjectNotFoundError);
  });

  it('paginates deletion across list pages', async () => {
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
      { Contents: [{ Key: `${KEY}/three` }], IsTruncated: false },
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

  it('does not call DeleteObjects when no objects are found', async () => {
    const { service, send } = createService();
    send.mockResolvedValueOnce({ Contents: [], IsTruncated: false });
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
});
