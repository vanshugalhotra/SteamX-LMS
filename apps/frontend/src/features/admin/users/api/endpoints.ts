export const USER_ENDPOINTS = {
  list: '/users',
  admins: '/users/admins',
  teachers: '/users/teachers',
  students: '/users/students',
  byId: (id: string) => `/users/${id}`,
  status: (id: string) => `/users/${id}/status`,
  resetPassword: (id: string) => `/users/${id}/reset-password`,
  renameSteamxId: (id: string) => `/users/${id}/steamx-id`,
} as const;
