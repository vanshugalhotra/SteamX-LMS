import { useState } from 'react';
import { KeyRound, School } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Select } from '@/components/ui/select';
import { useSession } from '@/features/auth/queries';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import { getUserColumns } from '../../users/config/user-columns';
import { USER_STATUS_FILTERS } from '../../users/model/status-filters';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import type { UserListItem } from '../../users/model/types';
import { useUsers } from '../../users/queries';
import {
  CREDENTIAL_RESETS_PAGE_SIZE,
  CREDENTIAL_RESETS_SEARCH_MAX_LENGTH,
  RESET_ROLES,
} from '../config/credential-resets.config';
import { usePageTitle } from '@/lib/use-page-title';

const STATUS_FILTERS = USER_STATUS_FILTERS('statuses');

const STEPS = [
  { title: 'Find the person', text: 'Check their STEAMX ID first.' },
  { title: 'Set a new password', text: 'The old one stops working.' },
  { title: 'Share it yourself', text: 'Shown once. No email is sent.' },
];

export function CredentialResetsPage() {
  usePageTitle('Credential Resets');
  const [resetTarget, setResetTarget] = useState<UserListItem | null>(null);
  const session = useSession();
  const list = useUrlListParams();
  const [role, setRole] = list.option('role', RESET_ROLES);
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [schoolParam, setSchoolId] = list.id('schoolId');
  // Admins have no school. The filter stays in the URL for the other tabs.
  const schoolId = role === 'admin' ? '' : schoolParam;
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
  const columns = getUserColumns({
    role,
    schoolNames: role === 'admin' ? undefined : schoolNames,
    wideAction: true,
    // The backend rejects a reset of your own password.
    menu: (user) =>
      user.id === session?.id ? (
        <span className="text-sm text-neutral-600">Your account</span>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Reset password for ${user.name}`}
          onClick={() => {
            setResetTarget(user);
          }}
        >
          <KeyRound aria-hidden="true" />
          Reset
        </Button>
      ),
  });

  // Tab totals follow the school and status filters but not the search text.
  const countParams = { page: 1, limit: 1, q: '', status, schoolId: schoolParam || undefined };
  const counts = {
    teacher: useUsers({ ...countParams, role: 'teacher' }).data?.total,
    student: useUsers({ ...countParams, role: 'student' }).data?.total,
    admin: useUsers({ ...countParams, role: 'admin', schoolId: undefined }).data?.total,
  };
  const roleTabs = RESET_ROLES.map((tab) => ({ ...tab, count: counts[tab.value] }));

  return (
    <>
      <div className="space-y-6">
        <ListPageHeader
          title="Credential resets"
          description="Set a new password for a teacher, student or admin who can’t sign in."
        >
          <ol className="flex flex-col gap-x-8 gap-y-3 xl:flex-row">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex items-start gap-3 text-sm">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-navy text-xs font-semibold text-white"
                >
                  {index + 1}
                </span>
                <span>
                  <span className="block font-semibold">{step.title}</span>
                  <span className="block text-xs">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </ListPageHeader>
        <FilterBar
          tabs={
            <ListToolbar
              filters={roleTabs}
              filter={role}
              onFilterChange={setRole}
              filterLabel="Show teachers, students or admins"
            />
          }
        >
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            placeholder={
              role === 'student'
                ? 'Search by name or STEAMX ID'
                : 'Search by name, STEAMX ID or email'
            }
            label="Search users"
            maxLength={CREDENTIAL_RESETS_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
          <div className="w-full sm:w-40">
            <Select
              aria-label="Filter by status"
              className="w-full"
              value={status}
              onChange={(event) => {
                const next = STATUS_FILTERS.find(({ value }) => value === event.target.value);
                if (next) setStatus(next.value);
              }}
            >
              {STATUS_FILTERS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {role !== 'admin' && (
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
          )}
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
                description="Teachers, students and admins appear here once they are added."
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
          onClose={() => {
            setResetTarget(null);
          }}
        />
      )}
    </>
  );
}
