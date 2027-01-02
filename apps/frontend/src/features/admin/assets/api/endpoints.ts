export const ASSET_ENDPOINTS = {
  list: '/assets',
  byId: (id: string) => `/assets/${id}`,
  status: (id: string) => `/assets/${id}/status`,
  files: (id: string) => `/assets/${id}/files`,
  complete: (id: string, fileId: string) => `/assets/${id}/files/${fileId}/complete`,
} as const;
