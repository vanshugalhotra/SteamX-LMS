import { plural } from '@/lib/plural';
import type { Asset, AssetFileStatus, AssetReplacement, AssetStatus, AssetType } from './types';

const CLEANUP_NOTE = 'Unfinished files are removed after 24 hours.';
const PROCESSING_MESSAGE = 'A new file is still processing. Try again when it is ready.';

/** By the API's `lastError` codes. */
const FILE_FAILURE_MESSAGES: Record<string, string> = {
  SIZE_MISMATCH: 'The uploaded file size did not match the selected file.',
  FILE_TOO_LARGE: 'The uploaded file exceeds the allowed size.',
  TYPE_MISMATCH: 'The uploaded file type did not match the selected file.',
  CONTENT_NOT_RECOGNIZED: 'The file contents could not be verified as the selected file type.',
  ASSET_TYPE_NOT_SUPPORTED: 'This file type is not supported.',
  PROCESSING_FAILED: 'The file uploaded, but could not be processed.',
  MEDIACONVERT_JOB_FAILED: 'The video could not be converted. Export it again as MP4.',
  PROCESSING_TIMED_OUT: 'Processing took too long.',
};

export function fileFailureMessage(lastError: string | null): string {
  return FILE_FAILURE_MESSAGES[lastError ?? ''] ?? 'The file could not be verified.';
}

/** An UPLOADING file is left out: an abandoned upload keeps that status until cleanup. */
function isProcessing(status: AssetFileStatus | undefined): boolean {
  return status === 'UPLOADED' || status === 'PROCESSING';
}

/** True while the server is still working on the asset's file or on its replacement. */
export function isAssetProcessing(asset: {
  file: { status: AssetFileStatus } | null;
  replacement: AssetReplacement | null;
}): boolean {
  return isProcessing(asset.file?.status) || isProcessing(asset.replacement?.status);
}

/** Why the live file was not replaced, or null when there is nothing to report. */
export function replacementNotice(replacement: AssetReplacement | null): string | null {
  if (replacement?.status === 'FAILED') {
    return `The last replacement failed: ${fileFailureMessage(replacement.lastError)} The current file is still live.`;
  }
  if (replacement?.status === 'UPLOADING') {
    return 'The last replacement did not finish. The current file is still live.';
  }
  return null;
}

/**
 * What needs attention on a library card, or null when all is well. A live file can have a newer
 * attempt behind it, which is also why a Ready asset can show up under Processing or Failed.
 */
export function libraryNote(
  asset: Pick<Asset, 'file' | 'replacement'>,
): { text: string; failed: boolean } | null {
  const { file, replacement } = asset;
  if (replacement?.status === 'FAILED') {
    return { text: 'The new file failed. The current file is still live.', failed: true };
  }
  if (replacement?.status === 'UPLOADING') {
    return {
      text: 'The new file did not finish uploading. The current file is still live.',
      failed: false,
    };
  }
  if (isProcessing(replacement?.status)) {
    return {
      text: 'A new file is processing. The current file stays live until it is ready.',
      failed: false,
    };
  }
  if (file?.status === 'FAILED') {
    return { text: fileFailureMessage(file.lastError), failed: true };
  }
  if (file?.status === 'UPLOADING') {
    return { text: 'The upload did not finish. Open the asset to try again.', failed: false };
  }
  if (isProcessing(file?.status)) {
    return { text: 'You can add it to lessons once it is ready.', failed: false };
  }
  return null;
}

/** Why delete is not offered, or null when it is. The API still has the final say. */
export function deleteBlockedReason(input: {
  usedInTotal: number;
  processing: boolean;
}): string | null {
  if (input.usedInTotal > 0) {
    const where = input.usedInTotal === 1 ? 'that lesson' : 'those lessons';
    return `Used in ${plural(input.usedInTotal, 'lesson')}. Remove it from ${where} first.`;
  }
  return input.processing ? PROCESSING_MESSAGE : null;
}

export function replaceBlockedReason(processing: boolean, assetType: AssetType): string | null {
  if (assetType === 'PPTX') return 'Replacing legacy PPTX assets is not supported.';
  return processing ? PROCESSING_MESSAGE : null;
}

export function canPreview(fileStatus?: AssetFileStatus, assetType?: AssetType): boolean {
  return fileStatus === 'READY' && assetType !== 'PPTX';
}

export function previewUnavailableMessage(
  file: Pick<NonNullable<Asset['file']>, 'status' | 'lastError'> | null,
  assetType: AssetType,
): string {
  if (assetType === 'PPTX') return 'Previewing legacy PowerPoint assets is not supported.';
  if (file === null) return 'No file has been uploaded yet.';
  if (file.status === 'FAILED') {
    return `${fileFailureMessage(file.lastError)} Upload the file again. ${CLEANUP_NOTE}`;
  }
  if (file.status === 'UPLOADING') {
    return `The upload did not finish. Upload the file again. ${CLEANUP_NOTE}`;
  }
  return 'Preview is available once processing finishes.';
}

export function nextStatus(status: AssetStatus): AssetStatus {
  return status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
}

export function statusActionLabel(status: AssetStatus): string {
  return status === 'ACTIVE' ? 'Archive' : 'Unarchive';
}
