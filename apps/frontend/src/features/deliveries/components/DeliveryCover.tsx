import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { Badge, StatusBadge } from '@/components/ui/badge';

interface DeliveryCoverProps {
  /** Null while no course is chosen: the picture is then grey. */
  thumbnail: CourseThumbnailKey | null;
  /** Blocked: active, but the school has no current subscription for the course. */
  status: 'Active' | 'Inactive' | 'Blocked';
}

/** Top of a delivery card and of the form's live preview. */
export function DeliveryCover({ thumbnail, status }: DeliveryCoverProps) {
  return (
    <div className="relative overflow-hidden">
      <CourseCover
        thumbnail={thumbnail ?? 'robot'}
        muted={thumbnail === null || status === 'Inactive'}
        className="h-32 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
      />
      <span className="absolute top-3 left-3 flex rounded-sm bg-white">
        {status === 'Blocked' ? (
          <Badge dot variant="warning">
            Blocked
          </Badge>
        ) : (
          <StatusBadge status={status} />
        )}
      </span>
    </div>
  );
}
