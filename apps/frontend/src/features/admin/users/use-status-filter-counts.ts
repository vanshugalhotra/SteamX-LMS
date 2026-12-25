import type { FilterOption } from '@/components/list/ListToolbar';
import type { UserListParams, UserStatusFilter } from './model/types';
import { useUsers } from './queries';

type CountScope = Pick<UserListParams, 'role' | 'schoolId' | 'classSectionId'>;

/**
 * Adds totals to the status filters ("Active 42"). They follow the school and class filters but
 * not the search text. A count that is missing or failed leaves the plain label.
 */
export function useStatusFilterCounts(
  filters: FilterOption<UserStatusFilter>[],
  scope: CountScope,
): FilterOption<UserStatusFilter>[] {
  const params = { ...scope, page: 1, limit: 1, q: '' };
  const totals: Record<UserStatusFilter, number | undefined> = {
    ALL: useUsers({ ...params, status: 'ALL' }).data?.total,
    ACTIVE: useUsers({ ...params, status: 'ACTIVE' }).data?.total,
    INACTIVE: useUsers({ ...params, status: 'INACTIVE' }).data?.total,
  };
  return filters.map((filter) => {
    const total = totals[filter.value];
    return total === undefined ? filter : { ...filter, label: `${filter.label} ${String(total)}` };
  });
}
