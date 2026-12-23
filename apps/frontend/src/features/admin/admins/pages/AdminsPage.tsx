import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers } from '../../users/queries';
import { adminColumns, ADMINS_PAGE_SIZE, ADMINS_SEARCH_MAX_LENGTH } from '../config/admins.config';

const STATUS_FILTERS = USER_STATUS_FILTERS('admins');

export function AdminsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);
  const { data, isPending, isError, isPlaceholderData, refetch } = useUsers({
    page: list.page,
    limit: ADMINS_PAGE_SIZE,
    q: list.q,
    role: 'admin',
    status,
    sort,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Admins</h1>
        {/* TODO: add "Add admin" and edit once the backend has an admin create endpoint
        (POST /users only supports teachers and students; PLATFORM_STAFF accounts return
        USER_NOT_MANAGEABLE on PATCH). */}
        <p className="mt-1 text-xs text-gray-600">
          Platform administrators. Adding admins is not available yet.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by name, SteamX ID or email"
          label="Search admins"
          maxLength={ADMINS_SEARCH_MAX_LENGTH}
          className="min-w-60"
          iconPosition="start"
        />
        <ListToolbar
          variant="segmented"
          filters={STATUS_FILTERS}
          filter={status}
          onFilterChange={setStatus}
          filterLabel="Filter by status"
        />
        <SortSelect options={USER_SORT_OPTIONS} value={sort} onChange={setSort} />
      </div>
      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DataTable
          columns={adminColumns}
          rows={data?.items}
          getRowId={(a) => a.id}
          getRowLink={(a) => PATHS.admin.adminView(a.id)}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              plural="admins"
              description="Platform administrators are listed here."
              hasFilters={list.q !== '' || status !== 'ALL'}
              onClearFilters={list.clear}
            />
          }
          errorMessage="We couldn't load the admins. Please try again."
          loadingLabel="Loading admins"
        />
      </ListResults>
    </div>
  );
}
