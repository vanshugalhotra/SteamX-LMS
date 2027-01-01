import { useMemo } from 'react';
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createSchool,
  deleteSchool,
  fetchSchools,
  updateSchool,
  updateSchoolStatus,
  fetchSchool,
  fetchSchoolReport,
  purgeSchool,
} from './api/api';
import type { ReportPeriod } from './model/school-report';
import { type SchoolInput, type SchoolListParams, type SchoolStatus } from './model/types';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { AsyncSearchResult } from '@/components/ui/async-select';
import { userKeys } from '@/features/admin/users/queries';

export const schoolKeys = {
  all: ['schools'] as const,
  lists: () => [...schoolKeys.all, 'list'] as const,
  list: (params: SchoolListParams) => [...schoolKeys.lists(), params] as const,
  detail: (id: string) => [...schoolKeys.all, 'detail', id] as const,
  report: (id: string, period: ReportPeriod) => [...schoolKeys.all, 'report', id, period] as const,
};

export function useSchool(id: string) {
  return useQuery({
    queryKey: schoolKeys.detail(id),
    queryFn: () => fetchSchool(id),
    enabled: id !== '',
  });
}

export function useSchoolReport(id: string, period: ReportPeriod, enabled: boolean) {
  return useQuery({
    queryKey: schoolKeys.report(id, period),
    queryFn: () => fetchSchoolReport(id, period),
    enabled,
    // Built from other records, whose changes don't refresh it.
    staleTime: 0,
  });
}

export function schoolsQueryOptions(params: SchoolListParams) {
  return queryOptions({
    queryKey: schoolKeys.list(params),
    queryFn: () => fetchSchools(params),
    // Keep the previous page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useSchools(params: SchoolListParams) {
  return useQuery(schoolsQueryOptions(params));
}

export function useCreateSchool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSchool,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: schoolKeys.all }),
  });
}

export function useUpdateSchool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<SchoolInput> }) =>
      updateSchool(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: schoolKeys.all }),
  });
}

export function useUpdateSchoolStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: SchoolStatus }) =>
      updateSchoolStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: schoolKeys.all }),
  });
}

export function useDeleteSchool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSchool,
    // Lists only: the school's page is still open, and refetching the deleted school would return 404.
    ...refreshAfterDelete(() => queryClient.invalidateQueries({ queryKey: schoolKeys.lists() })),
  });
}

export function usePurgeSchool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, confirmSchoolCode }: { id: string; confirmSchoolCode: string }) =>
      purgeSchool(id, confirmSchoolCode),
    onSuccess: async (_result, { id }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: schoolKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: userKeys.all }),
      ]);
      queryClient.removeQueries({ queryKey: schoolKeys.detail(id) });
    },
    retry: false,
  });
}

/** id -> name for all schools (the backend caps `limit` at 100). */
// TODO: replace with a lookup endpoint or an expanded `school` field in the users list.
export function useSchoolNames() {
  const { data } = useSchools({ page: 1, limit: 100, q: '', status: 'ALL' });
  return useMemo(() => new Map((data?.items ?? []).map((s) => [s.id, s.name])), [data]);
}

function useSchoolSearchBy(search: string, status: 'ACTIVE' | 'ALL'): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError, isPlaceholderData } = useSchools({
    page: 1,
    limit: 20,
    q,
    status,
  });
  const options = useMemo(
    () => (data?.items ?? []).map((s) => ({ value: s.id, label: s.name, description: s.code })),
    [data],
  );
  return {
    options,
    isPending,
    isError,
    isStale: isPlaceholderData || q !== search.trim(),
    total: data?.total,
  };
}

/** For forms: only active schools can get new users. */
export const useSchoolSearch = (search: string) => useSchoolSearchBy(search, 'ACTIVE');
/** For filters: every school. */
export const useAnySchoolSearch = (search: string) => useSchoolSearchBy(search, 'ALL');
