import { useEffect } from 'react';
import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { courseThumbnailKey, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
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
import { findAssignmentAnchor } from './model/assignment-anchor';
import { getCourseProblem } from './model/course-problem';
import type {
  StudentAssignmentGrades,
  StudentAssignmentSummary,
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

/** Teachers grade and release while the page is open, so these reload when shown or focused. */
const ALWAYS_FRESH = { staleTime: 0, refetchOnWindowFocus: true } as const;

export function useStudentDashboardCourses() {
  return useQuery({
    queryKey: studentDashboardKeys.courses(),
    queryFn: fetchStudentDashboardCourses,
    ...ALWAYS_FRESH,
  });
}

export function useStudentDashboardAssignments() {
  return useQuery({
    queryKey: studentDashboardKeys.assignments(),
    queryFn: fetchStudentDashboardAssignments,
    ...ALWAYS_FRESH,
  });
}

export function useStudentDashboardRecentGrades() {
  return useQuery({
    queryKey: studentDashboardKeys.recentGrades(),
    queryFn: fetchStudentDashboardRecentGrades,
    ...ALWAYS_FRESH,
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

export function useStudentGradeHistory(deliveryId: string) {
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
    enabled: Boolean(deliveryId),
    retry: false,
  });
}

export interface StudentAssignmentListItem extends StudentAssignmentSummary {
  deliveryId: string;
  courseTitle: string;
  thumbnail: CourseThumbnailKey;
  moduleTitle: string | undefined;
  lessonTitle: string | undefined;
}

const deliveryOutlineQueryOptions = (deliveryId: string) =>
  queryOptions({
    queryKey: studentDeliveryKeys.outline(deliveryId),
    queryFn: () => fetchStudentDeliveryOutline(deliveryId),
  });

/** Every visible assignment of one course, earliest due date first. */
const deliveryAssignmentsQueryOptions = (deliveryId: string) =>
  queryOptions({
    queryKey: studentAssignmentKeys.delivery(deliveryId),
    queryFn: () => fetchAllStudentAssignments(deliveryId),
  });

export function useStudentDeliveryOutline(deliveryId: string) {
  return useQuery({
    ...deliveryOutlineQueryOptions(deliveryId),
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
    // Offline, fail with a message instead of waiting silently.
    networkMode: 'always',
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

/**
 * The assignments of all open courses. Each course loads on its own, so one that fails is listed in
 * `failed` and does not hide the others. Module and lesson names are extra and may come later.
 */
export function useStudentAssignmentList() {
  const courses = useAllStudentCourses();
  const activeCourses = (courses.data ?? []).filter((course) => course.subscriptionActive);
  const assignments = useQueries({
    queries: activeCourses.map(({ deliveryId }) => deliveryAssignmentsQueryOptions(deliveryId)),
  });
  const outlines = useQueries({
    queries: activeCourses.map(({ deliveryId }) => deliveryOutlineQueryOptions(deliveryId)),
  });

  const items = activeCourses.flatMap((course, index): StudentAssignmentListItem[] =>
    (assignments[index].data ?? []).map((assignment) => {
      const { module, lesson } = findAssignmentAnchor(
        outlines[index].data?.modules ?? [],
        assignment,
      );
      return {
        ...assignment,
        deliveryId: course.deliveryId,
        courseTitle: course.course.title,
        thumbnail: courseThumbnailKey(course.course),
        moduleTitle: module?.title,
        lessonTitle: lesson?.title,
      };
    }),
  );
  const failed = activeCourses.flatMap((course, index) => {
    const { data, error, refetch } = assignments[index];
    // A failed background reload keeps the list that is already there.
    return error && !data ? [{ course, error, refetch }] : [];
  });

  return {
    courses,
    items,
    failed,
    isPending: courses.isPending || assignments.some((query) => query.isPending),
  };
}

export function useStudentDeliveryAssignments(deliveryId: string) {
  return useQuery({
    ...deliveryAssignmentsQueryOptions(deliveryId),
    enabled: Boolean(deliveryId),
  });
}

export function useStudentAssignmentDetail(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: studentAssignmentKeys.detail(deliveryId, assignmentId),
    queryFn: () => fetchStudentAssignment(deliveryId, assignmentId),
    enabled: Boolean(deliveryId && assignmentId),
    retry: false,
    ...ALWAYS_FRESH,
  });
}

export function useSubmitStudentAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    // By default a mutation waits silently while offline; the student needs to see that it failed.
    networkMode: 'always',
    mutationFn: ({
      deliveryId,
      assignmentId,
      payload,
    }: {
      deliveryId: string;
      assignmentId: string;
      payload: StudentSubmissionPayload;
    }) => submitStudentAssignment(deliveryId, assignmentId, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studentAssignmentKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentGradeKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentDashboardKeys.all }),
      ]);
    },
  });
}
