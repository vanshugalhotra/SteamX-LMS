import { useQuery } from '@tanstack/react-query';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery, DeliveryStatus } from '@/features/deliveries/model/types';
import { fetchAllTeacherDeliveries } from './api/api';

const teacherDeliverySearchKey = (status: DeliveryStatus | undefined) =>
  ['teacher-deliveries', 'search', status ?? 'ALL'] as const;

export function useTeacherDeliverySearch(status: DeliveryStatus | undefined, enabled: boolean) {
  return useQuery({
    queryKey: teacherDeliverySearchKey(status),
    queryFn: () => fetchAllTeacherDeliveries(status),
    enabled,
  });
}

/** By name, with the deliveries the teacher can't work in last. */
function sortForMenu(deliveries: Delivery[]) {
  return [...deliveries].sort(
    (a, b) =>
      Number(isDeliveryBlocked(a)) - Number(isDeliveryBlocked(b)) ||
      a.label.localeCompare(b.label, undefined, { numeric: true }) ||
      a.course.title.localeCompare(b.course.title),
  );
}

/** For the menu, the page search, tab titles and the dashboard. */
export function useActiveTeacherDeliveries() {
  return useQuery({
    queryKey: teacherDeliverySearchKey('ACTIVE'),
    queryFn: () => fetchAllTeacherDeliveries('ACTIVE'),
    select: sortForMenu,
  });
}
