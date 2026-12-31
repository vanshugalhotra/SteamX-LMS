import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import type { SubscriptionStatus } from '../model/types';
import { SubscriptionStatusBadge } from './SubscriptionStatusBadge';

interface SubscriptionCoverProps {
  /** Null while no course is chosen: the picture is then grey. */
  thumbnail: CourseThumbnailKey | null;
  /** Null while the dates are not known yet. */
  status: SubscriptionStatus | null;
}

/** Top of a subscription card and of the form's live preview. */
export function SubscriptionCover({ thumbnail, status }: SubscriptionCoverProps) {
  return (
    <div className="relative overflow-hidden">
      <CourseCover
        thumbnail={thumbnail ?? 'robot'}
        muted={thumbnail === null || status === 'EXPIRED'}
        className="h-32 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
      />
      {status && (
        <span className="absolute top-3 left-3 flex rounded-sm bg-white">
          <SubscriptionStatusBadge status={status} />
        </span>
      )}
    </div>
  );
}
