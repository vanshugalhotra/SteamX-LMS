import { Plus } from 'lucide-react';
import { SearchBox } from '@/components/list/ListToolbar';
import { AsyncSelect } from '@/components/ui/async-select';
import { ButtonLink } from '@/components/ui/button-link';
import { DataTable } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { HeaderSlot } from '@/features/admin/components/HeaderSlot';
import { PATHS } from '@/lib/paths';
import { useListParams } from '@/lib/use-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import {
  CLASS_SECTIONS_PAGE_SIZE,
  CLASS_SECTIONS_SEARCH_MAX_LENGTH,
  getClassSectionColumns,
} from '../config/class-sections.config';
import { useClassSections } from '../queries';

export function ClassSectionsPage() {
  const {
    search,
    setSearch,
    secondary: schoolId,
    setSecondary: setSchoolId,
    q,
    page,
    setPage,
  } = useListParams<'ALL'>('ALL');
  const { data, isPending, isError, refetch } = useClassSections({
    page,
    limit: CLASS_SECTIONS_PAGE_SIZE,
    q,
    schoolId,
  });
  const schoolNames = useSchoolNames();
  const columns = getClassSectionColumns((id) => schoolNames.get(id) ?? '-');

  return (
    <div className="space-y-6">
      <HeaderSlot>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search by class or section"
          label="Search class sections"
          maxLength={CLASS_SECTIONS_SEARCH_MAX_LENGTH}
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
          <h1 className="text-2xl font-semibold sm:text-3xl">Class sections</h1>
          <p className="mt-1 text-sm">Classes and sections students are assigned to.</p>
        </div>
        <div className="relative mt-5 flex flex-wrap items-end gap-4">
          <ButtonLink
            to={PATHS.admin.classSectionNew}
            className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add class section
          </ButtonLink>
        </div>
      </section>

      <div className="w-full sm:max-w-64">
        <AsyncSelect
          aria-label="Filter by school"
          value={schoolId}
          onChange={setSchoolId}
          useSearch={useAnySchoolSearch}
          placeholder="All schools"
        />
      </div>

      <section className="rounded-2xl bg-gray-50 p-2">
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(c) => c.id}
          isPending={isPending}
          isError={isError}
          onRetry={() => {
            void refetch();
          }}
          emptyMessage="No class sections match your filters."
          errorMessage="We couldn't load the class sections. Please try again."
          loadingLabel="Loading class sections"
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
