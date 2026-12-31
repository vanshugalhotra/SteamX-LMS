import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assetKeys } from '@/features/admin/assets/queries';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import {
  copyLesson,
  createLesson,
  deleteLesson,
  fetchLesson,
  fetchLessonContent,
  reorderLessons,
  saveLessonContent,
  updateLesson,
  updateLessonStatus,
} from './api/api';
import type {
  CreateLessonPayload,
  ReorderLessonsPayload,
  SaveLessonContentPayload,
  UpdateLessonPayload,
} from './model/types';
import type { ContentStatus } from '@/lib/content-status';
import { optimisticOutline, sortByIds } from '@/features/admin/courses/optimistic-outline';

export const lessonKeys = {
  all: ['lessons'] as const,
  detail: (id: string) => [...lessonKeys.all, 'detail', id] as const,
  content: (id: string) => [...lessonKeys.all, 'content', id] as const,
};

export function useLesson(id: string) {
  return useQuery({
    queryKey: lessonKeys.detail(id),
    queryFn: () => fetchLesson(id),
    enabled: id !== '',
    refetchOnMount: 'always',
  });
}

export function useLessonContent(id: string) {
  return useQuery({
    queryKey: lessonKeys.content(id),
    queryFn: () => fetchLessonContent(id),
    enabled: id !== '',
    refetchOnMount: 'always',
  });
}

function useInvalidateLessons() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: lessonKeys.all }),
      // Keep these keys in sync with the course and module query-key factories.
      queryClient.invalidateQueries({ queryKey: ['course-modules'] }),
      queryClient.invalidateQueries({ queryKey: ['courses'] }),
      // "Where it's used" on an asset. Not every asset key: that would reload the open media.
      queryClient.invalidateQueries({ queryKey: [...assetKeys.all, 'detail'] }),
      queryClient.invalidateQueries({ queryKey: [...assetKeys.all, 'list'] }),
    ]);
}

export function useCreateLesson() {
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ moduleId, body }: { moduleId: string; body: CreateLessonPayload }) =>
      createLesson(moduleId, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useCopyLesson() {
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ id, moduleId }: { id: string; moduleId: string }) => copyLesson(id, moduleId),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

interface ReorderLessonsVariables {
  courseId: string;
  moduleId: string;
  body: ReorderLessonsPayload;
}

export function useReorderLessons() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ moduleId, body }: ReorderLessonsVariables) => reorderLessons(moduleId, body),
    ...optimisticOutline<ReorderLessonsVariables>(queryClient, (outline, { moduleId, body }) => ({
      ...outline,
      modules: outline.modules.map((module) =>
        module.id === moduleId
          ? { ...module, lessons: sortByIds(module.lessons, body.lessonIds) }
          : module,
      ),
    })),
    onSettled: invalidate,
  });
}

export function useUpdateLesson() {
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateLessonPayload }) => updateLesson(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useUpdateLessonStatus() {
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContentStatus }) =>
      updateLessonStatus(id, status),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useDeleteLesson() {
  const invalidate = useInvalidateLessons();
  return useMutation({ mutationFn: deleteLesson, ...refreshAfterDelete(invalidate) });
}

export function useSaveLessonContent() {
  const invalidate = useInvalidateLessons();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SaveLessonContentPayload }) =>
      saveLessonContent(id, body),
    onSuccess: invalidate,
  });
}
