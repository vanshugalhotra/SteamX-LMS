import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaConvertClient } from '@aws-sdk/client-mediaconvert';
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

/** Registers one processor per supported type and exposes the lookup registry. */
@Module({
  providers: [
    {
      provide: MediaConvertClient,
      useFactory: (config: ConfigService<Env, true>) =>
        new MediaConvertClient({ region: config.get('storage.region', { infer: true }) }),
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
