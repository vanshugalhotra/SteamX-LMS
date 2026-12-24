import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { DataTable } from '@/components/ui/data-table';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers, useUser } from '../../users/queries';
import {
  getCredentialResetColumns,
  CREDENTIAL_RESETS_PAGE_SIZE,
  CREDENTIAL_RESETS_SEARCH_MAX_LENGTH,
} from '../config/credential-resets.config';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import { useState } from 'react';
import type { UserListItem } from '../../users/model/types';

const STATUS_FILTERS = USER_STATUS_FILTERS('users');

export function CredentialResetsPage() {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);

  // Query teachers and students separately since credential resets apply to both
  const teachersQuery = useUsers({
    page: list.page,
    limit: CREDENTIAL_RESETS_PAGE_SIZE,
    q: list.q,
    role: 'teacher',
    status,
    sort,
  });

  const studentsQuery = useUsers({
    page: list.page,
    limit: CREDENTIAL_RESETS_PAGE_SIZE,
    q: list.q,
    role: 'student',
    status,
    sort,
  });

  // Combine results from both queries
  const teachers = teachersQuery.data?.items ?? [];
  const students = studentsQuery.data?.items ?? [];
  const users = [...teachers, ...students];
  const isLoading = teachersQuery.isPending || studentsQuery.isPending;
  const isError = teachersQuery.isError || studentsQuery.isError;
  const error = teachersQuery.error ?? studentsQuery.error;
  const isRefreshing = teachersQuery.isPlaceholderData || studentsQuery.isPlaceholderData;
  const total = (teachersQuery.data?.total ?? 0) + (studentsQuery.data?.total ?? 0);

  const refetch = () => {
    void teachersQuery.refetch();
    void studentsQuery.refetch();
  };

  // Fetch full user details for the reset dialog
  const { data: selectedUser } = useUser(selectedUserId ?? '');

  const handleResetClick = (user: UserListItem) => {
    setSelectedUserId(user.id);
    setResetDialogOpen(true);
  };

  const columns = getCredentialResetColumns({ onResetClick: handleResetClick });

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Credential resets</h1>
          <p className="mt-1 text-xs text-gray-600">
            Reset login credentials for teachers and students to enforce password changes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            placeholder="Search by name, SteamX ID or email"
            label="Search users"
            maxLength={CREDENTIAL_RESETS_SEARCH_MAX_LENGTH}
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
        <ListResults
          data={
            isLoading ? undefined : { page: list.page, limit: CREDENTIAL_RESETS_PAGE_SIZE, total }
          }
          isRefreshing={isRefreshing}
          onPageChange={list.setPage}
        >
          <DataTable
            columns={columns}
            rows={users}
            getRowId={(user) => user.id}
            isPending={isLoading}
            isError={isError}
            onRetry={refetch}
            emptyMessage={
              <ListEmptyState
                plural="users"
                description="Teachers and students appear here once they are added."
                hasFilters={list.q !== '' || status !== 'ALL'}
                onClearFilters={list.clear}
              />
            }
            error={error}
            loadingLabel="Loading users"
          />
        </ListResults>
      </div>

      {selectedUser && (
        <ResetCredentialDialog
          user={selectedUser}
          open={resetDialogOpen}
          onClose={() => {
            setResetDialogOpen(false);
            setSelectedUserId(null);
          }}
          onSuccess={() => {
            setResetDialogOpen(false);
            setSelectedUserId(null);
            refetch();
          }}
        />
      )}
    </>
  );
}
