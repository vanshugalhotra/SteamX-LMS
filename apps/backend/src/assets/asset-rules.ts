/** Holds upload-type, declared-metadata, size, content-signature and asset ID rules. */
import { z } from 'zod';
import { AssetType } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import type { FileKind } from './file-signatures.js';
import { detectFileKind } from './file-signatures.js';

/** Upload types supported now; the database enum intentionally also contains legacy PPTX. */
export const SUPPORTED_ASSET_TYPES = [AssetType.IMAGE, AssetType.PDF, AssetType.VIDEO] as const;

export type SupportedAssetType = (typeof SUPPORTED_ASSET_TYPES)[number];
export type AssetLimits = {
  image: number;
  pdf: number;
  video: number;
};
export const MIN_UPLOAD_BYTES = 16;
/** lastError for a file whose processing never finished (video poller and asset cleanup). */
export const PROCESSING_TIMED_OUT = 'PROCESSING_TIMED_OUT';
export type AssetRuleErrorCode =
  | 'ASSET_TYPE_NOT_SUPPORTED'
  | 'MIME_NOT_ALLOWED'
  | 'FILE_TOO_SMALL'
  | 'FILE_TOO_LARGE'
  | 'FILE_SIZE_INVALID';
export type UploadVerificationFailureCode =
  'SIZE_MISMATCH' | 'FILE_TOO_LARGE' | 'TYPE_MISMATCH' | 'CONTENT_NOT_RECOGNIZED';

const ALLOWED_MIME_TYPES: Record<SupportedAssetType, readonly string[]> = {
  [AssetType.IMAGE]: ['image/jpeg', 'image/png', 'image/webp'],
  [AssetType.PDF]: ['application/pdf'],
  [AssetType.VIDEO]: ['video/mp4'],
};

const MIME_SIGNATURE_KIND: Record<string, FileKind> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'application/pdf': 'PDF',
  'video/mp4': 'MP4',
};

export class AssetRuleError extends Error {
  constructor(
    readonly code: AssetRuleErrorCode,
    message: string,
  ) {
    super(message);
    this.name = AssetRuleError.name;
  }
}

/** Narrows the database enum to the formats this upload endpoint currently accepts. */
export function isSupportedAssetType(type: string): type is SupportedAssetType {
  return SUPPORTED_ASSET_TYPES.some((supportedType) => supportedType === type);
}

/** MIME comparisons are case-insensitive and ignore surrounding whitespace, not parameters. */
export function normalizeMimeType(mimeType: string): string {
  return mimeType.trim().toLowerCase();
}

/** Checks type, declared MIME, integer size, and the configured per-type ceiling. */
export function validateAssetUpload(
  type: string,
  mimeType: string,
  sizeBytes: number,
  limits: AssetLimits,
): SupportedAssetType {
  if (!isSupportedAssetType(type)) {
    throw new AssetRuleError(
      API_ERROR.ASSET_TYPE_NOT_SUPPORTED.code,
      API_ERROR.ASSET_TYPE_NOT_SUPPORTED.message,
    );
  }

  const normalizedMimeType = normalizeMimeType(mimeType);
  if (!ALLOWED_MIME_TYPES[type].includes(normalizedMimeType)) {
    throw new AssetRuleError('MIME_NOT_ALLOWED', 'The MIME type is not allowed for this asset.');
  }

  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    throw new AssetRuleError('FILE_SIZE_INVALID', 'File size must be a positive integer.');
  }
  if (sizeBytes < MIN_UPLOAD_BYTES) {
    throw new AssetRuleError(
      'FILE_TOO_SMALL',
      `File must be at least ${MIN_UPLOAD_BYTES} bytes for signature verification.`,
    );
  }

  const limit = {
    [AssetType.IMAGE]: limits.image,
    [AssetType.PDF]: limits.pdf,
    [AssetType.VIDEO]: limits.video,
  }[type];
  if (sizeBytes > limit) {
    throw new AssetRuleError('FILE_TOO_LARGE', 'File exceeds the maximum size for this asset.');
  }
  return type;
}

/** Returns the signature expected for an allowed MIME, or null for an unknown MIME. */
export function expectedFileKindForMime(mimeType: string): FileKind | null {
  return MIME_SIGNATURE_KIND[normalizeMimeType(mimeType)] ?? null;
}

/** Strips optional MIME parameters returned by object storage before comparing content types. */
export function normalizeStoredContentType(contentType: string): string {
  return normalizeMimeType(contentType.split(';', 1)[0] ?? '');
}

/** Verifies HEAD metadata before the caller spends an extra storage request reading file bytes. */
export function verifyUploadHead(input: {
  assetType: SupportedAssetType;
  declaredSizeBytes: number;
  declaredMimeType: string;
  actualSizeBytes: number;
  actualContentType: string;
  limits: AssetLimits;
}): UploadVerificationFailureCode | null {
  if (input.actualSizeBytes !== input.declaredSizeBytes) {
    return 'SIZE_MISMATCH';
  }

  const limit = {
    [AssetType.IMAGE]: input.limits.image,
    [AssetType.PDF]: input.limits.pdf,
    [AssetType.VIDEO]: input.limits.video,
  }[input.assetType];
  if (input.actualSizeBytes <= 0 || input.actualSizeBytes > limit) {
    return 'FILE_TOO_LARGE';
  }

  if (
    normalizeStoredContentType(input.actualContentType) !==
    normalizeMimeType(input.declaredMimeType)
  ) {
    return 'TYPE_MISMATCH';
  }
  return null;
}

/** Confirms the bytes match the signature expected for the MIME declared at upload creation. */
export function verifyUploadSignature(
  declaredMimeType: string,
  bytes: Buffer,
): UploadVerificationFailureCode | null {
  const expectedKind = expectedFileKindForMime(declaredMimeType);
  return expectedKind !== null && detectFileKind(bytes) === expectedKind
    ? null
    : 'CONTENT_NOT_RECOGNIZED';
}

/** Keeps storage keys independent of client-controlled filenames. */
export function buildOriginalKey(assetId: string, fileId: string): string {
  return `assets/${assetId}/${fileId}/original`;
}

const UUID_SCHEMA = z.uuid();

/** Lowercases a valid UUID; returns null for malformed IDs so callers answer 404, as for a missing asset. */
export function normalizeUuid(value: string): string | null {
  return UUID_SCHEMA.safeParse(value).success ? value.toLowerCase() : null;
}
