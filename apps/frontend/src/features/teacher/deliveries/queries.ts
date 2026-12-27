import { useQuery } from '@tanstack/react-query';
import type { DeliveryStatus } from '@/features/deliveries/model/types';
import { fetchAllTeacherDeliveries } from './api/api';

export function useTeacherDeliverySearch(status: DeliveryStatus | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['teacher-deliveries', 'search', status ?? 'ALL'],
    queryFn: () => fetchAllTeacherDeliveries(status),
    enabled,
  });
}
