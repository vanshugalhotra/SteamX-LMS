import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  completeStudentLesson,
  fetchStudentDeliveryOutline,
  fetchStudentAssignmentGrades,
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentAssignment,
  submitStudentAssignment,
  fetchStudentDashboardCourses,
  fetchStudentDashboardAssignments,
  fetchStudentDashboardRecentGrades,
} from './api/api';
import { isStatus404 } from '@/lib/api-errors';
import { getCourseProblem } from './model/course-problem';
import type {
  StudentAssignmentStatusFilter,
  StudentAssignmentGrades,
  StudentAssignmentSummary,
  StudentLearningCourse,
  StudentLearningOutline,
  StudentSubmissionPayload,
} from './model/types';

export const studentCourseKeys = {
  all: ['student-learning-courses'] as const,
  allCourses: () => [...studentCourseKeys.all, 'all'] as const,
};

export const studentDeliveryKeys = {
  all: ['student-learning-deliveries'] as const,
  outline: (deliveryId: string) => [...studentDeliveryKeys.all, deliveryId, 'outline'] as const,
  lessonContent: (deliveryId: string, lessonId: string) =>
    [...studentDeliveryKeys.all, deliveryId, 'lessons', lessonId, 'content'] as const,
  lessonAssetAccess: (deliveryId: string, lessonId: string, assetId: string) =>
    [
      ...studentDeliveryKeys.all,
      deliveryId,
      'lessons',
      lessonId,
      'assets',
      assetId,
      'access',
    ] as const,
};

export const studentAssignmentKeys = {
  all: ['student-assignments'] as const,
  list: (status: StudentAssignmentStatusFilter) =>
    [...studentAssignmentKeys.all, 'list', status] as const,
  delivery: (deliveryId: string) => [...studentAssignmentKeys.all, 'delivery', deliveryId] as const,
  detail: (deliveryId: string, assignmentId: string) =>
    [...studentAssignmentKeys.all, 'detail', deliveryId, assignmentId] as const,
};

export const studentGradeKeys = {
  all: ['student-grade-history'] as const,
  delivery: (deliveryId: string) => [...studentGradeKeys.all, deliveryId] as const,
};

export const studentDashboardKeys = {
  all: ['student-dashboard'] as const,
  courses: () => [...studentDashboardKeys.all, 'courses'] as const,
  assignments: () => [...studentDashboardKeys.all, 'assignments'] as const,
  recentGrades: () => [...studentDashboardKeys.all, 'recent-grades'] as const,
};

export function useStudentDashboardCourses() {
  return useQuery({
    queryKey: studentDashboardKeys.courses(),
    queryFn: fetchStudentDashboardCourses,
  });
}

export function useStudentDashboardAssignments() {
  return useQuery({
    queryKey: studentDashboardKeys.assignments(),
    queryFn: fetchStudentDashboardAssignments,
  });
}

export function useStudentDashboardRecentGrades() {
  return useQuery({
    queryKey: studentDashboardKeys.recentGrades(),
    queryFn: fetchStudentDashboardRecentGrades,
  });
}

export interface StudentGradeHistory {
  grades: StudentAssignmentGrades;
  assignments: StudentAssignmentSummary[];
  outline: StudentLearningOutline;
}

export function useAllStudentCourses() {
  return useQuery({
    queryKey: studentCourseKeys.allCourses(),
    queryFn: fetchAllStudentCourses,
    retry: false,
  });
}

export function useStudentGradeHistory(deliveryId: string, enabled = true) {
  return useQuery({
    queryKey: studentGradeKeys.delivery(deliveryId),
    queryFn: async (): Promise<StudentGradeHistory> => {
      const [grades, assignments, outline] = await Promise.all([
        fetchStudentAssignmentGrades(deliveryId),
        fetchAllStudentAssignments(deliveryId),
        fetchStudentDeliveryOutline(deliveryId),
      ]);
      return { grades, assignments, outline };
    },
    enabled: Boolean(deliveryId && enabled),
    retry: false,
  });
}

export interface StudentAssignmentListContext {
  deliveryId: string;
  courseTitle: string;
  sectionLabel: string;
  academicYear: string;
  moduleTitle: string | null;
  lessonTitle: string | null;
}

export type StudentAssignmentListItem = StudentAssignmentSummary & StudentAssignmentListContext;

export interface StudentAssignmentListResult {
  items: StudentAssignmentListItem[];
  counts: {
    all: number;
    todo: number;
    submitted: number;
    graded: number;
  };
  inactive: StudentLearningCourse[];
}

export function useStudentDeliveryOutline(deliveryId: string) {
  return useQuery({
    queryKey: studentDeliveryKeys.outline(deliveryId),
    queryFn: () => fetchStudentDeliveryOutline(deliveryId),
    enabled: Boolean(deliveryId),
  });
}

export function useStudentLessonContent(deliveryId: string, lessonId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: studentDeliveryKeys.lessonContent(deliveryId, lessonId),
    queryFn: () => fetchStudentLessonContent(deliveryId, lessonId),
    enabled: Boolean(deliveryId && lessonId && enabled),
    retry: false,
  });
  // The teacher hid the lesson after the outline was loaded, so the outline is out of date too.
  const hidden = isStatus404(query.error);
  useEffect(() => {
    if (!hidden) return;
    void queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) });
  }, [hidden, deliveryId, queryClient]);
  return query;
}

export function useCompleteStudentLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ deliveryId, lessonId }: { deliveryId: string; lessonId: string }) =>
      completeStudentLesson(deliveryId, lessonId),
    onSuccess: async (_completion, { deliveryId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) }),
        queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentDashboardKeys.all }),
      ]);
    },
    onError: (error, { deliveryId }) => {
      // Access ended or the lesson was hidden: reload, so the page shows what is still open.
      if (getCourseProblem(error) === 'failed') return;
      void queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) });
    },
  });
}

export function useStudentLessonAssetAccess(deliveryId: string, lessonId: string, assetId: string) {
  return useQuery({
    queryKey: studentDeliveryKeys.lessonAssetAccess(deliveryId, lessonId, assetId),
    queryFn: () => fetchStudentLessonAssetAccess(deliveryId, lessonId, assetId),
    enabled: Boolean(deliveryId && lessonId && assetId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useStudentAssignmentList(status: StudentAssignmentStatusFilter) {
  return useQuery({
    queryKey: studentAssignmentKeys.list(status),
    queryFn: async (): Promise<StudentAssignmentListResult> => {
      const courses = await fetchAllStudentCourses();
      const activeCourses = courses.filter((course) => course.subscriptionActive);
      const inactive = courses.filter((course) => !course.subscriptionActive);

      const [allByCourse, visibleByCourse] = await Promise.all([
        Promise.all(
          activeCourses.map(async (course) => ({
            course,
            outline: await fetchStudentDeliveryOutline(course.deliveryId),
            items: await fetchAllStudentAssignments(course.deliveryId),
          })),
        ),
        status === 'ALL'
          ? Promise.resolve(null)
          : Promise.all(
              activeCourses.map(async (course) => ({
                course,
                outline: await fetchStudentDeliveryOutline(course.deliveryId),
                items: await fetchAllStudentAssignments(
                  course.deliveryId,
                  status === 'TO_DO' ? 'NOT_SUBMITTED' : status,
                ),
              })),
            ),
      ]);

      const contextsByCourse = visibleByCourse ?? allByCourse;
      const visibleContexts = contextsByCourse.flatMap(({ course, outline, items }) => {
        const moduleTitles = new Map(outline.modules.map((module) => [module.id, module.title]));
        const lessonTitles = new Map(
          outline.modules.flatMap((module) =>
            module.lessons.map((lesson) => [lesson.id, lesson.title]),
          ),
        );
        return items.map((item) => ({
          ...item,
          deliveryId: course.deliveryId,
          courseTitle: course.course.title,
          sectionLabel: course.label,
          academicYear: course.academicYear,
          moduleTitle: item.moduleId ? (moduleTitles.get(item.moduleId) ?? null) : null,
          lessonTitle: item.lessonId ? (lessonTitles.get(item.lessonId) ?? null) : null,
        }));
      });

      const allItems = allByCourse.flatMap(({ course, outline, items }) => {
        const moduleTitles = new Map(outline.modules.map((module) => [module.id, module.title]));
        const lessonTitles = new Map(
          outline.modules.flatMap((module) =>
            module.lessons.map((lesson) => [lesson.id, lesson.title]),
          ),
        );
        return items.map((item) => ({
          ...item,
          deliveryId: course.deliveryId,
          courseTitle: course.course.title,
          sectionLabel: course.label,
          academicYear: course.academicYear,
          moduleTitle: item.moduleId ? (moduleTitles.get(item.moduleId) ?? null) : null,
          lessonTitle: item.lessonId ? (lessonTitles.get(item.lessonId) ?? null) : null,
        }));
      });
      return {
        items: visibleContexts,
        counts: {
          all: allItems.length,
          todo: allItems.filter((item) => item.submissionState === 'NOT_SUBMITTED').length,
          submitted: allItems.filter((item) => item.submissionState === 'SUBMITTED').length,
          graded: allItems.filter((item) => item.submissionState === 'GRADED').length,
        },
        inactive,
      };
    },
  });
}

/** Every visible assignment of one course, earliest due date first. */
export function useStudentDeliveryAssignments(deliveryId: string) {
  return useQuery({
    queryKey: studentAssignmentKeys.delivery(deliveryId),
    queryFn: () => fetchAllStudentAssignments(deliveryId),
    enabled: Boolean(deliveryId),
  });
}

export function useStudentAssignmentDetail(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: studentAssignmentKeys.detail(deliveryId, assignmentId),
    queryFn: () => fetchStudentAssignment(deliveryId, assignmentId),
    enabled: Boolean(deliveryId && assignmentId),
    retry: false,
  });
}

export function useSubmitStudentAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      deliveryId,
      assignmentId,
      payload,
    }: {
      deliveryId: string;
      assignmentId: string;
      payload: StudentSubmissionPayload;
    }) => submitStudentAssignment(deliveryId, assignmentId, payload),
    onSuccess: async (_submission, { deliveryId, assignmentId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: studentAssignmentKeys.detail(deliveryId, assignmentId),
        }),
        queryClient.invalidateQueries({ queryKey: studentAssignmentKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentDashboardKeys.all }),
      ]);
    },
  });
}

export function useInvalidateStudentAssignments() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: studentAssignmentKeys.all });
}
