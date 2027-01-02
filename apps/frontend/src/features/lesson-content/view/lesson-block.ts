/** The parts of a lesson that the read-only view needs, and safe ways to read block content. */
import type { JSONContent } from '@tiptap/react';
import type { WatermarkIdentity } from '../viewers/Watermark';

export interface LessonBlock {
  id: string;
  type: string;
  assetId?: string;
  content: Record<string, unknown>;
  columns?: [LessonBlock | null, LessonBlock | null];
}

export interface LessonAsset {
  id: string;
  title: string;
  status?: string;
  file?: { status: string; originalFilename?: string | null } | null;
}

interface AssetUrlQuery {
  data?: { url: string; viewer?: WatermarkIdentity };
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<{ data?: { url: string } }>;
}

export type UseAssetUrl = (assetId: string) => AssetUrlQuery;

/** Set for students, whose files are checked against the lesson. */
export interface LessonReference {
  deliveryId: string;
  lessonId: string;
}

const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

export function getDocument(value: unknown): JSONContent {
  if (typeof value !== 'object' || value === null || !('type' in value)) return EMPTY_DOC;
  return value as JSONContent;
}

export function getString(content: Record<string, unknown>, key: string) {
  const value = content[key];
  return typeof value === 'string' ? value : '';
}

export function getOption<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}
