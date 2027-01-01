import { formatFileSize } from '@/lib/file-size';
import { FileText, Image as ImageIcon, Play } from 'lucide-react';
import type { AssetFileStatus, AssetSort, AssetStatus, AssetType } from '../model/types';
import type { ErrorOverrides } from '@/lib/api-errors';
import { formatDate } from '@/lib/date-helper';

export const ASSETS_PAGE_SIZE = 12;

const TYPE_PRESENTATION: Record<AssetType, { label: string; icon: typeof ImageIcon }> = {
  IMAGE: { label: 'Image', icon: ImageIcon },
  VIDEO: { label: 'MP4', icon: Play },
  PDF: { label: 'PDF', icon: FileText },
  PPTX: { label: 'Unsupported type', icon: FileText },
};

type AssetPresentation = (typeof TYPE_PRESENTATION)[AssetType];

const IMAGE_MIME_PRESENTATION: Record<string, AssetPresentation> = {
  'image/jpeg': { label: 'JPG', icon: ImageIcon },
  'image/webp': { label: 'WebP', icon: ImageIcon },
  'image/png': { label: 'PNG', icon: ImageIcon },
};

export const FILE_STATUS_PRESENTATION: Record<
  AssetFileStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  UPLOADING: { label: 'Not finished', variant: 'warning' },
  UPLOADED: { label: 'Uploaded', variant: 'warning' },
  PROCESSING: { label: 'Processing', variant: 'warning' },
  READY: { label: 'Ready', variant: 'success' },
  FAILED: { label: 'Failed', variant: 'danger' },
};

export type AssetTypeFilter = Exclude<AssetType, 'PPTX'> | 'ALL';

export const ASSET_TYPE_FILTERS = [
  { value: 'ALL', label: 'All types' },
  { value: 'IMAGE', label: 'Images' },
  { value: 'VIDEO', label: 'Videos' },
  { value: 'PDF', label: 'PDFs' },
] satisfies { value: AssetTypeFilter; label: string }[];

/** UPLOADED is left out: a file passes through it within one request, so it is almost always empty. */
export type AssetFileStatusFilter = Exclude<AssetFileStatus, 'UPLOADED'> | 'ALL';

/** The words match the badges on the cards. */
export const ASSET_FILE_STATUS_FILTERS: { value: AssetFileStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All assets' },
  { value: 'READY', label: FILE_STATUS_PRESENTATION.READY.label },
  { value: 'PROCESSING', label: FILE_STATUS_PRESENTATION.PROCESSING.label },
  { value: 'UPLOADING', label: FILE_STATUS_PRESENTATION.UPLOADING.label },
  { value: 'FAILED', label: FILE_STATUS_PRESENTATION.FAILED.label },
];

export const ASSET_STATUS_FILTERS: { value: AssetStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'Active assets' },
  { value: 'ARCHIVED', label: 'Archived assets' },
];

/** The backend sorts each key in its natural direction. */
export const ASSET_SORT_OPTIONS: { value: AssetSort; label: string }[] = [
  { value: 'created', label: 'Newest first' },
  { value: 'title', label: 'Title (A to Z)' },
  { value: 'updated', label: 'Recently updated' },
];

/** Mirrors the backend title limit (AssetDto). */
export const ASSET_TITLE_MAX_LENGTH = 200;

/** "120 MB of 480 MB · 25%" */
export function formatUploadProgress(sizeBytes: number, percent: number): string {
  const sentBytes = Math.round((sizeBytes * percent) / 100);
  return `${formatFileSize(sentBytes)} of ${formatFileSize(sizeBytes)} · ${String(percent)}%`;
}

/** Leave dialog while a file is being sent. */
export const UPLOAD_LEAVE_TEXT = {
  title: 'Upload in progress',
  description: 'Leaving will stop it.',
  confirmLabel: 'Stop upload',
  cancelLabel: 'Stay',
};

export function formatAssetDate(date: string): string {
  return formatDate(date, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getAssetPresentation(type: AssetType, mimeType: string | null | undefined) {
  const mime = mimeType?.toLowerCase();
  if (type === 'IMAGE' && mime) return IMAGE_MIME_PRESENTATION[mime] ?? TYPE_PRESENTATION[type];
  return TYPE_PRESENTATION[type];
}

/** File picker filter for a replacement. Keep in sync with upload-validation.ts. */
export const ASSET_ACCEPT: Record<AssetType, string> = {
  IMAGE: '.jpg,.jpeg,.png,.webp',
  VIDEO: '.mp4',
  PDF: '.pdf',
  PPTX: '',
};

/** Asset-specific wording on top of the default messages. */
export const ASSET_ERRORS: ErrorOverrides = {
  RESOURCE_IN_USE: 'This asset is used in lessons. Remove it from them first.',
};
