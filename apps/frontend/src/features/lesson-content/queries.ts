import { useQuery } from '@tanstack/react-query';
import { fetchStudentLessonAssetAccess, fetchStudentLessonContent } from './api';

/** A lesson as the students of this delivery see it. Teachers preview it with the same query. */
export function useStudentLessonContent(deliveryId: string, lessonId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['student-lesson-content', deliveryId, lessonId],
    queryFn: () => fetchStudentLessonContent(deliveryId, lessonId),
    enabled: Boolean(deliveryId && lessonId && enabled),
    retry: false,
  });
}

export function useStudentLessonAssetAccess(deliveryId: string, lessonId: string, assetId: string) {
  return useQuery({
    queryKey: ['student-lesson-asset-access', deliveryId, lessonId, assetId],
    queryFn: () => fetchStudentLessonAssetAccess(deliveryId, lessonId, assetId),
    enabled: Boolean(deliveryId && lessonId && assetId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}
