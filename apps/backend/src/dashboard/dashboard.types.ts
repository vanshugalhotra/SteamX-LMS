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
  schoolId: string;
  schoolName: string;
  enrolledStudents: bigint;
  averageProgressPercent: number;
  ungradedSubmissions: bigint;
  releasedLessons: bigint;
  totalLessons: bigint;
  releaseNudge: ReleaseNudge | null;
  subscriptionEndsOn: string | null;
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
  reason: SetupIncompleteReason;
};

export type DeliveryCapReachedRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  activeDeliveries: number;
  maxDeliveries: number;
};

export type ProblemAssetRow = {
  assetId: string;
  title: string;
  type: AssetType;
  reason: ProblemAssetReason;
  since: string;
};

export type AttentionList<Row> = {
  total: number;
  items: Row[];
};
