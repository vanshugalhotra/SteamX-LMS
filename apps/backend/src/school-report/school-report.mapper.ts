/** Builds the school report from its rows: which courses and deliveries it shows, and their totals. */
import {
  deriveSubscriptionStatus,
  SubscriptionStatus,
  termOverlapsPeriod,
} from '../entitlement/subscription-term.js';
import { DeliveryStatus } from '../generated/prisma/client.js';
import type {
  ReportAttentionDto,
  ReportCourseDto,
  ReportDeliveryDto,
  SchoolReportResponseDto,
} from './dto/school-report-response.dto.js';
import type {
  ReportDeliveryRecord,
  ReportModuleRecord,
  ReportPeople,
  ReportSubscriptionRecord,
  ReportTeachingRecord,
} from './school-report.repository.js';

type ReportRecords = {
  people: ReportPeople;
  subscriptions: ReportSubscriptionRecord[];
  deliveries: ReportDeliveryRecord[];
  modules: ReportModuleRecord[];
  teachings: ReportTeachingRecord[];
};

/** Everything of one course, before the period hides any of it. */
type CourseRecords = {
  id: string;
  title: string;
  subscriptions: ReportSubscriptionRecord[];
  deliveries: ReportDeliveryDto[];
  modules: ReportModuleRecord[];
};

export function toSchoolReport(
  records: ReportRecords,
  period: { from?: string; to?: string },
  today: string,
): Omit<SchoolReportResponseDto, 'school'> {
  const allCourses = groupByCourse(records);
  const shown = allCourses
    .map((course) => ({ records: course, report: toCourse(course, period, today) }))
    .filter(({ report }) => report.subscriptions.length > 0 || report.deliveries.length > 0);
  const courses = shown.map(({ report }) => report);
  const deliveries = courses.flatMap((course) => course.deliveries);

  return {
    totals: {
      ...records.people,
      courses: countCourses(
        shown.map((course) => course.records),
        today,
      ),
      taught: sum(deliveries.map(({ taught }) => taught)),
      total: sum(deliveries.map(({ total }) => total)),
      taughtInPeriod: sum(deliveries.map(({ taughtInPeriod }) => taughtInPeriod)),
    },
    attention: allCourses.flatMap(toAttention),
    courses,
  };
}

function groupByCourse({
  subscriptions,
  deliveries,
  modules,
  teachings,
}: ReportRecords): CourseRecords[] {
  const titles = new Map(
    [...subscriptions, ...deliveries].map(({ courseId, courseTitle }) => [courseId, courseTitle]),
  );
  return [...titles]
    .map(([id, title]) => {
      const ofCourse = ({ courseId }: { courseId: string }) => courseId === id;
      const courseModules = modules.filter(ofCourse);
      return {
        id,
        title,
        modules: courseModules,
        subscriptions: subscriptions.filter(ofCourse),
        deliveries: deliveries
          .filter(ofCourse)
          .map((delivery) => toDelivery(delivery, courseModules, teachings)),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

function toDelivery(
  { id, label, academicYear, status, teachers, studentCount }: ReportDeliveryRecord,
  courseModules: ReportModuleRecord[],
  allTeachings: ReportTeachingRecord[],
): ReportDeliveryDto {
  const teachings = allTeachings.filter(({ deliveryId }) => deliveryId === id);
  const modules = courseModules.map((module) => {
    const marks = teachings.find(({ moduleId }) => moduleId === module.id);
    return {
      moduleId: module.id,
      taught: marks?.taught ?? 0,
      // Archiving a lesson must not take away that it was taught, nor push progress past 100%.
      total: module.lessonCount + (marks?.taughtRetired ?? 0),
    };
  });
  return {
    id,
    label,
    academicYear,
    status,
    teachers,
    studentCount,
    taught: sum(modules.map(({ taught }) => taught)),
    total: sum(modules.map(({ total }) => total)),
    taughtInPeriod: sum(teachings.map(({ taughtInPeriod }) => taughtInPeriod)),
    lastTaughtOn:
      teachings
        .map(({ lastTaughtOn }) => lastTaughtOn)
        .sort()
        .at(-1) ?? null,
    modules,
  };
}

function toCourse(
  course: CourseRecords,
  period: { from?: string; to?: string },
  today: string,
): ReportCourseDto {
  const deliveries = course.deliveries.filter(
    ({ status, taughtInPeriod }) => status === DeliveryStatus.ACTIVE || taughtInPeriod > 0,
  );
  const modules = course.modules.filter(
    ({ id, lessonCount }) =>
      lessonCount > 0 ||
      deliveries.some((delivery) =>
        delivery.modules.some(({ moduleId, taught }) => moduleId === id && taught > 0),
      ),
  );
  const shownModules = new Set(modules.map(({ id }) => id));
  return {
    id: course.id,
    title: course.title,
    subscriptions: course.subscriptions
      .filter((term) => termOverlapsPeriod(term, period))
      .map(({ id, startDate, endDate }) => ({
        id,
        startDate,
        endDate,
        status: deriveSubscriptionStatus(startDate, endDate, today),
      })),
    activeDeliveries: course.deliveries.filter(({ status }) => status === DeliveryStatus.ACTIVE)
      .length,
    maxDeliveries: findCurrentTerm(course, today)?.maxDeliveries ?? null,
    modules: modules.map(({ id, title }) => ({ id, title })),
    deliveries: deliveries.map((delivery) => ({
      ...delivery,
      modules: delivery.modules.filter(({ moduleId }) => shownModules.has(moduleId)),
    })),
  };
}

/** Counts each course once, as of today, so a renewed course is not also counted as expired. */
function countCourses(courses: CourseRecords[], today: string) {
  const counts = { active: 0, endingSoon: 0, upcoming: 0, expired: 0 };
  for (const course of courses) {
    const statuses = course.subscriptions.map(({ startDate, endDate }) =>
      deriveSubscriptionStatus(startDate, endDate, today),
    );
    if (statuses.includes(SubscriptionStatus.ACTIVE)) {
      counts.active += 1;
      if (course.subscriptions.some(({ endingSoon }) => endingSoon)) counts.endingSoon += 1;
    } else if (statuses.includes(SubscriptionStatus.UPCOMING)) {
      counts.upcoming += 1;
    } else if (statuses.length > 0) {
      counts.expired += 1;
    }
  }
  return counts;
}

/** Uses the same rules as the admin dashboard, but lists both a missing teacher and missing students. */
function toAttention({ title, subscriptions, deliveries }: CourseRecords): ReportAttentionDto[] {
  const about = { courseTitle: title, deliveryLabel: null, endDate: null };
  const items: ReportAttentionDto[] = [];
  for (const { endingSoon, recentlyExpired, endDate } of subscriptions) {
    if (endingSoon) items.push({ ...about, reason: 'SUBSCRIPTION_ENDING', endDate });
    if (recentlyExpired) items.push({ ...about, reason: 'SUBSCRIPTION_EXPIRED', endDate });
  }
  if (!subscriptions.some(({ setupDue }) => setupDue)) return items;

  const active = deliveries.filter(({ status }) => status === DeliveryStatus.ACTIVE);
  if (active.length === 0) items.push({ ...about, reason: 'NO_DELIVERY' });
  for (const { label: deliveryLabel, teachers, studentCount } of active) {
    if (teachers.length === 0) items.push({ ...about, reason: 'NO_TEACHER', deliveryLabel });
    if (studentCount === 0) items.push({ ...about, reason: 'NO_STUDENTS', deliveryLabel });
  }
  return items;
}

function findCurrentTerm({ subscriptions }: CourseRecords, today: string) {
  return subscriptions.find(
    ({ startDate, endDate }) =>
      deriveSubscriptionStatus(startDate, endDate, today) === SubscriptionStatus.ACTIVE,
  );
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
