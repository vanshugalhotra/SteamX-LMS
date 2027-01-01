import { SchoolFilter } from '@/features/admin/schools/components/SchoolFilter';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { UserRound } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useSchoolNames } from '../../schools/queries';
import { getUserColumns } from '../../users/config/user-columns';
import { USER_STATUS_FILTERS } from '../../users/model/status-filters';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers } from '../../users/queries';
import { useStatusFilterCounts } from '../../users/use-status-filter-counts';
import { useUserRowActions } from '../../users/use-user-row-actions';
import { TEACHERS_PAGE_SIZE } from '../config/teachers.config';
import { usePageTitle } from '@/lib/use-page-title';

const STATUS_FILTERS = USER_STATUS_FILTERS('teachers');

const TIPS = ['Before you deactivate a teacher, add a replacement to their deliveries.'];

export function TeachersPage() {
  usePageTitle('Teachers');
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);
  const filters = useStatusFilterCounts(STATUS_FILTERS, {
    role: 'teacher',
    schoolId: schoolId || undefined,
  });
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useUsers({
    page: list.page,
    limit: TEACHERS_PAGE_SIZE,
    q: list.q,
    role: 'teacher',
    status,
    schoolId: schoolId || undefined,
    sort,
  });
  const schoolNames = useSchoolNames();
  const rowActions = useUserRowActions('teacher', PATHS.admin.teacherEdit);
  const columns = getUserColumns({ role: 'teacher', menu: rowActions.menu, schoolNames });

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Teachers"
        description="Manage teacher profiles and school assignments."
        add={{ label: 'Add teacher', to: PATHS.admin.teacherNew }}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={filters}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by name, STEAMX ID or email"
          label="Search teachers"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-56">
          <SchoolFilter value={schoolId} onChange={setSchoolId} />
        </div>
        <SortSelect options={USER_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(teacher) => teacher.id}
          getRowLink={(teacher) => PATHS.admin.teacherEdit(teacher.id)}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              icon={UserRound}
              plural="teachers"
              description="Teachers belong to one school and run its deliveries."
              add={{ label: 'Add first teacher', to: PATHS.admin.teacherNew }}
              hasFilters={list.q !== '' || status !== 'ALL' || schoolId !== ''}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading teachers"
        />
      </ListResults>
      {rowActions.dialogs}
    </div>
  );
}
