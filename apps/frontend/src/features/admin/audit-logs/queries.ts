import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchAuditLogs } from './api/api';
import type { AuditLogListParams } from './model/types';

export function useAuditLogs(params: AuditLogListParams, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['audit-logs', 'list', params],
    queryFn: () => fetchAuditLogs(params),
    enabled,
    placeholderData: keepPreviousData,
    // Almost every admin action adds an entry, so a cached page is never shown as current.
    staleTime: 0,
  });
}
