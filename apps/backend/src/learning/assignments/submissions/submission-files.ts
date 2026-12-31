import { PPTX_MIME_TYPE } from '../../../assignments/blueprint/constants.js';
import { MAX_SUBMISSION_FILE_BYTES } from '../../../config/app-constants.js';

export const MEBIBYTE = 1024 * 1024;

export const MIME_TYPES = {
  'application/pdf': { category: 'PDF', extension: '.pdf' },
  'image/jpeg': { category: 'IMAGE', extension: '.jpg' },
  'image/png': { category: 'IMAGE', extension: '.png' },
  'image/webp': { category: 'IMAGE', extension: '.webp' },
  [PPTX_MIME_TYPE]: { category: 'PPTX', extension: '.pptx' },
} as const;

export type SubmissionFileCandidate = {
  itemId: string;
  pendingKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export class SubmissionFileConfigError extends Error {
  constructor() {
    super('Invalid FILE_UPLOAD item configuration.');
    this.name = SubmissionFileConfigError.name;
  }
}

export function fileUploadConfig(config: unknown): {
  maxFiles: number;
  maxSizeMb: number;
  allowedTypes: string[];
} {
  if (
    config === null ||
    typeof config !== 'object' ||
    Array.isArray(config) ||
    !('maxFiles' in config) ||
    !('maxSizeMb' in config) ||
    !('allowedTypes' in config) ||
    typeof config.maxFiles !== 'number' ||
    typeof config.maxSizeMb !== 'number' ||
    !Array.isArray(config.allowedTypes) ||
    !config.allowedTypes.every((type) => typeof type === 'string')
  ) {
    throw new SubmissionFileConfigError();
  }
  return {
    maxFiles: config.maxFiles,
    maxSizeMb: config.maxSizeMb,
    allowedTypes: config.allowedTypes,
  };
}

export function fileSizeLimit(maxSizeMb: number): number {
  return Math.min(maxSizeMb * MEBIBYTE, MAX_SUBMISSION_FILE_BYTES);
}

export function normalizeContentType(contentType: string): string {
  return contentType.split(';', 1)[0]!.trim().toLowerCase();
}

export function extensionForMime(mimeType: string): string {
  const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
  if (!fileType) {
    throw new Error('Expected a supported submission file MIME type.');
  }
  return fileType.extension;
}

export function hasExpectedFileMagic(mimeType: string, bytes: Buffer): boolean {
  if (mimeType === 'application/pdf') {
    return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === PPTX_MIME_TYPE) {
    return bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  }
  return false;
}

/**
 * A PPTX is a ZIP, so its magic bytes also match .docm, .jar and other archives. The teacher
 * downloads it under the student's filename, so that name must end in .pptx.
 */
export function hasExpectedFilename(mimeType: string, filename: string): boolean {
  return mimeType !== PPTX_MIME_TYPE || filename.trim().toLowerCase().endsWith('.pptx');
}
