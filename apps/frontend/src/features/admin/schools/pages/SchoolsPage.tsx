import { Plus } from 'lucide-react';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { DirectoryList } from '@/components/list/DirectoryList';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Pagination } from '@/components/ui/pagination';
import { useListParams } from '@/lib/use-list-params';
import { PATHS } from '@/lib/paths';
import { SchoolDirectoryCard } from '../components/SchoolDirectoryCard';
import { SchoolStatusBadge } from '../components/SchoolStatusBadge';
import {
  SCHOOL_STATUS_FILTERS,
  SCHOOLS_PAGE_SIZE,
  SCHOOLS_SEARCH_MAX_LENGTH,
} from '../config/schools.config';
import type { School, SchoolStatusFilter } from '../model/types';
import { useSchools } from '../queries';
import { HeaderSlot } from '../../components/HeaderSlot';

const countParams = (status: SchoolStatusFilter) => ({ page: 1, limit: 1, q: '', status });

const SCHOOL_CARD_ACCENTS = ['coral', 'yellow', 'magenta'] as const;

function schoolCard(school: School, index: number) {
  const accent = SCHOOL_CARD_ACCENTS[index % SCHOOL_CARD_ACCENTS.length];

  return {
    id: school.id,
    title: school.name,
    subtitle: <span className="font-semibold text-foreground">{school.code}</span>,
    badge: <SchoolStatusBadge status={school.status} />,
    to: PATHS.admin.schoolEdit(school.id),
    content: <SchoolDirectoryCard school={school} accent={accent} />,
  };
}

export function SchoolsPage() {
  const { search, setSearch, filter, setFilter, q, page, setPage } =
    useListParams<SchoolStatusFilter>('ALL');
  const { data, isPending, isError, refetch } = useSchools({
    page,
    limit: SCHOOLS_PAGE_SIZE,
    q,
    status: filter,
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
      <HeaderSlot>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search by name or code"
          label="Search schools"
          maxLength={SCHOOLS_SEARCH_MAX_LENGTH}
          className="h-11.5 max-w-none border border-transparent bg-brand-chip px-4 py-0 transition-colors focus-within:border-coral-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-coral-100"
          iconPosition="start"
        />
      </HeaderSlot>
      <section className="relative flex min-h-52 flex-col justify-between overflow-hidden rounded-3xl bg-teal-500 p-6 text-brand-navy sm:p-8">
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-12 size-48 rounded-full bg-coral-500 sm:size-56"
        />
        <div
          aria-hidden="true"
          className="absolute right-24 top-14 hidden size-24 rounded-full bg-yellow-500 sm:block"
        />
        <div className="relative max-w-2xl">
          <h1 className="text-2xl font-semibold sm:text-3xl">Schools</h1>
          <p className="mt-1 text-sm">
            Create and manage school records. Select a school to edit its details.
          </p>
        </div>
        <div className="relative mt-5 flex flex-wrap items-end gap-4">
          <ButtonLink
            to={PATHS.admin.schoolNew}
            className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add school
          </ButtonLink>
        </div>
      </section>

      <ListToolbar
        filters={filters}
        filter={filter}
        onFilterChange={setFilter}
        filterLabel="Filter by account status"
        variant="segmented"
      />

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

      <section className="rounded-2xl bg-gray-50 p-2">
        <DirectoryList
          rows={data?.items}
          toCard={schoolCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage="No schools match your filters."
          errorMessage="We couldn't load the schools. Please try again."
          loadingLabel="Loading schools"
          cardLayout="featured"
          columns={3}
        />
        {data && data.total > 0 && (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            onPageChange={setPage}
          />
        )}
      </section>
    </div>
  );
}
