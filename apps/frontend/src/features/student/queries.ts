import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  completeStudentLesson,
  fetchStudentCourses,
  fetchStudentDeliveryOutline,
  fetchStudentDeliveryProgress,
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
} from './api/api';

export const studentCourseKeys = {
  all: ['student-learning-courses'] as const,
  page: (page: number) => [...studentCourseKeys.all, page] as const,
};

export const studentDeliveryKeys = {
  all: ['student-learning-deliveries'] as const,
  outline: (deliveryId: string) => [...studentDeliveryKeys.all, deliveryId, 'outline'] as const,
  progress: (deliveryId: string) => [...studentDeliveryKeys.all, deliveryId, 'progress'] as const,
  lessonContent: (deliveryId: string, lessonId: string) =>
    [...studentDeliveryKeys.all, deliveryId, 'lessons', lessonId, 'content'] as const,
  lessonAssetAccess: (deliveryId: string, lessonId: string, assetId: string) =>
    [
      ...studentDeliveryKeys.all,
      deliveryId,
      'lessons',
      lessonId,
      'assets',
      assetId,
      'access',
    ] as const,
};

export function useStudentCourses(page = 1) {
  return useQuery({
    queryKey: studentCourseKeys.page(page),
    queryFn: () => fetchStudentCourses(page),
    placeholderData: keepPreviousData,
  });
}

export function useStudentDeliveryOutline(deliveryId: string) {
  return useQuery({
    queryKey: studentDeliveryKeys.outline(deliveryId),
    queryFn: () => fetchStudentDeliveryOutline(deliveryId),
    enabled: Boolean(deliveryId),
  });
}

export function useStudentDeliveryProgress(deliveryId: string) {
  return useQuery({
    queryKey: studentDeliveryKeys.progress(deliveryId),
    queryFn: () => fetchStudentDeliveryProgress(deliveryId),
    enabled: Boolean(deliveryId),
  });
}

export function useStudentLessonContent(deliveryId: string, lessonId: string, enabled: boolean) {
  return useQuery({
    queryKey: studentDeliveryKeys.lessonContent(deliveryId, lessonId),
    queryFn: () => fetchStudentLessonContent(deliveryId, lessonId),
    enabled: Boolean(deliveryId && lessonId && enabled),
    retry: false,
  });
}

export function useCompleteStudentLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ deliveryId, lessonId }: { deliveryId: string; lessonId: string }) =>
      completeStudentLesson(deliveryId, lessonId),
    onSuccess: async (_completion, { deliveryId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) }),
        queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.progress(deliveryId) }),
        queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
      ]);
    },
  });
}

export function useStudentLessonAssetAccess(deliveryId: string, lessonId: string, assetId: string) {
  return useQuery({
    queryKey: studentDeliveryKeys.lessonAssetAccess(deliveryId, lessonId, assetId),
    queryFn: () => fetchStudentLessonAssetAccess(deliveryId, lessonId, assetId),
    enabled: Boolean(deliveryId && lessonId && assetId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}
