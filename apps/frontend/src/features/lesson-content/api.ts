import { apiFetch } from '@/lib/api-client';
import type {
  AssetAccess,
  StudentLearningLessonAssetAccess,
  StudentLearningLessonContent,
} from './types';

const lessonPath = (deliveryId: string, lessonId: string) =>
  `/learning/deliveries/${deliveryId}/lessons/${lessonId}`;

/** GET /assets/:id/access */
export function fetchAssetAccess(id: string, signal?: AbortSignal) {
  const path = `/assets/${id}/access`;
  return signal ? apiFetch<AssetAccess>(path, { signal }) : apiFetch<AssetAccess>(path);
}

/** GET /learning/deliveries/:id/lessons/:lessonId/content; only student-visible lessons are served. */
export function fetchStudentLessonContent(deliveryId: string, lessonId: string) {
  return apiFetch<StudentLearningLessonContent>(`${lessonPath(deliveryId, lessonId)}/content`);
}

/** GET /learning/deliveries/:id/lessons/:lessonId/assets/:assetId/access */
export function fetchStudentLessonAssetAccess(
  deliveryId: string,
  lessonId: string,
  assetId: string,
  signal?: AbortSignal,
) {
  const path = `${lessonPath(deliveryId, lessonId)}/assets/${assetId}/access`;
  return signal
    ? apiFetch<StudentLearningLessonAssetAccess>(path, { signal })
    : apiFetch<StudentLearningLessonAssetAccess>(path);
}
