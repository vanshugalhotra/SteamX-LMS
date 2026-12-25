import { useMemo } from 'react';
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import {
  createCourse,
  deleteCourse,
  fetchCourse,
  fetchCourses,
  fetchCourseOutline,
  updateCourse,
  updateCourseStatus,
} from './api/api';
import { COURSES_SEARCH_MAX_LENGTH } from './config/courses.config';
import type { CourseListParams, UpdateCoursePayload } from './model/types';
import type { ContentStatus } from '@/lib/content-status';
import type { AsyncSearchResult } from '@/components/ui/async-select';
import { useDebouncedValue } from '@/lib/use-debounced-value';

export const courseKeys = {
  all: ['courses'] as const,
  list: (params: CourseListParams) => [...courseKeys.all, 'list', params] as const,
  detail: (id: string) => [...courseKeys.all, 'detail', id] as const,
  outline: (id: string) => [...courseKeys.all, 'outline', id] as const,
};

export function coursesQueryOptions(params: CourseListParams) {
  return queryOptions({
    queryKey: courseKeys.list(params),
    queryFn: () => fetchCourses(params),
    placeholderData: keepPreviousData,
  });
}

export function useCourses(params: CourseListParams, options: { enabled?: boolean } = {}) {
  return useQuery({ ...coursesQueryOptions(params), ...options });
}

export function useCourseSearch(search: string, enabled = true): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError } = useCourses({ page: 1, limit: 20, q }, { enabled });
  const options = useMemo(
    () => (data?.items ?? []).map((course) => ({ value: course.id, label: course.title })),
    [data],
  );
  return { options, isPending, isError };
}

/**
 * A course with exactly this title, for the duplicate warning. It is only a hint, so callers
 * ignore loading and errors.
 */
export function useSameTitleCourse(title: string) {
  const { data } = useQuery({
    ...coursesQueryOptions({ page: 1, limit: 20, q: title.slice(0, COURSES_SEARCH_MAX_LENGTH) }),
    placeholderData: undefined,
    enabled: title !== '',
  });
  return data?.items.find((course) => course.title.toLowerCase() === title.toLowerCase());
}

export function useCourse(id: string) {
  return useQuery({
    queryKey: courseKeys.detail(id),
    queryFn: () => fetchCourse(id),
    enabled: id !== '',
  });
}

export function useCourseOutline(id: string) {
  return useQuery({
    queryKey: courseKeys.outline(id),
    queryFn: () => fetchCourseOutline(id),
    enabled: id !== '',
  });
}

function useInvalidateCourses() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: courseKeys.all });
}

export function useCreateCourse() {
  const invalidate = useInvalidateCourses();
  return useMutation({ mutationFn: createCourse, onSuccess: invalidate });
}

export function useUpdateCourse() {
  const invalidate = useInvalidateCourses();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCoursePayload }) => updateCourse(id, body),
    onSuccess: invalidate,
  });
}

export function useUpdateCourseStatus() {
  const invalidate = useInvalidateCourses();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContentStatus }) =>
      updateCourseStatus(id, status),
    onSuccess: invalidate,
  });
}

export function useDeleteCourse() {
  const invalidate = useInvalidateCourses();
  return useMutation({ mutationFn: deleteCourse, ...refreshAfterDelete(invalidate) });
}
