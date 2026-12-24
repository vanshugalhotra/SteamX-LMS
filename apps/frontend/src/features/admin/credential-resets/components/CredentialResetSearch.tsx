import { useState } from 'react';
import { DataTable } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { useListParams } from '@/lib/use-list-params';
import { useUsers, useUser } from '../../users/queries';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import {
  getCredentialResetColumns,
  CREDENTIAL_RESETS_PAGE_SIZE,
  CREDENTIAL_RESETS_SEARCH_MAX_LENGTH,
} from '../config/credential-resets.config';
import type { UserStatusFilter, UserListItem } from '../../users/model/types';

export function CredentialResetSearch() {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const { search, setSearch, filter, setFilter, q, page, setPage } =
    useListParams<UserStatusFilter>('ALL');

  // Query teachers and students separately since credential resets apply to both
  const teachersQuery = useUsers({
    page,
    limit: CREDENTIAL_RESETS_PAGE_SIZE,
    q,
    role: 'teacher',
    status: filter,
  });

  const studentsQuery = useUsers({
    page,
    limit: CREDENTIAL_RESETS_PAGE_SIZE,
    q,
    role: 'student',
    status: filter,
  });

  // Combine results from both queries
  const teachers = teachersQuery.data?.items ?? [];
  const students = studentsQuery.data?.items ?? [];
  const users = [...teachers, ...students];
  const isLoading = teachersQuery.isPending || studentsQuery.isPending;
  const isError = teachersQuery.isError || studentsQuery.isError;
  const error = teachersQuery.error ?? studentsQuery.error;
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
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search by name, SteamX ID or email"
            label="Search users"
            maxLength={CREDENTIAL_RESETS_SEARCH_MAX_LENGTH}
          />
          <ListToolbar
            variant="segmented"
            filters={USER_STATUS_FILTERS('users')}
            filter={filter}
            onFilterChange={setFilter}
            filterLabel="Filter by status"
          />
        </div>

        <section className="rounded-2xl bg-gray-50 p-2">
          <DataTable
            columns={columns}
            rows={users}
            getRowId={(user) => user.id}
            isPending={isLoading}
            isError={isError}
            onRetry={refetch}
            emptyMessage="No users match your filters."
            error={error}
            loadingLabel="Loading users"
          />
          {total > 0 && (
            <Pagination
              page={page}
              limit={CREDENTIAL_RESETS_PAGE_SIZE}
              total={total}
              onPageChange={setPage}
            />
          )}
        </section>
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
