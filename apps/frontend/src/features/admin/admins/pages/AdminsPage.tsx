import { UserRoundCog } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { USER_STATUS_FILTERS } from '../../users/model/status-filters';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers } from '../../users/queries';
import { useStatusFilterCounts } from '../../users/use-status-filter-counts';
import { adminColumns, ADMINS_PAGE_SIZE, ADMINS_SEARCH_MAX_LENGTH } from '../config/admins.config';

const STATUS_FILTERS = USER_STATUS_FILTERS('admins');

const TIPS = [
  'Keep at least two active admins, so nobody is locked out.',
  'To block someone, set them to Inactive and reset their password.',
  'The system sends no emails. Share SteamX IDs and passwords yourself.',
];

export function AdminsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);
  const filters = useStatusFilterCounts(STATUS_FILTERS, { role: 'admin' });
  const activeCount = filters.find(({ value }) => value === 'ACTIVE')?.count;
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useUsers({
    page: list.page,
    limit: ADMINS_PAGE_SIZE,
    q: list.q,
    role: 'admin',
    status,
    sort,
  });

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Admins"
        description="Manage platform administrators and their access."
        addLabel="Add admin"
        addTo={PATHS.admin.adminNew}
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
          label="Search admins"
          maxLength={ADMINS_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <SortSelect options={USER_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>
      {activeCount === 1 && (
        <Alert variant="warning">
          Only one active admin. Add another so you can’t be locked out.
        </Alert>
      )}
      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DataTable
          columns={adminColumns}
          rows={data?.items}
          getRowId={(a) => a.id}
          getRowLink={(a) => PATHS.admin.adminEdit(a.id)}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              icon={UserRoundCog}
              plural="admins"
              description="Admins manage schools, users and content for the whole platform."
              add={{ label: 'Add admin', to: PATHS.admin.adminNew }}
              hasFilters={list.q !== '' || status !== 'ALL'}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading admins"
        />
      </ListResults>
    </div>
  );
}
