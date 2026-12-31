import { CourseCover } from '@/components/course/CourseCover';
import { subscriptionThumbnail } from '../model/rules';
import type { Subscription } from '../model/types';

/** Says which school and course a form is about, where neither can be changed. */
export function SubscriptionSummary({
  subscription,
  note,
}: {
  subscription: Subscription;
  note: string;
}) {
  return (
    <div className="mb-6 flex items-center gap-4 rounded-lg border border-border bg-neutral-50 p-3">
      <div className="size-16 shrink-0 overflow-hidden rounded-lg">
        <CourseCover thumbnail={subscriptionThumbnail(subscription)} className="h-16" />
      </div>
      <div className="min-w-0 wrap-anywhere">
        <p className="font-semibold text-neutral-900">{subscription.courseTitle}</p>
        <p className="text-sm text-neutral-700">{subscription.schoolName}</p>
        <p className="mt-0.5 text-xs text-neutral-600">{note}</p>
      </div>
    </div>
  );
}
