import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { School as SchoolIcon } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { CardList } from '@/components/list/CardList';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { SortSelect } from '@/components/list/SortSelect';
import { PATHS } from '@/lib/paths';
import { SchoolCard } from '../components/SchoolCard';
import { SchoolCardMenu } from '../components/SchoolCardMenu';
import {
  SCHOOL_SORT_OPTIONS,
  SCHOOL_STATUS_FILTERS,
  SCHOOLS_PAGE_SIZE,
} from '../config/schools.config';
import type { School, SchoolStatusFilter } from '../model/types';
import { useSchools } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const countParams = (status: SchoolStatusFilter) => ({ page: 1, limit: 1, q: '', status });

function schoolCard(school: School) {
  return {
    id: school.id,
    to: PATHS.admin.schoolView(school.id),
    content: <SchoolCard school={school} />,
    menu: <SchoolCardMenu school={school} />,
  };
}

export function SchoolsPage() {
  usePageTitle('Schools');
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
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const statusCounts: Record<SchoolStatusFilter, number | undefined> = {
    ALL: useSchools(countParams('ALL')).data?.total,
    ACTIVE: useSchools(countParams('ACTIVE')).data?.total,
    INACTIVE: useSchools(countParams('INACTIVE')).data?.total,
  };
  const filters = SCHOOL_STATUS_FILTERS.map(({ value, label }) => ({
    value,
    label,
    count: statusCounts[value],
  }));

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Schools"
        description="Create and manage school records. Select a school to see its details."
        add={{ label: 'Add school', to: PATHS.admin.schoolNew }}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={filters}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by school status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by name, code, city or state"
          label="Search schools"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <SortSelect options={SCHOOL_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <CardList
          rows={data?.items}
          toCard={schoolCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          empty={
            <ListEmptyState
              icon={SchoolIcon}
              plural="schools"
              description="Schools hold the teachers, students and class sections that use your courses."
              add={{ label: 'Add first school', to: PATHS.admin.schoolNew }}
              hasFilters={list.q !== '' || status !== 'ALL'}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading schools"
        />
      </ListResults>
    </div>
  );
}
