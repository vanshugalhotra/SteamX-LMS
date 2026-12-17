export const ASSIGNMENT_TEMPLATE_ENDPOINTS = {
  list: '/assignment-templates',
  byId: (id: string) => `/assignment-templates/${id}`,
} as const;

export const ASSIGNMENT_DEFAULTS_ENDPOINT = '/assignments/defaults';
