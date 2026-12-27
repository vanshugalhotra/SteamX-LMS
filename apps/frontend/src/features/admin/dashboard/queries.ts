import { useQuery } from '@tanstack/react-query';
import { fetchAdminDashboardAttention, fetchAdminDashboardSummary } from './api/api';

export const adminDashboardKeys = {
  all: ['admin-dashboard'] as const,
  summary: () => [...adminDashboardKeys.all, 'summary'] as const,
  attention: () => [...adminDashboardKeys.all, 'attention'] as const,
};

/**
 * Admins fix an item on another page or tab and come back, so the dashboard reloads every time it
 * is opened or gets focus. That way no other page has to refresh it.
 */
const ALWAYS_FRESH = { staleTime: 0, refetchOnWindowFocus: true, retry: false } as const;

export function useAdminDashboardSummary() {
  return useQuery({
    queryKey: adminDashboardKeys.summary(),
    queryFn: fetchAdminDashboardSummary,
    ...ALWAYS_FRESH,
  });
}

export function useAdminDashboardAttention() {
  return useQuery({
    queryKey: adminDashboardKeys.attention(),
    queryFn: fetchAdminDashboardAttention,
    ...ALWAYS_FRESH,
  });
}
