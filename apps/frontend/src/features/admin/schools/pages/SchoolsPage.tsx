import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { DirectoryList } from '@/components/list/DirectoryList';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { PATHS } from '@/lib/paths';
import { SchoolCardMenu } from '../components/SchoolCardMenu';
import { SchoolDirectoryCard } from '../components/SchoolDirectoryCard';
import { SchoolStatusBadge } from '../components/SchoolStatusBadge';
import {
  SCHOOL_SORT_OPTIONS,
  SCHOOL_STATUS_FILTERS,
  SCHOOLS_PAGE_SIZE,
  SCHOOLS_SEARCH_MAX_LENGTH,
} from '../config/schools.config';
import type { School, SchoolStatusFilter } from '../model/types';
import { useSchools } from '../queries';

const countParams = (status: SchoolStatusFilter) => ({ page: 1, limit: 1, q: '', status });

const SCHOOL_CARD_ACCENTS = ['coral', 'yellow', 'magenta'] as const;

function schoolCard(school: School, index: number) {
  const accent = SCHOOL_CARD_ACCENTS[index % SCHOOL_CARD_ACCENTS.length];

  return {
    id: school.id,
    title: school.name,
    subtitle: <span className="font-semibold text-foreground">{school.code}</span>,
    badge: <SchoolStatusBadge status={school.status} />,
    to: PATHS.admin.schoolView(school.id),
    content: <SchoolDirectoryCard school={school} accent={accent} />,
    menu: <SchoolCardMenu school={school} />,
  };
}

const TIPS = [
  'To set up a school: add its classes, then subscriptions, deliveries, teachers and students.',
  'Setting a school to Inactive blocks all its users at once. Its subscription dates keep running.',
  'A school that has been used can’t be deleted. Set it to Inactive instead.',
];

export function SchoolsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', SCHOOL_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', SCHOOL_SORT_OPTIONS);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useSchools({
    page: list.page,
    limit: SCHOOLS_PAGE_SIZE,
    q: list.q,
    status,
    sort,
  });
  const allCount = useSchools(countParams('ALL'));
  const activeCount = useSchools(countParams('ACTIVE'));
  const inactiveCount = useSchools(countParams('INACTIVE'));
  const statusCounts: Record<SchoolStatusFilter, number | undefined> = {
    ALL: allCount.data?.total,
    ACTIVE: activeCount.data?.total,
    INACTIVE: inactiveCount.data?.total,
  };
  const filters = SCHOOL_STATUS_FILTERS.map(({ value, label }) => ({
    value,
    label: statusCounts[value] === undefined ? label : `${label} ${String(statusCounts[value])}`,
  }));
  const countsError = allCount.isError || activeCount.isError || inactiveCount.isError;

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Schools"
        description="Create and manage school records. Select a school to see its details."
        addLabel="Add school"
        addTo={PATHS.admin.schoolNew}
        tips={TIPS}
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by name, code, city or state"
          label="Search schools"
          maxLength={SCHOOLS_SEARCH_MAX_LENGTH}
          className="min-w-60"
          iconPosition="start"
        />
        <ListToolbar
          filters={filters}
          filter={status}
          onFilterChange={setStatus}
          filterLabel="Filter by school status"
          variant="segmented"
        />
        <SortSelect options={SCHOOL_SORT_OPTIONS} value={sort} onChange={setSort} />
      </div>

      {countsError && (
        <Alert className="flex flex-wrap items-center justify-between gap-3">
          <span>School status counts couldn't be loaded. Please retry.</span>
          <Button
            variant="secondary"
            onClick={() => {
              void Promise.all([
                allCount.refetch(),
                activeCount.refetch(),
                inactiveCount.refetch(),
              ]);
            }}
          >
            Retry counts
          </Button>
        </Alert>
      )}

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DirectoryList
          rows={data?.items}
          toCard={schoolCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              plural="schools"
              description="Schools hold the teachers, students and class sections that use your courses."
              add={{ label: 'Add first school', to: PATHS.admin.schoolNew }}
              hasFilters={list.q !== '' || status !== 'ALL'}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading schools"
          cardLayout="featured"
          columns={3}
        />
      </ListResults>
    </div>
  );
}
