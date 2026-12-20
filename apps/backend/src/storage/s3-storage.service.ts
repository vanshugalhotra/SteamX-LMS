import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  CopyObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import {
  Inject,
  Injectable,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { API_ERROR } from '../common/errors/api-errors.js';
import type { Env } from '../config/env.schema.js';
import { UPLOAD_URL_TTL_SECONDS } from '../config/app-constants.js';
import { buildContentDisposition } from './content-disposition.js';
import {
  assertSubmissionPromotion,
  assertValidKey,
  assertValidPrefix,
  isPendingSubmissionKey,
  StorageInvalidArgumentError,
} from './storage-keys.js';
import {
  assertPositiveInteger,
  MAX_SNIFF_BYTES,
  MAX_DOWNLOAD_URL_TTL_SECONDS,
  StorageObjectNotFoundError,
  StorageService,
} from './storage.service.js';

export const S3_CLIENT = Symbol('S3_CLIENT');
const S3_REQUEST_TIMEOUT_MS = 15_000;
const S3_CONNECTION_TIMEOUT_MS = 5_000;
// One retry, not the SDK's two: request paths make several S3 calls in a row, and three
// 15 s attempts each could outlast the ALB's 60 s idle timeout while S3 is degraded.
const S3_MAX_ATTEMPTS = 2;
// Must match the bucket lifecycle tag filter in infra (private-bucket.ts).
const PENDING_SUBMISSION_TAG = 'submission-state=pending' as const;
const FINAL_SUBMISSION_TAG = 'submission-state=final';

export interface S3StorageClientOptions {
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

/** Creates the shared S3 client; omitted credentials use the AWS SDK default provider chain. */
export function createS3Client(options: S3StorageClientOptions): S3Client {
  const clientOptions: S3ClientConfig = {
    region: options.region,
    maxAttempts: S3_MAX_ATTEMPTS,
    requestHandler: new NodeHttpHandler({
      connectionTimeout: S3_CONNECTION_TIMEOUT_MS,
      requestTimeout: S3_REQUEST_TIMEOUT_MS,
    }),
    // The SDK's default checksums break presigned browser uploads.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    ...(options.accessKeyId &&
      options.secretAccessKey && {
        credentials: {
          accessKeyId: options.accessKeyId,
          secretAccessKey: options.secretAccessKey,
        },
      }),
  };

  return new S3Client(clientOptions);
}

function isMissingObject(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };

  if (candidate.name === 'NoSuchBucket' || candidate.Code === 'NoSuchBucket') {
    return false;
  }

  return (
    candidate.name === 'NotFound' ||
    candidate.name === 'NoSuchKey' ||
    candidate.Code === 'NotFound' ||
    candidate.Code === 'NoSuchKey' ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

/** Logs name only the key's first segment: full keys identify schools and students. */
function keyArea(key: string): string {
  return key.split('/', 1)[0] ?? '';
}

/** S3 reports a range past the end of an empty object as HTTP 416 InvalidRange. */
function isInvalidRange(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };

  return (
    candidate.name === 'InvalidRange' ||
    candidate.Code === 'InvalidRange' ||
    candidate.$metadata?.httpStatusCode === 416
  );
}

// Throttling, timeouts and S3-side faults clear up on their own; retrying is pointless for anything else.
const TRANSIENT_S3_ERROR_NAMES = new Set([
  'SlowDown',
  'Throttling',
  'ThrottlingException',
  'RequestTimeout',
  'TimeoutError',
  'InternalError',
  'ServiceUnavailable',
]);
// Listed explicitly: credential-provider errors also lack an HTTP status and must stay permanent.
const TRANSIENT_NETWORK_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

function isTransientS3Error(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as {
    name?: string;
    code?: string;
    $fault?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const status = candidate.$metadata?.httpStatusCode;

  return (
    TRANSIENT_S3_ERROR_NAMES.has(candidate.name ?? '') ||
    TRANSIENT_NETWORK_ERROR_CODES.has(candidate.code ?? '') ||
    candidate.$fault === 'server' ||
    status === 429 ||
    (status !== undefined && status >= 500)
  );
}

/**
 * Awaits an S3 request. Temporary failures become a retryable 503 that keeps the SDK error only as
 * `cause` for logs. Everything else, including configuration errors such as AccessDenied or
 * NoSuchBucket, is rethrown unchanged, so the caller can handle "missing" and the rest stays a 500.
 */
async function sendToS3<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isTransientS3Error(error)) {
      throw new ServiceUnavailableException(API_ERROR.STORAGE_UNAVAILABLE, { cause: error });
    }
    throw error;
  }
}

/** S3 implementation behind the application-facing StorageService abstraction. */
@Injectable()
export class S3StorageService extends StorageService implements OnApplicationShutdown {
  private readonly mediaBucket: string;
  private readonly uploadsBucket: string;
  private readonly uploadUrlTtlSeconds: number;

  /** Sets up the S3 client, bucket, and upload-link lifetime from injected dependencies. */
  constructor(
    config: ConfigService<Env, true>,
    @Inject(S3_CLIENT) private readonly client: S3Client,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.mediaBucket = config.get('storage.mediaBucket', { infer: true });
    this.uploadsBucket = config.get('storage.uploadsBucket', { infer: true });
    this.uploadUrlTtlSeconds = UPLOAD_URL_TTL_SECONDS;
    this.logger.setContext(S3StorageService.name);
  }

  /** Creates a temporary S3 PUT link; the browser uses it to upload the file directly to S3. */
  async createUploadUrl({
    key,
    contentType,
    sizeBytes,
  }: Parameters<StorageService['createUploadUrl']>[0]) {
    assertValidKey(key);
    assertPositiveInteger(sizeBytes, 'sizeBytes');
    if (!contentType) {
      throw new StorageInvalidArgumentError('contentType must not be empty');
    }

    const isPending = isPendingSubmissionKey(key);
    const command = new PutObjectCommand({
      Bucket: this.bucketForKey(key),
      Key: key,
      ContentType: contentType,
      ContentLength: sizeBytes,
      IfNoneMatch: '*',
      ...(isPending ? { Tagging: PENDING_SUBMISSION_TAG } : {}),
    });
    const expiresIn = this.uploadUrlTtlSeconds;
    const url = await getSignedUrl(this.client, command, {
      expiresIn,
      // Force both browser-supplied values into the signature.
      signableHeaders: new Set([
        'content-type',
        'content-length',
        'if-none-match',
        ...(isPending ? ['x-amz-tagging'] : []),
      ]),
      ...(isPending ? { unhoistableHeaders: new Set(['x-amz-tagging']) } : {}),
    });

    this.logger.debug(
      { operation: 'createUploadUrl', area: keyArea(key), size: sizeBytes },
      'Created upload URL',
    );
    return {
      url,
      method: 'PUT' as const,
      headers: {
        'Content-Type': contentType,
        'If-None-Match': '*' as const,
        ...(isPending ? { 'x-amz-tagging': PENDING_SUBMISSION_TAG } : {}),
      },
      expiresAt: new Date(Date.now() + expiresIn * 1_000),
    };
  }

  /** Creates a temporary S3 GET link; the browser uses it to download directly from S3. */
  async createDownloadUrl({
    key,
    expiresInSeconds,
    contentType,
    filename,
    disposition,
  }: Parameters<StorageService['createDownloadUrl']>[0]) {
    assertValidKey(key);
    assertPositiveInteger(expiresInSeconds, 'expiresInSeconds');
    if (expiresInSeconds > MAX_DOWNLOAD_URL_TTL_SECONDS) {
      throw new StorageInvalidArgumentError('expiresInSeconds must not exceed 12 hours');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucketForKey(key),
      Key: key,
      ResponseContentDisposition: buildContentDisposition(filename, disposition),
      ...(contentType ? { ResponseContentType: contentType } : {}),
    });
    const url = await getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });

    this.logger.debug(
      { operation: 'createDownloadUrl', area: keyArea(key) },
      'Created download URL',
    );
    return {
      url,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1_000),
    };
  }

  /** Returns an object's size and content type, or null if S3 reports it missing. */
  async head(key: string) {
    assertValidKey(key);

    try {
      const result = await sendToS3(
        this.client.send(new HeadObjectCommand({ Bucket: this.bucketForKey(key), Key: key })),
      );
      const sizeBytes = result.ContentLength ?? 0;
      if (result.ContentLength === undefined) {
        this.logger.warn({ operation: 'head', area: keyArea(key) }, 'S3 returned no ContentLength');
      }
      this.logger.debug(
        { operation: 'head', area: keyArea(key), size: sizeBytes },
        'Read storage metadata',
      );
      return {
        sizeBytes,
        contentType: result.ContentType ?? 'application/octet-stream',
      };
    } catch (error) {
      if (isMissingObject(error)) {
        return null;
      }
      throw error;
    }
  }

  /** Reads up to the first `length` bytes of an object; `length` is capped at 4096. */
  async readFirstBytes(key: string, length: number): Promise<Buffer> {
    assertValidKey(key);
    if (!Number.isInteger(length) || length < 1 || length > MAX_SNIFF_BYTES) {
      throw new StorageInvalidArgumentError(
        `length must be an integer from 1 to ${MAX_SNIFF_BYTES}`,
      );
    }

    try {
      // The body is read inside sendToS3: a timeout mid-body is as transient as one before headers.
      const bytes = await sendToS3(
        this.client
          .send(
            new GetObjectCommand({
              Bucket: this.bucketForKey(key),
              Key: key,
              Range: `bytes=0-${length - 1}`,
            }),
          )
          .then(async (result) =>
            result.Body ? Buffer.from(await result.Body.transformToByteArray()) : Buffer.alloc(0),
          ),
      );
      this.logger.debug(
        { operation: 'readFirstBytes', area: keyArea(key), size: bytes.length },
        'Read object bytes',
      );
      return bytes;
    } catch (error) {
      if (isInvalidRange(error)) {
        return Buffer.alloc(0);
      }
      if (isMissingObject(error)) {
        throw new StorageObjectNotFoundError();
      }
      throw error;
    }
  }

  /** The backend deletes objects under a validated S3 prefix; no browser URL is involved. */
  async deleteByPrefix(prefix: string): Promise<number> {
    assertValidPrefix(prefix);
    let continuationToken: string | undefined;
    let deletedCount = 0;

    do {
      const page = await sendToS3(
        this.client.send(
          new ListObjectsV2Command({
            Bucket: this.bucketForKey(prefix),
            Prefix: prefix,
            ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
          }),
        ),
      );
      const keys = (page.Contents ?? [])
        .map((object) => object.Key)
        .filter((key): key is string => key !== undefined);

      // DeleteObjects accepts at most 1,000 keys per request.
      for (let offset = 0; offset < keys.length; offset += 1_000) {
        const batch = keys.slice(offset, offset + 1_000);
        if (batch.length === 0) {
          continue;
        }

        const result = await sendToS3(
          this.client.send(
            new DeleteObjectsCommand({
              Bucket: this.bucketForKey(prefix),
              Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }),
          ),
        );
        if (result.Errors && result.Errors.length > 0) {
          // Keep the S3 code so a permanently failing cleanup entry can be diagnosed from logs.
          throw new Error(
            `S3 reported ${result.Errors.length} object deletion error(s); first code: ${result.Errors[0]?.Code ?? 'unknown'}`,
          );
        }
        deletedCount += batch.length;
      }

      // Continue only when S3 reports a subsequent page.
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);

    this.logger.debug(
      { operation: 'deleteByPrefix', area: keyArea(prefix), size: deletedCount },
      'Deleted storage objects',
    );
    return deletedCount;
  }

  async deleteObject(key: string): Promise<void> {
    assertValidKey(key);
    await sendToS3(
      this.client.send(new DeleteObjectCommand({ Bucket: this.bucketForKey(key), Key: key })),
    );
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    assertValidKey(sourceKey);
    assertValidKey(destinationKey);
    assertSubmissionPromotion(sourceKey, destinationKey);
    const bucket = this.bucketForKey(sourceKey);
    if (bucket !== this.bucketForKey(destinationKey)) {
      throw new StorageInvalidArgumentError('Copy source and destination must use the same bucket');
    }

    try {
      await sendToS3(
        this.client.send(
          new CopyObjectCommand({
            Bucket: bucket,
            Key: destinationKey,
            CopySource: `${bucket}/${encodeURIComponent(sourceKey).replace(/%2F/g, '/')}`,
            TaggingDirective: 'REPLACE',
            Tagging: FINAL_SUBMISSION_TAG,
          }),
        ),
      );
    } catch (error) {
      if (isMissingObject(error)) {
        throw new StorageObjectNotFoundError();
      }
      throw error;
    }
  }

  /** Closes the shared S3 client in the last shutdown step, after in-flight requests finish. */
  async onApplicationShutdown(): Promise<void> {
    this.client.destroy();
  }

  private bucketForKey(key: string): string {
    if (key.startsWith('assets/')) {
      return this.mediaBucket;
    }
    if (key.startsWith('submissions/')) {
      return this.uploadsBucket;
    }
    throw new StorageInvalidArgumentError('Storage key is invalid');
  }
}
