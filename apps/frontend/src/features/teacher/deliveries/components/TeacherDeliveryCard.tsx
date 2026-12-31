import { CalendarClock, EyeOff, Lock, UsersRound, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { DeliveryCover } from '@/features/deliveries/components/DeliveryCover';
import { DeliveryStudentLessonProgress } from '@/features/deliveries/components/DeliveryStudentLessonProgress';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import type { TeacherDashboardDelivery } from '../../dashboard/model/types';
import { describeSubscriptionEnd } from '../subscription-end';

interface TeacherDeliveryCardProps {
  delivery: Delivery;
  /** Grading and lesson numbers. Missing for inactive deliveries, or when they failed to load. */
  summary: TeacherDashboardDelivery | undefined;
}

export function TeacherDeliveryCard({ delivery, summary }: TeacherDeliveryCardProps) {
  const { id, course, label, displayName } = delivery;
  const thumbnail = courseThumbnailKey(course);
  const inactive = delivery.status === 'INACTIVE';
  const missingSubscription = !inactive && !delivery.subscriptionActive;
  const toGrade = summary?.ungradedSubmissions ?? 0;
  // Not releasedLessons === 0: students can still open a released lesson that was archived.
  const nothingReleased = summary?.releaseNudge === 'NOTHING_RELEASED';

  return (
    <article className="group relative isolate flex h-full flex-col rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      <div className="overflow-hidden rounded-t-lg">
        <DeliveryCover
          thumbnail={thumbnail}
          status={inactive ? 'Inactive' : missingSubscription ? 'Blocked' : 'Active'}
        />
      </div>

      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        {/* The class is the heading: one course often runs for several classes. */}
        <h2 className="text-lg leading-snug font-semibold">
          <Link
            to={PATHS.teacher.delivery(id)}
            className={cn(stretchedLinkClass, 'line-clamp-2 wrap-anywhere')}
          >
            {label}
          </Link>
        </h2>
        <p className="mt-0.5 line-clamp-2 text-sm wrap-anywhere text-neutral-600">
          {course.title} · {delivery.academicYear}
        </p>

        <div className="mt-3 flex min-h-7 flex-wrap items-center justify-between gap-2 text-sm">
          <p className="flex items-center gap-1.5 text-neutral-700">
            <UsersRound className="size-4 text-neutral-500" strokeWidth={1.75} aria-hidden="true" />
            {plural(delivery.activeStudentCount, 'student')}
          </p>
          {toGrade > 0 && (
            <Link
              to={PATHS.teacher.deliveryAssignments(id)}
              aria-label={`${toGrade.toLocaleString()} to grade in ${displayName}`}
              className="relative z-10 rounded-full bg-coral-100 px-3 py-1 text-xs font-semibold text-neutral-900 transition-colors hover:bg-coral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:py-3"
            >
              {toGrade.toLocaleString()} to grade
            </Link>
          )}
        </div>

        {summary && !nothingReleased && (
          <div className="mt-3">
            <DeliveryStudentLessonProgress
              released={summary.releasedLessons}
              total={summary.totalLessons}
              barClass={COURSE_THUMBNAILS[thumbnail].bar}
              compact
            />
          </div>
        )}
        {nothingReleased && (
          <Notice icon={EyeOff}>Nothing released yet. Students see no lessons.</Notice>
        )}
        {missingSubscription && (
          <Notice icon={Lock}>No current subscription. You can’t release or grade.</Notice>
        )}
        {summary?.subscriptionEndsOn && (
          <Notice icon={CalendarClock}>
            {describeSubscriptionEnd(summary.subscriptionEndsOn)}
          </Notice>
        )}
      </div>

      <div className="flex divide-x divide-border border-t border-border">
        <SectionLink to={PATHS.teacher.delivery(id)} label="Lessons" deliveryName={displayName} />
        <SectionLink
          to={PATHS.teacher.deliveryStudents(id)}
          label="Students"
          deliveryName={displayName}
        />
        <SectionLink
          to={PATHS.teacher.deliveryAssignments(id)}
          label="Assignments"
          deliveryName={displayName}
        />
      </div>
    </article>
  );
}

function Notice({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <p className="mt-3 flex gap-2 text-sm text-warning-ink">
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </p>
  );
}

function SectionLink({
  to,
  label,
  deliveryName,
}: {
  to: string;
  label: string;
  deliveryName: string;
}) {
  return (
    <Link
      to={to}
      className="relative z-10 flex min-h-12 flex-auto items-center justify-center px-2 text-sm font-medium text-primary transition-colors first:rounded-bl-lg last:rounded-br-lg hover:bg-primary-tint hover:text-primary-dark focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      {label}
      <span className="sr-only"> in {deliveryName}</span>
    </Link>
  );
}
