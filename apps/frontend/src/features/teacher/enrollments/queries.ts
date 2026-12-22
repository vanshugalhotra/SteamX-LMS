import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AsyncSearchResult } from '@/components/ui/async-select';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { fetchEnrollableStudents } from './api';

export const enrollableStudentKeys = {
  all: ['teacher-enrollable-students'] as const,
  search: (deliveryId: string, search: string) =>
    [...enrollableStudentKeys.all, deliveryId, search] as const,
};

/** Picker search; `deliveryId` is passed as the AsyncSelect search context. */
export function useEnrollableStudentSearch(search: string, deliveryId: string): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError } = useQuery({
    queryKey: enrollableStudentKeys.search(deliveryId, q),
    queryFn: () => fetchEnrollableStudents(deliveryId, q),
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
  return { options, isPending, isError };
}

/** Enroll/remove change who is findable in the picker, so refresh it after either. */
export function useInvalidateEnrollableStudents() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: enrollableStudentKeys.all });
}
