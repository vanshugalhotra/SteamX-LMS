import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AssetsController } from './assets.controller.js';
import { AssetUsageRepository } from './asset-usage.repository.js';
import { AssetsRepository } from './assets.repository.js';
import { AssetsService } from './assets.service.js';
import { AssetUploadsService } from './asset-uploads.service.js';
import { AssetAccessService } from './asset-access.service.js';
import { MediaCookieSigner } from './media-cookie-signer.js';
import { AssetCleanupService } from './asset-cleanup.service.js';
import { AssetCleanupScheduler } from './asset-cleanup-scheduler.js';
import { AssetProcessingModule } from './processing/asset-processing.module.js';
import { MediaConvertStatusService } from './processing/mediaconvert-status.service.js';
import { MediaConvertStatusScheduler } from './processing/mediaconvert-status-scheduler.js';

/** Wires asset persistence and routes to the shared storage and processing boundaries. */
@Module({
  imports: [PrismaModule, AuditModule, StorageModule, AssetProcessingModule],
  controllers: [AssetsController],
  providers: [
    AssetsRepository,
    AssetUsageRepository,
    AssetsService,
    AssetUploadsService,
    AssetAccessService,
    MediaCookieSigner,
    AssetCleanupService,
    AssetCleanupScheduler,
    MediaConvertStatusService,
    MediaConvertStatusScheduler,
  ],
  exports: [AssetsService, AssetAccessService],
})
export class AssetsModule {}
