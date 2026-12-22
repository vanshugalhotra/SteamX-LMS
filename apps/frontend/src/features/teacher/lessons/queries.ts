import { useMemo } from 'react';
import { useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { toTeacherLessonOutline } from './lesson-outline';

export function useTeacherLessonOutline(deliveryId: string) {
  const query = useDeliveryReleaseOutline(deliveryId);
  const outline = useMemo(
    () => (query.data ? toTeacherLessonOutline(query.data) : undefined),
    [query.data],
  );
  return { ...query, outline };
}
