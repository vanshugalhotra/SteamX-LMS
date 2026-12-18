import { apiFetch } from '@/lib/api-client';
import { ADMIN_DASHBOARD_ENDPOINTS } from './endpoints';
import type { AdminDashboardAttention, AdminDashboardSummary } from '../model/types';

export function fetchAdminDashboardSummary() {
  return apiFetch<AdminDashboardSummary>(ADMIN_DASHBOARD_ENDPOINTS.summary);
}

export function fetchAdminDashboardAttention() {
  return apiFetch<AdminDashboardAttention>(ADMIN_DASHBOARD_ENDPOINTS.attention);
}
