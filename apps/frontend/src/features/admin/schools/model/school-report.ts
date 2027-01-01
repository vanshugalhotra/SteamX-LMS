/** Mirrors the backend SchoolReportResponseDto, and the report's own wording. */
import { formatDayMonthYear } from '@/lib/date-helper';
import type { School } from './types';

/** First and last day (YYYY-MM-DD), both included. Empty for no limit. */
export interface ReportPeriod {
  from: string;
  to: string;
}

interface Taught {
  taught: number;
  total: number;
}

export interface ReportAttention {
  reason:
    'SUBSCRIPTION_ENDING' | 'SUBSCRIPTION_EXPIRED' | 'NO_DELIVERY' | 'NO_TEACHER' | 'NO_STUDENTS';
  courseTitle: string;
  deliveryLabel: string | null;
  endDate: string | null;
}

export interface ReportSubscription {
  id: string;
  startDate: string;
  endDate: string;
  status: 'UPCOMING' | 'ACTIVE' | 'EXPIRED';
}

export interface ReportDelivery extends Taught {
  id: string;
  label: string;
  academicYear: string;
  status: 'ACTIVE' | 'INACTIVE';
  teachers: string[];
  studentCount: number;
  taughtInPeriod: number;
  lastTaughtOn: string | null;
  modules: (Taught & { moduleId: string })[];
}

export interface ReportCourse {
  id: string;
  title: string;
  subscriptions: ReportSubscription[];
  activeDeliveries: number;
  maxDeliveries: number | null;
  modules: { id: string; title: string }[];
  deliveries: ReportDelivery[];
}

export interface SchoolReport {
  school: School;
  totals: Taught & {
    students: number;
    teachers: number;
    classSections: number;
    courses: { active: number; endingSoon: number; upcoming: number; expired: number };
    taughtInPeriod: number;
  };
  attention: ReportAttention[];
  courses: ReportCourse[];
}

export function describePeriod({ from, to }: ReportPeriod) {
  if (from && to) return `${formatDayMonthYear(from)} to ${formatDayMonthYear(to)}`;
  if (from) return `From ${formatDayMonthYear(from)}`;
  return to ? `Up to ${formatDayMonthYear(to)}` : 'All dates';
}

/** "1 ending soon, 2 ended". Empty when every course is simply active. */
export function describeCourseNotes({
  endingSoon,
  upcoming,
  expired,
}: SchoolReport['totals']['courses']) {
  return [
    endingSoon > 0 && `${String(endingSoon)} ending soon`,
    upcoming > 0 && `${String(upcoming)} not started`,
    expired > 0 && `${String(expired)} ended`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** "18 of 40 (45%)". Rounded down, so only finished teaching reads 100%. */
export function describeTaught({ taught, total }: Taught) {
  if (total === 0) return 'No lessons';
  return `${String(taught)} of ${String(total)} (${String(Math.floor((taught / total) * 100))}%)`;
}

export function describeAttention({
  reason,
  courseTitle,
  deliveryLabel,
  endDate,
}: ReportAttention) {
  const subject = deliveryLabel ? `${courseTitle}, ${deliveryLabel}` : courseTitle;
  const day = endDate ? formatDayMonthYear(endDate) : '';
  const problem = {
    SUBSCRIPTION_ENDING: `the subscription ends on ${day} with no renewal right after it.`,
    SUBSCRIPTION_EXPIRED: `the subscription ended on ${day}.`,
    NO_DELIVERY: 'there is no active delivery.',
    NO_TEACHER: 'no active teacher is assigned.',
    NO_STUDENTS: 'no students are enrolled.',
  }[reason];
  return { subject, problem };
}
