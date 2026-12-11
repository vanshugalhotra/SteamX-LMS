export const ASSIGNMENT_TEMPLATE_ENDPOINTS = {
  list: '/assignment-templates',
  byId: (id: string) => `/assignment-templates/${id}`,
} as const;
