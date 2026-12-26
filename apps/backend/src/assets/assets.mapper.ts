import { AssetFileStatus } from '../generated/prisma/client.js';
import type { Asset, AssetFile } from '../generated/prisma/client.js';
import type { CreateUploadUrlResult } from '../storage/storage.types.js';
import {
  AssetDto,
  AssetFileDto,
  CreateAssetResponseDto,
  UploadInstructionsDto,
} from './dto/asset-response.dto.js';
import type {
  AssetLibraryDetailDto,
  AssetListItemDto,
  AssetReplacementDto,
} from './dto/asset-library-response.dto.js';
import type {
  AssetDetailRecord,
  AssetFileSelection,
  AssetLibraryRecord,
  AssetSummary,
  AssetSummaryRecord,
} from './assets.types.js';

/** READY is the serving file; before one exists, the newest upload attempt is current. */
export function pickCurrentFile(files: AssetFileSelection[]): AssetFileSelection | null {
  return files.find((file) => file.status === AssetFileStatus.READY) ?? pickNewestFile(files);
}

/** The running or failed attempt to replace the serving file, or null when there is none. */
export function pickReplacement(files: AssetFileSelection[]): AssetFileSelection | null {
  const newest = pickNewestFile(files);
  return newest?.id === pickCurrentFile(files)?.id ? null : newest;
}

function pickNewestFile(files: AssetFileSelection[]): AssetFileSelection | null {
  return (
    [...files].sort(
      (left, right) =>
        right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id),
    )[0] ?? null
  );
}

/** Exposes only the asset fields intended for API clients. */
export function toAssetDto(asset: Asset): AssetDto {
  return {
    id: asset.id,
    type: asset.type,
    title: asset.title,
    status: asset.status,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  };
}

/** File state common to every asset view; storage keys and job IDs are never included. */
function toFileSummary(file: AssetFileSelection): NonNullable<AssetSummary['file']> {
  return {
    status: file.status,
    originalFilename: file.originalFilename,
    mimeType: file.mimeType,
    // Prisma BigInt values are not JSON-serializable, so response DTOs expose numbers.
    sizeBytes: file.sizeBytes === null ? null : Number(file.sizeBytes),
    lastError: file.lastError,
  };
}

function toReplacementDto(files: AssetFileSelection[]): AssetReplacementDto | null {
  const replacement = pickReplacement(files);
  return replacement ? { status: replacement.status, lastError: replacement.lastError } : null;
}

/** Shapes file state for JSON responses without exposing storage internals. */
export function toAssetFileDto(file: AssetFileSelection): AssetFileDto {
  return {
    id: file.id,
    assetId: file.assetId,
    ...toFileSummary(file),
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  };
}

/** Summary used by lesson content; uses the READY file, else the latest attempt. */
export function toAssetSummary(asset: AssetSummaryRecord): AssetSummary {
  const file = pickCurrentFile(asset.files);
  return {
    id: asset.id,
    type: asset.type,
    title: asset.title,
    status: asset.status,
    file: file ? toFileSummary(file) : null,
  };
}

export function toAssetListItemDto(asset: AssetLibraryRecord): AssetListItemDto {
  const file = pickCurrentFile(asset.files);
  return {
    id: asset.id,
    type: asset.type,
    title: asset.title,
    status: asset.status,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
    file: file ? { id: file.id, ...toFileSummary(file) } : null,
    replacement: toReplacementDto(asset.files),
  };
}

export function toAssetLibraryDetailDto(
  asset: AssetDetailRecord,
  usedIn: AssetLibraryDetailDto['usedIn'],
): AssetLibraryDetailDto {
  const file = pickCurrentFile(asset.files);
  return {
    id: asset.id,
    type: asset.type,
    title: asset.title,
    status: asset.status,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
    file: file ? toAssetFileDto(file) : null,
    replacement: toReplacementDto(asset.files),
    usedIn,
  };
}

/** Copies the storage contract into the API's upload-instructions shape. */
export function toUploadInstructionsDto(upload: CreateUploadUrlResult): UploadInstructionsDto {
  return {
    url: upload.url,
    method: upload.method,
    headers: upload.headers,
    expiresAt: upload.expiresAt,
  };
}

/** Builds the POST response from explicitly mapped database and storage values. */
export function toCreateAssetResponse(
  asset: Asset,
  file: AssetFile,
  upload: CreateUploadUrlResult,
): CreateAssetResponseDto {
  return {
    asset: toAssetDto(asset),
    file: toAssetFileDto(file),
    upload: toUploadInstructionsDto(upload),
  };
}
