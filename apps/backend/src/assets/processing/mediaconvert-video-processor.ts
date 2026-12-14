import { CreateJobCommand, MediaConvertClient } from '@aws-sdk/client-mediaconvert';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssetType } from '../../generated/prisma/client.js';
import type { AssetFile } from '../../generated/prisma/client.js';
import type { Env } from '../../config/env.schema.js';
import { VIDEO_HLS_RENDITIONS, VIDEO_HLS_SEGMENT_SECONDS } from '../../config/app-constants.js';
import type { AssetProcessor } from './asset-processor.js';
import { buildHlsJobSettings } from './hls-job-settings.js';

/** Creates an asynchronous HLS job for each uploaded video. */
@Injectable()
export class MediaConvertVideoProcessor implements AssetProcessor {
  readonly type = AssetType.VIDEO;

  constructor(
    private readonly client: MediaConvertClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async process(file: AssetFile): Promise<{ jobId: string }> {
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
          segmentSeconds: VIDEO_HLS_SEGMENT_SECONDS,
          renditions: VIDEO_HLS_RENDITIONS,
        }),
      }),
    );

    if (!result.Job?.Id) {
      throw new Error('MediaConvert did not return a job ID.');
    }

    return { jobId: result.Job.Id };
  }
}
