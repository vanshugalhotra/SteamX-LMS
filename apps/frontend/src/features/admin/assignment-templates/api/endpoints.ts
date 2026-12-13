export const ASSIGNMENT_TEMPLATE_ENDPOINTS = {
  list: '/assignment-templates',
  byId: (id: string) => `/assignment-templates/${id}`,
  status: (id: string) => `/assignment-templates/${id}/status`,
} as const;
