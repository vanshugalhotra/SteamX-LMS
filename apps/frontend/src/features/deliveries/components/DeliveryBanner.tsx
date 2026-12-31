import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { cn } from '@/lib/utils';
import type { Delivery } from '../model/types';
import { DeliveryStatusBadge } from './DeliveryStatusBadge';

interface DeliveryBannerProps {
  delivery: Delivery;
  /** For admins, who work with several schools. Undefined while the school loads. */
  schoolName?: string;
}

/** The cover of the delivery's card, so the page is recognisable as the delivery that was clicked. */
export function DeliveryBanner({ delivery, schoolName }: DeliveryBannerProps) {
  const thumbnail = courseThumbnailKey(delivery.course);
  const inactive = delivery.status === 'INACTIVE';

  return (
    <header className="relative isolate overflow-hidden rounded-lg border border-border text-neutral-900">
      {/* Turned grey the same way as the cover, so the two always match. */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0 -z-20',
          COURSE_THUMBNAILS[thumbnail].sky,
          inactive && 'grayscale',
        )}
      />
      <div className="p-5 sm:p-6 lg:min-h-44 lg:max-w-3/5 lg:pb-10">
        <span className="inline-flex rounded-sm bg-white">
          <DeliveryStatusBadge
            status={delivery.status}
            subscriptionActive={delivery.subscriptionActive}
          />
        </span>
        <h1 className="mt-3 wrap-anywhere text-xl font-semibold sm:text-2xl">{delivery.label}</h1>
        <p className="mt-1 wrap-anywhere font-medium">{delivery.course.title}</p>
        <p className="mt-0.5 wrap-anywhere text-sm text-neutral-800">
          {[schoolName, delivery.academicYear].filter(Boolean).join(' · ')}
        </p>
      </div>
      {/* Below the text until there is room for both side by side. */}
      <CourseCover
        thumbnail={thumbnail}
        muted={inactive}
        scene="banner"
        className="h-28 lg:absolute lg:inset-x-0 lg:bottom-0 lg:-z-10 lg:h-40"
      />
    </header>
  );
}
