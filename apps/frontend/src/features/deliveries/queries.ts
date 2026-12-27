import { useMemo } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AsyncSearchResult } from '@/components/ui/async-select';
import { teacherDashboardKeys } from '@/features/teacher/dashboard/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import {
  fetchEnrollableClass,
  fetchEnrollableStudents,
  fetchDelivery,
  fetchDeliveryReleaseOutline,
  fetchStudentProgress,
  fetchStudentProgressList,
  releaseDeliveryLesson,
  releaseDeliveryModule,
  unreleaseDeliveryLesson,
} from './api/api';
import type { StudentProgressListParams } from './model/types';

export const deliveryReadKeys = {
  all: ['deliveries'] as const,
  detail: (id: string) => ['deliveries', 'detail', id] as const,
  enrollableStudents: (deliveryId: string) =>
    ['deliveries', 'enrollable-students', deliveryId] as const,
  studentProgress: (deliveryId: string) => ['deliveries', 'student-progress', deliveryId] as const,
  /** Here and not in the assignments feature, because releasing lessons changes assignments too. */
  assignments: ['teacher-delivery-assignments'] as const,
  releaseOutline: (deliveryId: string) => ['deliveries', 'release-outline', deliveryId] as const,
};

export function useDelivery(id: string) {
  return useQuery({
    queryKey: deliveryReadKeys.detail(id),
    queryFn: () => fetchDelivery(id),
    enabled: id !== '',
  });
}

/** Picker search; `deliveryId` is passed as the AsyncSelect search context. */
export function useEnrollableStudentSearch(search: string, deliveryId: string): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError } = useQuery({
    queryKey: [...deliveryReadKeys.enrollableStudents(deliveryId), 'search', q],
    queryFn: () => fetchEnrollableStudents({ deliveryId, page: 1, limit: 20, q }),
    enabled: deliveryId !== '',
  });
  const options = useMemo(
    () =>
      (data?.items ?? []).map((student) => ({
        value: student.id,
        label: student.name,
        description: `${student.steamxId} · ${student.classSection.className} ${student.classSection.sectionName}`,
      })),
    [data],
  );
  return { options, isPending, isError, isStale: q !== search.trim(), total: data?.total };
}

/** Students of one class who can be added to the delivery. */
export function useEnrollableClass(deliveryId: string, classSectionId: string) {
  return useQuery({
    queryKey: [...deliveryReadKeys.enrollableStudents(deliveryId), 'class', classSectionId],
    queryFn: () => fetchEnrollableClass(deliveryId, classSectionId),
    enabled: classSectionId !== '',
  });
}

/** For changes outside the delivery that affect who can be added, e.g. a new student. */
export function useInvalidateEnrollableStudents(deliveryId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: deliveryReadKeys.enrollableStudents(deliveryId) });
}

export function useStudentProgressList(params: StudentProgressListParams, enabled: boolean) {
  return useQuery({
    queryKey: [...deliveryReadKeys.studentProgress(params.deliveryId), 'list', params],
    queryFn: () => fetchStudentProgressList(params),
    enabled,
  });
}

export function useStudentProgress(deliveryId: string, studentId: string) {
  return useQuery({
    queryKey: [...deliveryReadKeys.studentProgress(deliveryId), 'student', studentId],
    queryFn: () => fetchStudentProgress(deliveryId, studentId),
  });
}

export function deliveryReleaseOutlineQueryOptions(deliveryId: string) {
  return queryOptions({
    queryKey: deliveryReadKeys.releaseOutline(deliveryId),
    queryFn: () => fetchDeliveryReleaseOutline(deliveryId),
    enabled: deliveryId !== '',
  });
}

export function useDeliveryReleaseOutline(deliveryId: string) {
  return useQuery(deliveryReleaseOutlineQueryOptions(deliveryId));
}

/** Student progress, the teacher dashboard, My deliveries and assignments depend on releases. */
function useInvalidateDeliveryReleaseOutline() {
  const queryClient = useQueryClient();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.releaseOutline(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.studentProgress(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: teacherDashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.assignments }),
    ]);
}

export function useReleaseDeliveryLesson() {
  const invalidate = useInvalidateDeliveryReleaseOutline();
  return useMutation({
    mutationFn: ({ deliveryId, lessonId }: { deliveryId: string; lessonId: string }) =>
      releaseDeliveryLesson(deliveryId, lessonId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function useUnreleaseDeliveryLesson() {
  const invalidate = useInvalidateDeliveryReleaseOutline();
  return useMutation({
    mutationFn: ({ deliveryId, lessonId }: { deliveryId: string; lessonId: string }) =>
      unreleaseDeliveryLesson(deliveryId, lessonId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function useUnreleaseDeliveryModule() {
  const invalidate = useInvalidateDeliveryReleaseOutline();
  return useMutation({
    mutationFn: async ({ deliveryId, lessonIds }: { deliveryId: string; lessonIds: string[] }) => {
      const results = await Promise.allSettled(
        lessonIds.map((lessonId) => unreleaseDeliveryLesson(deliveryId, lessonId)),
      );
      const failures: unknown[] = [];
      for (const result of results) {
        if (result.status === 'rejected') failures.push(result.reason);
      }
      return {
        succeeded: results.length - failures.length,
        failures,
      };
    },
    onSettled: (_data, _error, variables) => invalidate(variables.deliveryId),
  });
}

export function useReleaseDeliveryModule() {
  const invalidate = useInvalidateDeliveryReleaseOutline();
  return useMutation({
    mutationFn: ({ deliveryId, moduleId }: { deliveryId: string; moduleId: string }) =>
      releaseDeliveryModule(deliveryId, moduleId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}
