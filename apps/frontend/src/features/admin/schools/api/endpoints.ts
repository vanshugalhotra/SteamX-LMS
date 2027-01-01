export const SCHOOL_ENDPOINTS = {
  list: '/schools',
  byId: (id: string) => `/schools/${id}`,
  report: (id: string) => `/schools/${id}/report`,
  status: (id: string) => `/schools/${id}/status`,
  purge: (id: string) => `/schools/${id}/purge`,
} as const;
