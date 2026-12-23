/** Sort keys of GET /users; each has a natural direction in the backend, so only the key is sent. */
export const USER_SORT_OPTIONS = [
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'steamxId', label: 'SteamX ID' },
  { value: 'created', label: 'Newest first' },
] as const;

export type UserSort = (typeof USER_SORT_OPTIONS)[number]['value'];
