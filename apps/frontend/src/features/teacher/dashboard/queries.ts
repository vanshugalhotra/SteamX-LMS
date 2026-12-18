import { useQuery } from '@tanstack/react-query';
import {
  fetchTeacherDashboardAssignments,
  fetchTeacherDashboardDeliveries,
  fetchTeacherDashboardStudentsAttention,
  fetchTeacherDashboardToGrade,
} from './api/api';

export const teacherDashboardKeys = {
  all: ['teacher-dashboard'] as const,
  deliveries: () => [...teacherDashboardKeys.all, 'deliveries'] as const,
  toGrade: () => [...teacherDashboardKeys.all, 'to-grade'] as const,
  assignments: () => [...teacherDashboardKeys.all, 'assignments'] as const,
  studentsAttention: () => [...teacherDashboardKeys.all, 'students-attention'] as const,
};

export function useTeacherDashboardDeliveries() {
  return useQuery({
    queryKey: teacherDashboardKeys.deliveries(),
    queryFn: fetchTeacherDashboardDeliveries,
  });
}

export function useTeacherDashboardToGrade() {
  return useQuery({
    queryKey: teacherDashboardKeys.toGrade(),
    queryFn: fetchTeacherDashboardToGrade,
  });
}

export function useTeacherDashboardAssignments() {
  return useQuery({
    queryKey: teacherDashboardKeys.assignments(),
    queryFn: fetchTeacherDashboardAssignments,
  });
}

export function useTeacherDashboardStudentsAttention() {
  return useQuery({
    queryKey: teacherDashboardKeys.studentsAttention(),
    queryFn: fetchTeacherDashboardStudentsAttention,
  });
}
