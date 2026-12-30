import { School, UserRound } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers } from '../../users/queries';
import { useStatusFilterCounts } from '../../users/use-status-filter-counts';
import { useUserRowActions } from '../../users/use-user-row-actions';
import {
  getTeacherColumns,
  TEACHERS_PAGE_SIZE,
  TEACHERS_SEARCH_MAX_LENGTH,
} from '../config/teachers.config';

const STATUS_FILTERS = USER_STATUS_FILTERS('teachers');

const TIPS = [
  'Search before you add a teacher. Duplicate accounts can’t be merged.',
  'A teacher sees a course only after you add them to its delivery.',
  'Before you deactivate a teacher, add a replacement to their deliveries.',
];

export function TeachersPage() {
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
  const columns = getTeacherColumns(
    (id) => (id ? (schoolNames.get(id) ?? '-') : '-'),
    rowActions.menu,
  );

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Teachers"
        description="Manage teacher profiles and school assignments."
        addLabel="Add teacher"
        addTo={PATHS.admin.teacherNew}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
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
          placeholder="Search by name, SteamX ID or email"
          label="Search teachers"
          maxLength={TEACHERS_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-56">
          <AsyncSelect
            aria-label="Filter by school"
            icon={School}
            value={schoolId}
            onChange={setSchoolId}
            useSearch={useAnySchoolSearch}
            initialLabel={schoolNames.get(schoolId)}
            placeholder="All schools"
          />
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
