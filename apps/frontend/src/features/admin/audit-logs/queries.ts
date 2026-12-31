import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchAuditLogs } from './api/api';
import type { AuditLogListParams } from './model/types';

export function useAuditLogs(params: AuditLogListParams) {
  return useQuery({
    queryKey: ['audit-logs', 'list', params],
    queryFn: () => fetchAuditLogs(params),
    placeholderData: keepPreviousData,
    // Almost every admin action adds an entry, so a cached page is never shown as current.
    staleTime: 0,
  });
}
