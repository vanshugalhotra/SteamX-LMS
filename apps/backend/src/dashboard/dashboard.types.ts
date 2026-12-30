import type { AssetType } from '../generated/prisma/client.js';

export const SETUP_INCOMPLETE_REASONS = ['NO_DELIVERY', 'NO_TEACHER', 'NO_STUDENTS'] as const;
export type SetupIncompleteReason = (typeof SETUP_INCOMPLETE_REASONS)[number];

export const PROBLEM_ASSET_REASONS = ['FAILED', 'STUCK_PROCESSING'] as const;
export type ProblemAssetReason = (typeof PROBLEM_ASSET_REASONS)[number];

export type AdminSummary = {
  schoolsWithValidSubscription: number;
  validSubscriptions: number;
  activeTeachers: number;
  activeStudents: number;
};

export const RELEASE_NUDGE_TYPES = ['NOTHING_RELEASED', 'RUNNING_OUT'] as const;
export type ReleaseNudge = (typeof RELEASE_NUDGE_TYPES)[number];

export type TeacherDeliveryRow = {
  deliveryId: string;
  label: string;
  academicYear: string;
  courseId: string;
  courseTitle: string;
  thumbnailKey: string | null;
  schoolId: string;
  schoolName: string;
  enrolledStudents: bigint;
  averageProgressPercent: number;
  ungradedSubmissions: bigint;
  releasedLessons: bigint;
  totalLessons: bigint;
  releaseNudge: ReleaseNudge | null;
  subscriptionActive: boolean;
  subscriptionEndsOn: string | null;
};

export type StudentCourseRow = {
  deliveryId: string;
  deliveryLabel: string;
  courseId: string;
  courseTitle: string;
  thumbnailKey: string | null;
  hasAccess: boolean;
  completedLessons: bigint;
  releasedLessons: bigint;
  nextLessonId: string | null;
  nextModuleId: string | null;
  nextLessonTitle: string | null;
  nextModuleTitle: string | null;
  assignmentsToDo: bigint;
  nextDueAt: Date | null;
};

export type StudentAssignmentRow = {
  total: bigint;
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  dueAt: Date;
  status: 'OVERDUE' | 'DUE_SOON' | 'PENDING';
  moduleId: string | null;
  lessonId: string | null;
};

export type StudentRecentGradeRow = {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  courseTitle: string;
  gradePercent: number;
  overallFeedback: string | null;
  gradedAt: Date;
  isAutoGraded: boolean;
};

export type TeacherToGradeRow = {
  total: bigint;
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  submittedAt: Date;
  dueAtAtSubmission: Date | null;
};

export type TeacherToGradeAssignmentRow = {
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  waitingCount: bigint;
  oldestSubmittedAt: Date;
};

export type TeacherAssignmentRow = {
  total: bigint;
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  dueAt: Date;
  submittedCount: bigint;
  enrolledCount: bigint;
};

export type TeacherDraftRow = {
  total: bigint;
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  createdAt: Date;
};

export type TeacherStudentAttentionRow = {
  total: bigint;
  studentId: string;
  studentName: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  reason: 'INACTIVE' | 'OVERDUE_NOT_SUBMITTED';
  lastActivityAt: Date | null;
  overdueCount: bigint | null;
};

export type ExpiringSubscriptionRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
  daysLeft: number;
};

export type RecentlyExpiredSubscriptionRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
  daysSinceExpiry: number;
};

export type SetupIncompleteRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  deliveryId: string | null;
  deliveryLabel: string | null;
  hasActiveStudents: boolean;
  reason: SetupIncompleteReason;
};

export type ProblemAssetRow = {
  assetId: string;
  title: string;
  type: AssetType;
  reason: ProblemAssetReason;
  hasLiveFile: boolean;
  since: string;
};

export type AttentionList<Row> = {
  total: number;
  items: Row[];
};
