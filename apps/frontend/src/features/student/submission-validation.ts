import type { StudentAssignmentDetail } from './model/types';

const DEFAULT_TEXT_MAX_LENGTH = 20_000;

export function textMaxLength(detail: StudentAssignmentDetail, itemId: string) {
  const item = detail.items.find((candidate) => candidate.id === itemId);
  if (
    item?.config &&
    typeof item.config === 'object' &&
    !Array.isArray(item.config) &&
    'maxLength' in item.config &&
    typeof item.config.maxLength === 'number'
  ) {
    return item.config.maxLength;
  }
  return DEFAULT_TEXT_MAX_LENGTH;
}

const MEBIBYTE = 1024 * 1024;
const MAX_SUBMISSION_FILE_BYTES = 25 * MEBIBYTE;

export interface StudentFileUploadConfig {
  maxFiles: number;
  maxSizeMb: number;
  allowedTypes: string[];
}

export function fileUploadConfig(itemConfig: unknown): StudentFileUploadConfig | null {
  if (
    itemConfig === null ||
    typeof itemConfig !== 'object' ||
    Array.isArray(itemConfig) ||
    !('maxFiles' in itemConfig) ||
    !('maxSizeMb' in itemConfig) ||
    !('allowedTypes' in itemConfig) ||
    typeof itemConfig.maxFiles !== 'number' ||
    typeof itemConfig.maxSizeMb !== 'number' ||
    !Array.isArray(itemConfig.allowedTypes) ||
    !itemConfig.allowedTypes.every((type) => typeof type === 'string')
  ) {
    return null;
  }
  return {
    maxFiles: itemConfig.maxFiles,
    maxSizeMb: itemConfig.maxSizeMb,
    allowedTypes: itemConfig.allowedTypes,
  };
}

const MIME_BY_CATEGORY: Record<string, Set<string>> = {
  PDF: new Set(['application/pdf']),
  IMAGE: new Set(['image/jpeg', 'image/png', 'image/webp']),
};

const EXTENSION_BY_CATEGORY: Record<string, Set<string>> = {
  PDF: new Set(['pdf']),
  IMAGE: new Set(['jpg', 'jpeg', 'png', 'webp']),
};

export function validateStudentFile(
  file: File,
  config: StudentFileUploadConfig,
): string | null {
  if (file.name.length > 255) {
    return 'The filename must be 255 characters or fewer.';
  }
  if (file.size <= 0) {
    return 'The file is empty. Choose a non-empty file.';
  }
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mimeType = file.type.trim().toLowerCase();
  const allowedMimeTypes = config.allowedTypes.flatMap((category) =>
    Array.from(MIME_BY_CATEGORY[category] ?? []),
  );
  const allowedExtensions = config.allowedTypes.flatMap((category) =>
    Array.from(EXTENSION_BY_CATEGORY[category] ?? []),
  );
  if (
    (!mimeType || !allowedMimeTypes.includes(mimeType)) ||
    !allowedExtensions.includes(extension)
  ) {
    return `Choose an allowed file type: ${allowedTypesLabel(config.allowedTypes)}.`;
  }
  const sizeLimit = Math.min(config.maxSizeMb * MEBIBYTE, MAX_SUBMISSION_FILE_BYTES);
  if (file.size > sizeLimit) {
    return `This file exceeds the ${formatFileSize(sizeLimit)} limit.`;
  }
  return null;
}

export function allowedTypesLabel(allowedTypes: string[]) {
  if (allowedTypes.includes('PDF') && allowedTypes.includes('IMAGE')) return 'PDF, JPG, PNG, or WebP';
  if (allowedTypes.includes('PDF')) return 'PDF';
  if (allowedTypes.includes('IMAGE')) return 'JPG, PNG, or WebP';
  return 'a supported file';
}

export function formatFileSize(bytes: number) {
  if (bytes >= MEBIBYTE && bytes % MEBIBYTE === 0) return `${String(bytes / MEBIBYTE)} MiB`;
  return `${String(Math.ceil(bytes / 1024))} KiB`;
}
