import type { AssetFile, AssetType } from '../../generated/prisma/client.js';

export type ProcessableAssetFile = Pick<AssetFile, 'id' | 'assetId' | 'storageKey'>;

/** Per-type contract for processing an uploaded original into serving metadata. */
export interface AssetProcessor {
  readonly type: AssetType;
  /** Returns ready playback metadata or an asynchronous job identifier. */
  process(file: ProcessableAssetFile): Promise<AssetProcessingResult>;
}

export type AssetProcessingResult = { playbackKey: string | null } | { jobId: string };
