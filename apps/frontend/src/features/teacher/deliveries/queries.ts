import { useQuery } from '@tanstack/react-query';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { fetchAllTeacherDeliveries } from './api/api';

/** Every delivery of this teacher, for the Assignments page, which searches in the browser. */
export function useAllTeacherDeliveries() {
  return useQuery({
    queryKey: ['teacher-deliveries', 'search', 'ALL'],
    queryFn: () => fetchAllTeacherDeliveries(),
  });
}

/** By name, with the deliveries the teacher can't work in last. */
function sortByName(deliveries: Delivery[]) {
  return [...deliveries].sort(
    (a, b) =>
      Number(isDeliveryBlocked(a)) - Number(isDeliveryBlocked(b)) ||
      a.label.localeCompare(b.label, undefined, { numeric: true }) ||
      a.course.title.localeCompare(b.course.title),
  );
}

/** For the page search, tab titles and the dashboard. */
export function useActiveTeacherDeliveries() {
  return useQuery({
    queryKey: ['teacher-deliveries', 'search', 'ACTIVE'],
    queryFn: () => fetchAllTeacherDeliveries('ACTIVE'),
    select: sortByName,
  });
}
