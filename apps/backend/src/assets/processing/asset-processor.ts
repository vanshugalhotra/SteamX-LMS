import type { AssetFile, AssetType } from '../../generated/prisma/client.js';

/** Per-type contract for processing an uploaded original into serving metadata. */
export interface AssetProcessor {
  readonly type: AssetType;
  /** Returns ready playback metadata or an asynchronous job identifier. */
  process(file: AssetFile): Promise<AssetProcessingResult>;
}

export type AssetProcessingResult = { playbackKey: string | null } | { jobId: string };
