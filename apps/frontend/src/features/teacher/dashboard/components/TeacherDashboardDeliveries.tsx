/** One card per delivery with its numbers and next step. The My deliveries page can search them. */
import { CalendarClock, EyeOff, Lock, Megaphone, UserPlus, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { DeliveryCover } from '@/features/deliveries/components/DeliveryCover';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { describeSubscriptionEnd } from '../../deliveries/subscription-end';
import { getNextStep, sortByNextStep } from '../model/next-step';
import type { TeacherDashboardDelivery } from '../model/types';
import { useDeliveryThumbnails } from '../use-delivery-thumbnails';
import { dashboardTextLinkClass } from './DashboardPanel';
import { ProgressRing } from './ProgressRing';
import { ReleaseSteps } from './ReleaseSteps';

const MAX_CARDS = 8;

const footerLinkClass =
  'relative z-10 flex min-h-12 flex-auto items-center justify-center px-2 text-center text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 motion-reduce:transition-none';

function Notice({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <p className="flex gap-2 rounded-lg bg-warning-tint px-3 py-2 text-xs font-medium text-warning-ink">
      <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </p>
  );
}

function DeliveryCard({
  delivery,
  thumbnail,
}: {
  delivery: TeacherDashboardDelivery;
  thumbnail: CourseThumbnailKey | undefined;
}) {
  const { deliveryId, label, courseTitle, subscriptionEndsOn, releasedLessons, totalLessons } =
    delivery;
  const blocked = !delivery.subscriptionActive;
  const nextStep = getNextStep(delivery);
  const action = nextStep?.action;
  const toGrade = delivery.ungradedSubmissions;
  const sections = [
    { label: 'Lessons', to: PATHS.teacher.delivery(deliveryId) },
    { label: 'Students', to: PATHS.teacher.deliveryStudents(deliveryId) },
    { label: 'Assignments', to: PATHS.teacher.deliveryAssignments(deliveryId) },
  ];
  let noticeIcon = EyeOff;
  if (blocked) noticeIcon = Lock;
  else if (delivery.enrolledStudents === 0) noticeIcon = UserPlus;
  else if (delivery.releaseNudge === 'RUNNING_OUT') noticeIcon = Megaphone;

  return (
    <article className="group relative isolate flex h-full flex-col rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      <div className="relative overflow-hidden rounded-t-lg">
        <DeliveryCover thumbnail={thumbnail ?? null} status={blocked ? 'Blocked' : 'Active'} />
        {toGrade > 0 &&
          (blocked ? (
            <span className="absolute top-3 right-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-neutral-900">
              {toGrade.toLocaleString()} waiting
            </span>
          ) : (
            <Link
              to={PATHS.teacher.deliveryAssignments(deliveryId)}
              aria-label={`${toGrade.toLocaleString()} to grade in ${label}, ${courseTitle}`}
              className="absolute top-3 right-3 z-10 rounded-full bg-white px-3 py-1 text-xs font-semibold text-neutral-900 transition-colors hover:bg-coral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:py-3.5"
            >
              {toGrade.toLocaleString()} to grade
            </Link>
          ))}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg leading-snug font-semibold">
              <Link
                to={PATHS.teacher.delivery(deliveryId)}
                className={cn(stretchedLinkClass, 'wrap-anywhere')}
              >
                {label}
              </Link>
            </h3>
            <p className="mt-0.5 text-sm wrap-anywhere text-neutral-600">
              {courseTitle} · {delivery.academicYear}
            </p>
            <p className="text-sm text-neutral-600">
              {plural(delivery.enrolledStudents, 'student')}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-1">
            <ProgressRing percent={delivery.averageProgressPercent} thumbnail={thumbnail} />
            <p className="text-xs text-neutral-600">
              <span className="sr-only">{delivery.averageProgressPercent}% </span>
              avg. progress
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="flex justify-between gap-2 text-xs text-neutral-700">
            <span>Lessons released</span>
            <span className="font-semibold text-neutral-900">
              {releasedLessons} of {totalLessons}
            </span>
          </p>
          <ReleaseSteps released={releasedLessons} total={totalLessons} thumbnail={thumbnail} />
        </div>

        {nextStep && <Notice icon={noticeIcon}>{nextStep.note}</Notice>}
        {subscriptionEndsOn && (
          <Notice icon={CalendarClock}>{describeSubscriptionEnd(subscriptionEndsOn)}</Notice>
        )}
      </div>

      {/* The next step takes the place of the section it happens in, and stands out. */}
      <div className="flex divide-x divide-border overflow-hidden rounded-b-lg border-t border-border">
        {sections.map((section) =>
          action?.to === section.to ? (
            <Link
              key={section.label}
              to={action.to}
              aria-label={`${action.label} in ${label}, ${courseTitle}`}
              className={cn(
                footerLinkClass,
                'bg-primary text-primary-foreground hover:bg-primary-dark focus-visible:outline-white',
              )}
            >
              {action.label}
            </Link>
          ) : (
            <Link
              key={section.label}
              to={section.to}
              className={cn(
                footerLinkClass,
                'text-primary hover:bg-primary-tint hover:text-primary-dark focus-visible:outline-ring',
              )}
            >
              {section.label} <span className="sr-only">{`in ${label}, ${courseTitle}`}</span>
            </Link>
          ),
        )}
      </div>
    </article>
  );
}

export function TeacherDashboardDeliveries({
  deliveries,
}: {
  deliveries: TeacherDashboardDelivery[];
}) {
  const thumbnails = useDeliveryThumbnails();
  const cards = sortByNextStep(deliveries).slice(0, MAX_CARDS);

  return (
    <section aria-labelledby="teacher-dashboard-deliveries-title" className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="teacher-dashboard-deliveries-title" className="text-lg font-semibold">
          My deliveries
        </h2>
        <p className="text-sm text-neutral-600">{deliveries.length.toLocaleString()} active</p>
        <Link to={PATHS.teacher.deliveries} className={cn(dashboardTextLinkClass, 'ml-auto')}>
          All deliveries
        </Link>
      </div>
      <ul className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
        {cards.map((delivery) => (
          <li key={delivery.deliveryId} className="min-w-0">
            <DeliveryCard delivery={delivery} thumbnail={thumbnails.get(delivery.deliveryId)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
