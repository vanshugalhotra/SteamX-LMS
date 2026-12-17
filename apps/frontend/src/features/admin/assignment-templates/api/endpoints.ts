import { ASSIGNMENT_TEMPLATE_ENDPOINTS as SHARED_ENDPOINTS } from '@/features/assignments/api/endpoints';

export const ASSIGNMENT_TEMPLATE_ENDPOINTS = {
  ...SHARED_ENDPOINTS,
  status: (id: string) => `${SHARED_ENDPOINTS.byId(id)}/status`,
} as const;
