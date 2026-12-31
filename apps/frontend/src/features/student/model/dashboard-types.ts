import type { CourseThumbnail } from '@/components/course/course-thumbnails';

export type StudentDashboardCourseState =
  'ACCESS_ENDED' | 'NOTHING_RELEASED' | 'UP_TO_DATE' | 'IN_PROGRESS';

export interface StudentDashboardCourse {
  deliveryId: string;
  deliveryLabel: string;
  courseId: string;
  courseTitle: string;
  courseThumbnail: CourseThumbnail;
  state: StudentDashboardCourseState;
  completedLessons: number;
  releasedLessons: number;
  progressPercent: number;
  nextLesson: {
    lessonId: string;
    moduleId: string;
    title: string;
    moduleTitle: string;
  } | null;
  assignmentsToDo: number;
  nextDueAt: string | null;
}

type StudentDashboardAssignmentStatus = 'OVERDUE' | 'DUE_SOON' | 'PENDING';

export interface StudentDashboardAssignment {
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  dueAt: string;
  status: StudentDashboardAssignmentStatus;
  moduleId: string | null;
  lessonId: string | null;
}

export interface StudentDashboardAssignments {
  total: number;
  items: StudentDashboardAssignment[];
}

export interface StudentDashboardRecentGrade {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  courseTitle: string;
  gradePercent: number;
  letter: string;
  feedbackPreview: string | null;
  gradedAt: string;
  isAutoGraded: boolean;
}

export interface StudentDashboardRecentGrades {
  items: StudentDashboardRecentGrade[];
}
