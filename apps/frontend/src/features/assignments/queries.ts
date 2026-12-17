import { useQuery } from '@tanstack/react-query';
import {
  fetchAllActiveAssignmentTemplates,
  fetchAssignmentDefaults,
  fetchAssignmentTemplate,
} from './api/api';

export const assignmentReadKeys = {
  defaults: ['assignments', 'defaults'] as const,
  teacherTemplates: (courseId: string) =>
    ['assignment-templates', 'teacher-visible', courseId, 'ACTIVE'] as const,
  teacherTemplate: (id: string) => ['assignment-templates', 'teacher-visible-detail', id] as const,
};

export function useAssignmentDefaults() {
  return useQuery({
    queryKey: assignmentReadKeys.defaults,
    queryFn: fetchAssignmentDefaults,
  });
}

export function useActiveAssignmentTemplates(courseId: string, enabled = true) {
  return useQuery({
    queryKey: assignmentReadKeys.teacherTemplates(courseId),
    queryFn: () => fetchAllActiveAssignmentTemplates(courseId),
    enabled: courseId !== '' && enabled,
  });
}

export function useVisibleAssignmentTemplate(id: string) {
  return useQuery({
    queryKey: assignmentReadKeys.teacherTemplate(id),
    queryFn: () => fetchAssignmentTemplate(id),
    enabled: id !== '',
  });
}
