import { CreateJobCommand, MediaConvertClient } from '@aws-sdk/client-mediaconvert';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssetType } from '../../generated/prisma/client.js';
import type { Env } from '../../config/env.schema.js';
import { HLS_RENDITIONS, HLS_SEGMENT_SECONDS } from '../../config/app-constants.js';
import type { AssetProcessor, ProcessableAssetFile } from './asset-processor.js';
import { buildHlsJobSettings } from './hls-job-settings.js';

// Throttling, timeouts and AWS-side faults may hide a job that was created; anything else is final.
const TEMPORARY_ERROR_NAMES = new Set([
  'TimeoutError',
  'TooManyRequestsException',
  'InternalServerErrorException',
]);
const TEMPORARY_NETWORK_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

/** True when a MediaConvert call failed in a way that a retry with the same token can resolve. */
export function isTemporaryMediaConvertError(error: unknown): boolean {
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
    TEMPORARY_ERROR_NAMES.has(candidate.name ?? '') ||
    TEMPORARY_NETWORK_ERROR_CODES.has(candidate.code ?? '') ||
    candidate.$fault === 'server' ||
    status === 429 ||
    (status !== undefined && status >= 500)
  );
}

/** Creates an asynchronous HLS job for each uploaded video. */
@Injectable()
export class MediaConvertVideoProcessor implements AssetProcessor {
  readonly type = AssetType.VIDEO;

  constructor(
    private readonly client: MediaConvertClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async process(file: ProcessableAssetFile): Promise<{ jobId: string }> {
    const storage = this.config.get('storage', { infer: true });
    const mediaConvert = this.config.get('mediaConvert', { infer: true });
    const inputUri = `s3://${storage.mediaBucket}/${file.storageKey}`;
    const outputUri = `s3://${storage.mediaBucket}/assets/${file.assetId}/${file.id}`;
    // The original key has no extension; MediaConvert identifies the input from its contents.
    const result = await this.client.send(
      new CreateJobCommand({
        ClientRequestToken: file.id,
        Role: mediaConvert.roleArn,
        UserMetadata: { assetFileId: file.id },
        Settings: buildHlsJobSettings({
          inputUri,
          outputUri,
          segmentSeconds: HLS_SEGMENT_SECONDS,
          renditions: HLS_RENDITIONS,
        }),
      }),
    );

    if (!result.Job?.Id) {
      throw new Error('MediaConvert did not return a job ID.');
    }

    return { jobId: result.Job.Id };
  }
}
