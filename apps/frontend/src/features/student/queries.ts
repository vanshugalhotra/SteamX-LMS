import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchStudentCourses } from './api/api';

export const studentCourseKeys = {
  all: ['student-learning-courses'] as const,
  page: (page: number) => [...studentCourseKeys.all, page] as const,
};

export function useStudentCourses(page = 1) {
  return useQuery({
    queryKey: studentCourseKeys.page(page),
    queryFn: () => fetchStudentCourses(page),
    placeholderData: keepPreviousData,
  });
}
