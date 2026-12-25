// What the protected video and PDF viewers share: which asset to open and how to ask for access.
import { useMemo } from 'react';
import { fetchAssetAccess } from '@/features/admin/assets/api/api';
import type { AssetAccess } from '@/features/admin/assets/model/types';
import { fetchStudentLessonAssetAccess } from '@/features/student/api/api';
import type { StudentLearningLessonAssetAccess } from '@/features/student/model/types';

export type ProtectedMediaReference =
  | { kind: 'lesson'; deliveryId: string; lessonId: string; assetId: string }
  | { kind: 'asset'; assetId: string };

export function requestAssetAccess(
  reference: ProtectedMediaReference,
  signal: AbortSignal,
): Promise<StudentLearningLessonAssetAccess | AssetAccess> {
  if (reference.kind === 'lesson') {
    return fetchStudentLessonAssetAccess(
      reference.deliveryId,
      reference.lessonId,
      reference.assetId,
      signal,
    );
  }
  return fetchAssetAccess(reference.assetId, signal);
}

/** Identifies the asset behind a reference, so a different asset gets a fresh viewer. */
export function getReferenceKey(reference: ProtectedMediaReference) {
  return reference.kind === 'lesson'
    ? `lesson:${reference.deliveryId}:${reference.lessonId}:${reference.assetId}`
    : `asset:${reference.assetId}`;
}

/** Keeps the same object while the ids stay the same, even if the parent passes a new one. */
export function useStableReference(reference: ProtectedMediaReference) {
  const kind = reference.kind;
  const assetId = reference.assetId;
  const deliveryId = reference.kind === 'lesson' ? reference.deliveryId : undefined;
  const lessonId = reference.kind === 'lesson' ? reference.lessonId : undefined;
  return useMemo<ProtectedMediaReference>(() => {
    if (kind === 'lesson' && deliveryId !== undefined && lessonId !== undefined) {
      return { kind: 'lesson', deliveryId, lessonId, assetId };
    }
    return { kind: 'asset', assetId };
  }, [assetId, deliveryId, kind, lessonId]);
}
