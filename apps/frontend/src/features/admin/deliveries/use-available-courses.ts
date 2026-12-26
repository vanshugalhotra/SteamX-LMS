import { useCourses } from '@/features/admin/courses/queries';
import { useSubscriptions } from '@/features/admin/subscriptions/queries';
import { formatDayMonthYear } from '@/lib/date-helper';

const MAX_ROWS = 100;

/** Published courses the school has a current subscription for, with the room left in each. */
export function useAvailableCourses(schoolId: string) {
  const subscriptions = useSubscriptions(
    { page: 1, limit: MAX_ROWS, schoolId, status: 'ACTIVE', sort: 'course' },
    // The admin may fix a subscription in another tab and come back to this form.
    { enabled: schoolId !== '', refetchOnWindowFocus: 'always' },
  );
  const published = useCourses(
    { page: 1, limit: MAX_ROWS, q: '', status: 'ACTIVE' },
    { enabled: schoolId !== '' },
  );
  // Placeholder rows belong to the school chosen before.
  const isLoading =
    subscriptions.isPending || subscriptions.isPlaceholderData || published.isPending;

  const publishedIds = new Set(published.data?.items.map((course) => course.id));
  const courses = (isLoading ? [] : (subscriptions.data?.items ?? []))
    .filter((subscription) => publishedIds.has(subscription.courseId))
    .map((subscription) => {
      const used = subscription.activeDeliveries ?? 0;
      const isFull = used >= subscription.maxDeliveries;
      const room = isFull ? 'limit reached' : `until ${formatDayMonthYear(subscription.endDate)}`;
      return {
        id: subscription.courseId,
        title: subscription.courseTitle,
        subscriptionId: subscription.id,
        isFull,
        label: `${subscription.courseTitle} · ${String(used)} of ${String(subscription.maxDeliveries)} used · ${room}`,
      };
    });

  return {
    courses,
    hasSubscription: Boolean(subscriptions.data?.items.length),
    isLoading,
    error: subscriptions.error ?? published.error,
    retry: () => {
      void subscriptions.refetch();
      void published.refetch();
    },
    canUse: (courseId: string) =>
      courses.some((course) => course.id === courseId && !course.isFull),
  };
}

export type AvailableCourses = ReturnType<typeof useAvailableCourses>;
