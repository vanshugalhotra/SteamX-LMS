import type { CourseThumbnail } from '@/components/course/course-thumbnails';

// Mirrors the backend subscription response and request DTOs.
export type SubscriptionStatus = 'UPCOMING' | 'ACTIVE' | 'EXPIRED';
export type SubscriptionStatusFilter = SubscriptionStatus | 'ALL';

export interface Subscription {
  id: string;
  schoolId: string;
  courseId: string;
  schoolName: string;
  courseTitle: string;
  courseThumbnail: CourseThumbnail;
  startDate: string;
  endDate: string;
  maxDeliveries: number;
  createdAt: string;
  status: SubscriptionStatus;
  /** Only on the current (ACTIVE) term; null for UPCOMING and EXPIRED. */
  activeDeliveries: number | null;
  /** The following term of the same school and course. It may start after a gap. */
  nextTerm: { startDate: string; endDate: string } | null;
}

export interface SubscriptionListParams {
  page: number;
  limit: number;
  q?: string;
  schoolId?: string;
  courseId?: string;
  status?: SubscriptionStatus;
  sort?: SubscriptionSort;
}

export type SubscriptionSort = 'start' | 'end' | 'school' | 'course';

export interface CreateSubscriptionPayload {
  schoolId: string;
  courseId: string;
  startDate: string;
  endDate: string;
  maxDeliveries: number;
}

export interface UpdateSubscriptionPayload {
  endDate?: string;
  maxDeliveries?: number;
}

export interface RenewSubscriptionPayload {
  endDate: string;
  startDate?: string;
  maxDeliveries?: number;
}
