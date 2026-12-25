import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import {
  createCourseModule,
  deleteCourseModule,
  fetchCourseModules,
  reorderCourseModules,
  updateCourseModule,
  updateCourseModuleStatus,
} from './api/api';
import type {
  CourseModuleListParams,
  CreateCourseModulePayload,
  ReorderCourseModulesPayload,
  UpdateCourseModulePayload,
} from './model/types';
import type { ContentStatus } from '@/lib/content-status';
import { optimisticOutline, sortByIds } from '../courses/optimistic-outline';
import { courseKeys } from '../courses/queries';

export const courseModuleKeys = {
  all: ['course-modules'] as const,
  list: (params: CourseModuleListParams) => [...courseModuleKeys.all, 'list', params] as const,
};

export function courseModulesQueryOptions(params: CourseModuleListParams) {
  return queryOptions({
    queryKey: courseModuleKeys.list(params),
    queryFn: () => fetchCourseModules(params.courseId),
    enabled: params.courseId !== '',
  });
}

export function useCourseModules(params: CourseModuleListParams) {
  return useQuery(courseModulesQueryOptions(params));
}

function useInvalidateCourseModules() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: courseModuleKeys.all }),
      queryClient.invalidateQueries({ queryKey: courseKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['lessons'] }),
    ]);
}

export function useCreateCourseModule() {
  const invalidate = useInvalidateCourseModules();
  return useMutation({
    mutationFn: ({ courseId, body }: { courseId: string; body: CreateCourseModulePayload }) =>
      createCourseModule(courseId, body),
    onSuccess: invalidate,
  });
}

export function useReorderCourseModules() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCourseModules();
  return useMutation({
    mutationFn: ({ courseId, body }: { courseId: string; body: ReorderCourseModulesPayload }) =>
      reorderCourseModules(courseId, body),
    ...optimisticOutline<{ courseId: string; body: ReorderCourseModulesPayload }>(
      queryClient,
      (outline, { body }) => ({ ...outline, modules: sortByIds(outline.modules, body.moduleIds) }),
    ),
    onSettled: invalidate,
  });
}

export function useUpdateCourseModule() {
  const invalidate = useInvalidateCourseModules();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCourseModulePayload }) =>
      updateCourseModule(id, body),
    onSuccess: invalidate,
  });
}

export function useUpdateCourseModuleStatus() {
  const invalidate = useInvalidateCourseModules();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContentStatus }) =>
      updateCourseModuleStatus(id, status),
    onSuccess: invalidate,
  });
}

export function useDeleteCourseModule() {
  const invalidate = useInvalidateCourseModules();
  return useMutation({ mutationFn: deleteCourseModule, ...refreshAfterDelete(invalidate) });
}
