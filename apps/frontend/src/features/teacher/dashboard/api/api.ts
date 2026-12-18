import { apiFetch } from '@/lib/api-client';
import { TEACHER_DASHBOARD_ENDPOINTS } from './endpoints';
import type {
  TeacherAssignmentsResponse,
  TeacherDashboardDelivery,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';

export function fetchTeacherDashboardDeliveries() {
  return apiFetch<TeacherDashboardDelivery[]>(TEACHER_DASHBOARD_ENDPOINTS.deliveries);
}

export function fetchTeacherDashboardToGrade() {
  return apiFetch<TeacherToGradeResponse>(TEACHER_DASHBOARD_ENDPOINTS.toGrade);
}

export function fetchTeacherDashboardAssignments() {
  return apiFetch<TeacherAssignmentsResponse>(TEACHER_DASHBOARD_ENDPOINTS.assignments);
}

export function fetchTeacherDashboardStudentsAttention() {
  return apiFetch<TeacherStudentsAttentionResponse>(TEACHER_DASHBOARD_ENDPOINTS.studentsAttention);
}
