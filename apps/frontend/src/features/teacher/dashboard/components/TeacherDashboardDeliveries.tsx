/** One short card per delivery with its next step. The My deliveries page has the full cards. */
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { ButtonLink } from '@/components/ui/button-link';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { describeSubscriptionEnd } from '../../deliveries/subscription-end';
import { getNextStep, sortByNextStep } from '../model/next-step';
import type { TeacherDashboardDelivery } from '../model/types';
import { useDeliveryThumbnails } from '../use-delivery-thumbnails';
import { dashboardTextLinkClass } from './DashboardPanel';
import { ReleaseRing } from './ReleaseRing';

const MAX_CARDS = 8;

function DeliveryCard({
  delivery,
  thumbnail,
}: {
  delivery: TeacherDashboardDelivery;
  thumbnail: CourseThumbnailKey | undefined;
}) {
  const { deliveryId, label, courseTitle, subscriptionEndsOn, releasedLessons, totalLessons } =
    delivery;
  const nextStep = getNextStep(delivery);

  return (
    <article className="group relative isolate flex h-full flex-col overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      {thumbnail ? (
        <CourseCover
          thumbnail={thumbnail}
          muted={!delivery.subscriptionActive}
          className="h-12 sm:h-20"
        />
      ) : (
        <span aria-hidden="true" className="h-12 bg-neutral-100 sm:h-20" />
      )}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="text-base font-semibold">
            <Link
              to={PATHS.teacher.delivery(deliveryId)}
              className={cn(stretchedLinkClass, 'wrap-anywhere')}
            >
              {label}
            </Link>
          </h3>
          <p className="text-sm wrap-anywhere text-neutral-600">
            {courseTitle} · {delivery.academicYear}
          </p>
          <p className="text-sm text-neutral-600">{plural(delivery.enrolledStudents, 'student')}</p>
        </div>
        <div className="flex items-center gap-3">
          <ReleaseRing released={releasedLessons} total={totalLessons} thumbnail={thumbnail} />
          <p className="text-xs text-neutral-700">
            <span className="sr-only">
              {releasedLessons} of {totalLessons}{' '}
            </span>
            {totalLessons === 1 ? 'lesson' : 'lessons'} released
            <span className="block">
              <span className="font-semibold text-neutral-900">
                {delivery.averageProgressPercent}%
              </span>{' '}
              average progress
            </span>
          </p>
        </div>
        {nextStep && <p className="text-xs font-medium text-warning-ink">{nextStep.note}</p>}
        {subscriptionEndsOn && (
          <p className="text-xs font-medium text-warning-ink">
            {describeSubscriptionEnd(subscriptionEndsOn)}
          </p>
        )}
        <div className="mt-auto">
          {nextStep?.action ? (
            // Above the link that covers the card.
            <ButtonLink
              to={nextStep.action.to}
              variant="secondary"
              size="sm"
              className="relative z-10 w-full"
              aria-label={`${nextStep.action.label} in ${label}, ${courseTitle}`}
            >
              {nextStep.action.label}
            </ButtonLink>
          ) : (
            <span
              aria-hidden="true"
              className="flex h-9 items-center gap-1.5 text-sm font-medium text-primary"
            >
              Open class
              <ArrowRight
                className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none"
                strokeWidth={1.75}
              />
            </span>
          )}
        </div>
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
      <ul className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]">
        {cards.map((delivery) => (
          <li key={delivery.deliveryId} className="min-w-0">
            <DeliveryCard delivery={delivery} thumbnail={thumbnails.get(delivery.deliveryId)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
