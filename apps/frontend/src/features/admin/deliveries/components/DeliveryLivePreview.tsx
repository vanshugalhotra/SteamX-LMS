import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { cn } from '@/lib/utils';
import { DeliveryCover } from '@/features/deliveries/components/DeliveryCover';

interface DeliveryLivePreviewProps {
  label: string;
  academicYear: string;
  schoolName: string;
  /** Null until a course the school can use is chosen. */
  course: { title: string; thumbnail: CourseThumbnailKey } | null;
  required: { filled: number; total: number };
}

/** The delivery card as it will look in the list once created. */
export function DeliveryLivePreview({
  label,
  academicYear,
  schoolName,
  course,
  required,
}: DeliveryLivePreviewProps) {
  const name = label.trim();

  return (
    <LivePreviewCard
      filledRequired={required.filled}
      requiredFieldCount={required.total}
      note="Next, you assign a teacher and then add students."
    >
      <DeliveryCover thumbnail={course?.thumbnail ?? null} status="Active" />
      <div className="px-5 pt-4 pb-5">
        <p
          className={cn(
            'line-clamp-2 wrap-anywhere text-xl leading-snug font-semibold',
            name ? 'text-neutral-900' : 'text-neutral-500',
          )}
        >
          {name || 'Your new delivery'}
        </p>
        <p
          className={cn(
            'mt-0.5 wrap-anywhere text-sm',
            course ? 'font-medium text-neutral-800' : 'text-neutral-500',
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
          {[schoolName || 'No school chosen', academicYear].filter(Boolean).join(' · ')}
        </p>
      </div>
    </LivePreviewCard>
  );
}
