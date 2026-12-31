import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import type { SubscriptionTerm } from '../model/rules';
import { DeliverySlots } from './DeliverySlots';
import { SubscriptionCover } from './SubscriptionCover';
import { TermTimeline } from './TermTimeline';

interface SubscriptionLivePreviewProps {
  schoolName: string;
  /** Null until a course is chosen. */
  course: { title: string; thumbnail: CourseThumbnailKey } | null;
  /** Null while the dates are incomplete or the wrong way round. */
  term: SubscriptionTerm | null;
  /** Null while the limit is empty or not valid. */
  maxDeliveries: number | null;
  /** Null when the term is not the current one. */
  activeDeliveries: number | null;
  /** Left out when the form opens with everything filled in. */
  required?: { filled: number; total: number };
}

/** The subscription card as it will look in the list once saved. */
export function SubscriptionLivePreview({
  schoolName,
  course,
  term,
  maxDeliveries,
  activeDeliveries,
  required,
}: SubscriptionLivePreviewProps) {
  const barClass =
    course && term?.status !== 'EXPIRED'
      ? COURSE_THUMBNAILS[course.thumbnail].bar
      : 'bg-neutral-400';
  const allowed = plural(maxDeliveries ?? 0, 'delivery', 'deliveries');

  return (
    <LivePreviewCard filledRequired={required?.filled} requiredFieldCount={required?.total}>
      <SubscriptionCover thumbnail={course?.thumbnail ?? null} status={term?.status ?? null} />
      <div className="px-5 pt-4 pb-5">
        <p
          className={cn(
            'wrap-anywhere text-lg leading-snug font-semibold',
            course ? 'text-neutral-900' : 'text-neutral-500',
          )}
        >
          {course?.title ?? 'No course chosen'}
        </p>
        <p
          className={cn(
            'mt-0.5 wrap-anywhere text-sm',
            schoolName ? 'text-neutral-600' : 'text-neutral-500',
          )}
        >
          {schoolName || 'No school chosen'}
        </p>
        {term ? (
          <TermTimeline term={term} barClass={barClass} />
        ) : (
          <p className="mt-5 text-sm text-neutral-500">Enter both dates to see the term</p>
        )}
      </div>
      <div className="flex min-h-16 items-center justify-between gap-3 border-t border-border px-5 py-2 text-sm">
        {maxDeliveries === null ? (
          <p className="text-neutral-500">No delivery limit set</p>
        ) : (
          <>
            <p className="text-neutral-700">
              {activeDeliveries === null
                ? `Up to ${allowed}`
                : `${String(activeDeliveries)} of ${allowed}`}
            </p>
            <DeliverySlots used={activeDeliveries ?? 0} max={maxDeliveries} barClass={barClass} />
          </>
        )}
      </div>
    </LivePreviewCard>
  );
}
