import type { UserStatusFilter } from './types';

export const USER_STATUS_FILTERS = (
  plural: string,
): { value: UserStatusFilter; label: string }[] => [
  { value: 'ALL', label: `All ${plural}` },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];
