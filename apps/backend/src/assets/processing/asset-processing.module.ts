import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaConvertClient } from '@aws-sdk/client-mediaconvert';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import type { Env } from '../../config/env.schema.js';
import { AssetType } from '../../generated/prisma/client.js';
import {
  AssetProcessorRegistry,
  ASSET_PROCESSORS,
  IMAGE_ASSET_PROCESSOR,
  PDF_ASSET_PROCESSOR,
} from './asset-processor.registry.js';
import { NoPlaybackAssetProcessor } from './no-playback-asset-processors.js';
import { MediaConvertVideoProcessor } from './mediaconvert-video-processor.js';

// Bounds every MediaConvert call so a hung socket cannot stall the poller or the complete request.
const MEDIACONVERT_CONNECTION_TIMEOUT_MS = 5_000;
const MEDIACONVERT_REQUEST_TIMEOUT_MS = 15_000;

export function createMediaConvertClient(options: {
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): MediaConvertClient {
  return new MediaConvertClient({
    region: options.region,
    requestHandler: new NodeHttpHandler({
      connectionTimeout: MEDIACONVERT_CONNECTION_TIMEOUT_MS,
      requestTimeout: MEDIACONVERT_REQUEST_TIMEOUT_MS,
    }),
    ...(options.accessKeyId &&
      options.secretAccessKey && {
        credentials: {
          accessKeyId: options.accessKeyId,
          secretAccessKey: options.secretAccessKey,
        },
      }),
  });
}

/** Registers one processor per supported type and exposes the lookup registry. */
@Module({
  providers: [
    {
      provide: MediaConvertClient,
      useFactory: (config: ConfigService<Env, true>) =>
        createMediaConvertClient({
          region: config.get('storage.region', { infer: true }),
          accessKeyId: config.get('storage.accessKeyId', { infer: true }),
          secretAccessKey: config.get('storage.secretAccessKey', { infer: true }),
        }),
      inject: [ConfigService],
    },
    {
      provide: IMAGE_ASSET_PROCESSOR,
      useFactory: () => new NoPlaybackAssetProcessor(AssetType.IMAGE),
    },
    {
      provide: PDF_ASSET_PROCESSOR,
      useFactory: () => new NoPlaybackAssetProcessor(AssetType.PDF),
    },
    MediaConvertVideoProcessor,
    {
      provide: ASSET_PROCESSORS,
      // Each provider token identifies one processor instance; the registry validates the combined set.
      useFactory: (
        imageProcessor: NoPlaybackAssetProcessor,
        pdfProcessor: NoPlaybackAssetProcessor,
        videoProcessor: MediaConvertVideoProcessor,
      ) => [imageProcessor, pdfProcessor, videoProcessor],
      inject: [IMAGE_ASSET_PROCESSOR, PDF_ASSET_PROCESSOR, MediaConvertVideoProcessor],
    },
    AssetProcessorRegistry,
  ],
  exports: [AssetProcessorRegistry, MediaConvertClient],
})
export class AssetProcessingModule {}
