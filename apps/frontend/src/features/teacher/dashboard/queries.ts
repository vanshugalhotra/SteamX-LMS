import { deliveryKeys } from '@/features/deliveries/queries';
import { useQuery } from '@tanstack/react-query';
import {
  fetchTeacherDashboardAssignments,
  fetchTeacherDashboardDeliveries,
  fetchTeacherDashboardStudentsAttention,
  fetchTeacherDashboardToGrade,
} from './api/api';

export const teacherDashboardKeys = {
  all: deliveryKeys.teacherDashboard,
  deliveries: () => [...teacherDashboardKeys.all, 'deliveries'] as const,
  toGrade: () => [...teacherDashboardKeys.all, 'to-grade'] as const,
  assignments: () => [...teacherDashboardKeys.all, 'assignments'] as const,
  studentsAttention: () => [...teacherDashboardKeys.all, 'students-attention'] as const,
};

/**
 * Work comes in while the page is open, and teachers grade in another tab, so the numbers reload
 * every time they are shown or the tab gets focus.
 */
const ALWAYS_FRESH = { staleTime: 0, refetchOnWindowFocus: true } as const;

export function useTeacherDashboardDeliveries() {
  return useQuery({
    queryKey: teacherDashboardKeys.deliveries(),
    queryFn: fetchTeacherDashboardDeliveries,
    ...ALWAYS_FRESH,
  });
}

export function useTeacherDashboardToGrade() {
  return useQuery({
    queryKey: teacherDashboardKeys.toGrade(),
    queryFn: fetchTeacherDashboardToGrade,
    ...ALWAYS_FRESH,
  });
}

export function useTeacherDashboardAssignments() {
  return useQuery({
    queryKey: teacherDashboardKeys.assignments(),
    queryFn: fetchTeacherDashboardAssignments,
    ...ALWAYS_FRESH,
  });
}

export function useTeacherDashboardStudentsAttention() {
  return useQuery({
    queryKey: teacherDashboardKeys.studentsAttention(),
    queryFn: fetchTeacherDashboardStudentsAttention,
    ...ALWAYS_FRESH,
  });
}
