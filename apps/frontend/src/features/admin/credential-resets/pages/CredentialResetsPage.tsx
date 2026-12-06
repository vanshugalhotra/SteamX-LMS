import { HeaderSlot } from '@/features/admin/components/HeaderSlot';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { DataTable } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { useListParams } from '@/lib/use-list-params';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import type { UserStatusFilter } from '../../users/model/types';
import { useUsers, useUser } from '../../users/queries';
import {
  getCredentialResetColumns,
  CREDENTIAL_RESETS_PAGE_SIZE,
  CREDENTIAL_RESETS_SEARCH_MAX_LENGTH,
} from '../config/credential-resets.config';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import { useState } from 'react';
import type { UserListItem } from '../../users/model/types';

export function CredentialResetsPage() {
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
        <HeaderSlot>
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search by name, SteamX ID or email"
            label="Search users"
            maxLength={CREDENTIAL_RESETS_SEARCH_MAX_LENGTH}
          />
        </HeaderSlot>
        <div>
          <h1 className="text-2xl font-semibold">Credential resets</h1>
          <p className="mt-1 text-xs text-gray-600">
            Reset login credentials for teachers and students to enforce password changes
          </p>
        </div>
        <ListToolbar
          variant="segmented"
          filters={USER_STATUS_FILTERS('users')}
          filter={filter}
          onFilterChange={setFilter}
          filterLabel="Filter by status"
        />
        <section className="rounded-2xl bg-gray-50 p-2">
          <DataTable
            columns={columns}
            rows={users}
            getRowId={(user) => user.id}
            isPending={isLoading}
            isError={isError}
            onRetry={refetch}
            emptyMessage="No users match your filters."
            errorMessage="We couldn't load the users. Please try again."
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
