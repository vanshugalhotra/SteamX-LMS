import { useEffect } from 'react';
import { DirectoryList } from '@/components/list/DirectoryList';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Pagination } from '@/components/ui/pagination';
import { useListParams } from '@/lib/use-list-params';
import { useSchoolNames } from '../../schools/queries';
import type { UserListItem, UserRoleKey, UserStatusFilter } from '../model/types';
import { useUsers } from '../queries';
import { UserStatusBadge } from './UserStatusBadge';

export const USER_STATUS_FILTERS = (
  plural: string,
): { value: UserStatusFilter; label: string }[] => [
  { value: 'ALL', label: `All ${plural}` },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

interface UserDirectoryProps {
  role: UserRoleKey;
  /** e.g. "teacher": used for titles and messages. */
  singular: string;
  plural: string;
  pageSize: number;
  searchMaxLength: number;
  editPath: (id: string) => string;
  currentId?: string;
}

export function UserDirectory({
  role,
  singular,
  plural,
  pageSize,
  searchMaxLength,
  editPath,
  currentId,
}: UserDirectoryProps) {
  const { search, setSearch, filter, setFilter, q, page, setPage } =
    useListParams<UserStatusFilter>('ALL');
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useUsers({
    page,
    limit: pageSize,
    q,
    role,
    status: filter,
  });
  const schoolNames = useSchoolNames();

  // A status change or delete can leave the current page past the end.
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const pastEnd = data !== undefined && !isPlaceholderData && data.page > lastPage;
  useEffect(() => {
    if (pastEnd) setPage(lastPage);
  }, [pastEnd, lastPage, setPage]);
  const titleId = `${singular}-directory-title`;

  const toCard = (u: UserListItem) => ({
    id: u.id,
    title: u.name,
    subtitle: (
      <>
        <span className="font-semibold text-foreground">{u.steamxId}</span>
        {/* Admins have no school. */}
        {u.schoolId && ` · ${schoolNames.get(u.schoolId) ?? '-'}`}
      </>
    ),
    badge: <UserStatusBadge status={u.status} />,
    to: editPath(u.id),
  });
  const searchBox = (
    <SearchBox
      value={search}
      onChange={setSearch}
      placeholder={`Search ${plural} by name or SteamX ID...`}
      label={`Search ${plural}`}
      maxLength={searchMaxLength}
      className="w-full max-w-none"
    />
  );
  const statusFilters = (
    <ListToolbar
      filters={USER_STATUS_FILTERS(plural)}
      filter={filter}
      onFilterChange={setFilter}
      filterLabel="Filter by account status"
    />
  );

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-gray-200 bg-white p-5 lg:p-6"
    >
      <div className="space-y-4">
        <div className="min-w-0 shrink-0">
          <h2 id={titleId} className="text-lg font-semibold">
            {singular.charAt(0).toUpperCase() + singular.slice(1)} Directory
          </h2>
          <p className="mt-0.5 text-xs text-gray-600">Search and browse registered {plural}.</p>
        </div>
        {searchBox}
        {statusFilters}
      </div>

      <div className="mt-4 rounded-2xl bg-gray-50 p-3">
        <DirectoryList
          rows={data?.items}
          toCard={toCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={`No ${plural} match your filters.`}
          error={error}
          loadingLabel={`Loading ${plural}`}
          currentId={currentId}
          cardLayout="compact"
          columns={1}
        />
        {data && data.total > 0 && (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            onPageChange={setPage}
          />
        )}
      </div>
    </section>
  );
}
