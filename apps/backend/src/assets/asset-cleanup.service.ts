/**
 * Fails interrupted image/PDF processing, removes abandoned upload attempts, and then removes assets
 * left with neither files nor lesson references.
 */
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  ASSET_PROCESSING_TIMEOUT_MINUTES,
  ASSET_STALE_FILE_AFTER_HOURS,
  CLEANUP_BATCH_SIZE,
} from '../config/app-constants.js';
import { PROCESSING_TIMED_OUT } from './asset-rules.js';
import { AssetsRepository } from './assets.repository.js';

export interface AssetCleanupResult {
  stuckProcessingFailed: number;
  staleFilesDeleted: number;
  ghostAssetsDeleted: number;
}

@Injectable()
export class AssetCleanupService {
  constructor(
    private readonly assets: AssetsRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssetCleanupService.name);
  }

  /**
   * Fails one batch of stuck image/PDF processing (this unblocks replace and delete), then deletes
   * one batch of stale files and one batch of empty assets. File deletes queue their
   * storage prefixes through the database trigger; the storage cleanup job removes the objects.
   */
  async run(): Promise<AssetCleanupResult> {
    const processingCutoff = new Date(Date.now() - ASSET_PROCESSING_TIMEOUT_MINUTES * 60 * 1_000);
    const stuckProcessingFailed = await this.assets.failStuckProcessingFiles(
      processingCutoff,
      CLEANUP_BATCH_SIZE,
      PROCESSING_TIMED_OUT,
    );

    const staleCutoff = new Date(Date.now() - ASSET_STALE_FILE_AFTER_HOURS * 60 * 60 * 1_000);
    const staleFilesDeleted = await this.assets.deleteStaleFiles(staleCutoff, CLEANUP_BATCH_SIZE);

    // Removing stale files may leave empty assets, so this step is also limited per run.
    let ghostAssetsDeleted = 0;
    for (const assetId of await this.assets.findEmptyAssetIds(CLEANUP_BATCH_SIZE)) {
      if (await this.assets.deleteEmptyAsset(assetId)) {
        ghostAssetsDeleted += 1;
      } else {
        this.logger.debug(
          { assetId },
          'Ghost asset was referenced or already deleted during cleanup',
        );
      }
    }

    return { stuckProcessingFailed, staleFilesDeleted, ghostAssetsDeleted };
  }
}
