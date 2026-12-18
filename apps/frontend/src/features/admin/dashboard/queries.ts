import { useQuery } from '@tanstack/react-query';
import { fetchAdminDashboardAttention, fetchAdminDashboardSummary } from './api/api';

export const adminDashboardKeys = {
  all: ['admin-dashboard'] as const,
  summary: () => [...adminDashboardKeys.all, 'summary'] as const,
  attention: () => [...adminDashboardKeys.all, 'attention'] as const,
};

export function useAdminDashboardSummary() {
  return useQuery({
    queryKey: adminDashboardKeys.summary(),
    queryFn: fetchAdminDashboardSummary,
    retry: false,
  });
}

export function useAdminDashboardAttention() {
  return useQuery({
    queryKey: adminDashboardKeys.attention(),
    queryFn: fetchAdminDashboardAttention,
    retry: false,
  });
}
