import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fetchStudentCourses,
  fetchStudentDeliveryOutline,
  fetchStudentDeliveryProgress,
} from './api/api';

export const studentCourseKeys = {
  all: ['student-learning-courses'] as const,
  page: (page: number) => [...studentCourseKeys.all, page] as const,
};

export const studentDeliveryKeys = {
  all: ['student-learning-deliveries'] as const,
  outline: (deliveryId: string) => [...studentDeliveryKeys.all, deliveryId, 'outline'] as const,
  progress: (deliveryId: string) => [...studentDeliveryKeys.all, deliveryId, 'progress'] as const,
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
