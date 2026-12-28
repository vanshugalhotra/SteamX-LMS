import { putToStorage } from '@/lib/put-to-storage';
import type { UploadInstructions } from '../model/types';

export class AssetPutError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AssetPutError';
    this.status = status;
  }
}

/** Rejects with `AssetPutError`; see `putToStorage`. */
export function putAssetFile(
  upload: UploadInstructions,
  file: File,
  onProgress: (percent: number) => void,
) {
  return putToStorage(upload, file, onProgress, AssetPutError);
}
