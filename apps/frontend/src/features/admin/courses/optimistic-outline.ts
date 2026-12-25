import type { QueryClient } from '@tanstack/react-query';
import type { CourseOutline } from './model/types';
import { courseKeys } from './queries';

/**
 * Mutation callbacks that show a new order at once. If saving fails, the old order comes back.
 * The caller still refreshes from the server afterwards.
 */
export function optimisticOutline<TVariables extends { courseId: string }>(
  queryClient: QueryClient,
  applyOrder: (outline: CourseOutline, variables: TVariables) => CourseOutline,
) {
  return {
    onMutate: async (variables: TVariables) => {
      const queryKey = courseKeys.outline(variables.courseId);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<CourseOutline>(queryKey);
      if (previous) queryClient.setQueryData(queryKey, applyOrder(previous, variables));
      return { previous };
    },
    onError: (
      _error: unknown,
      variables: TVariables,
      context: { previous: CourseOutline | undefined } | undefined,
    ) => {
      if (context?.previous) {
        queryClient.setQueryData(courseKeys.outline(variables.courseId), context.previous);
      }
    },
  };
}

export function sortByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  return [...items].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
