import { KeyRound, School } from 'lucide-react';
import { PageTips } from '@/components/ui/page-tips';
import { useState } from 'react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { DataTable } from '@/components/ui/data-table';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import type { UserListItem } from '../../users/model/types';
import { useUsers } from '../../users/queries';
import {
  getCredentialResetColumns,
  CREDENTIAL_RESETS_PAGE_SIZE,
  CREDENTIAL_RESETS_SEARCH_MAX_LENGTH,
  RESET_ROLES,
} from '../config/credential-resets.config';

const STATUS_FILTERS = USER_STATUS_FILTERS('users');

const TIPS = [
  'Check the SteamX ID first. The old password stops working at once.',
  'The new password is shown once. Print or copy it before you close the window.',
  'The system sends no emails. Share the password yourself.',
];

export function CredentialResetsPage() {
  const [resetTarget, setResetTarget] = useState<UserListItem | null>(null);
  const list = useUrlListParams();
  const [role, setRole] = list.option('role', RESET_ROLES);
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useUsers({
    page: list.page,
    limit: CREDENTIAL_RESETS_PAGE_SIZE,
    q: list.q,
    role,
    status,
    schoolId: schoolId || undefined,
    sort,
  });
  const schoolNames = useSchoolNames();
  const columns = getCredentialResetColumns({
    role,
    schoolName: (id) => (id ? (schoolNames.get(id) ?? '-') : '-'),
    onResetClick: setResetTarget,
  });

  return (
    <>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-1">
            <h1 className="text-2xl font-semibold">Credential resets</h1>
            <PageTips tips={TIPS} />
          </div>
          <p className="mt-1 text-xs text-gray-600">
            Reset login credentials for teachers and students to enforce password changes
          </p>
        </div>
        <FilterBar
          tabs={
            <ListToolbar
              variant="tabs"
              filters={[...RESET_ROLES]}
              filter={role}
              onFilterChange={setRole}
              filterLabel="Show teachers or students"
            />
          }
        >
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            placeholder={
              role === 'teacher'
                ? 'Search by name, SteamX ID or email'
                : 'Search by name or SteamX ID'
            }
            label="Search users"
            maxLength={CREDENTIAL_RESETS_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
          <ListToolbar
            variant="segmented"
            filters={STATUS_FILTERS}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by status"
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
            getRowId={(user) => user.id}
            isPending={isPending}
            isError={isError}
            onRetry={() => void refetch()}
            emptyMessage={
              <ListEmptyState
                icon={KeyRound}
                plural={`${role}s`}
                description="Teachers and students appear here once they are added."
                hasFilters={list.q !== '' || status !== 'ALL' || schoolId !== ''}
                // Not list.clear: that would also switch back to Teachers.
                onClearFilters={() => {
                  list.update({ q: '', status: '', schoolId: '' });
                }}
              />
            }
            error={error}
            loadingLabel="Loading users"
          />
        </ListResults>
      </div>

      {resetTarget && (
        <ResetCredentialDialog
          user={resetTarget}
          open
          onClose={() => {
            setResetTarget(null);
          }}
        />
      )}
    </>
  );
}
