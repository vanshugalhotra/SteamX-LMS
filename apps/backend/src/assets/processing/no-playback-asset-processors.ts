import { Injectable } from '@nestjs/common';
import type { AssetFile } from '../../generated/prisma/client.js';
import type { SupportedAssetType } from '../asset-rules.js';
import type { AssetProcessor } from './asset-processor.js';

/** Images and PDFs are directly usable after upload and need no playback object. */
@Injectable()
export class NoPlaybackAssetProcessor implements AssetProcessor {
  constructor(readonly type: Extract<SupportedAssetType, 'IMAGE' | 'PDF'>) {}

  /** Returns no playback object because images and PDFs use the original upload. */
  async process(_file: AssetFile): Promise<{ playbackKey: null }> {
    return { playbackKey: null };
  }
}
