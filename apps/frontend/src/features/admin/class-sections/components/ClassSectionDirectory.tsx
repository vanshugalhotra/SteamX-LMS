import { DirectoryList } from '@/components/list/DirectoryList';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { SearchBox } from '@/components/list/ListToolbar';
import { AsyncSelect } from '@/components/ui/async-select';
import { Pagination } from '@/components/ui/pagination';
import { PATHS } from '@/lib/paths';
import { useListParams } from '@/lib/use-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import {
  CLASS_SECTIONS_PAGE_SIZE,
  CLASS_SECTIONS_SEARCH_MAX_LENGTH,
} from '../config/class-sections.config';
import { classSectionLabel, type ClassSection } from '../model/types';
import { useClassSections } from '../queries';

export function ClassSectionDirectory({ currentId }: { currentId?: string }) {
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

  const toCard = (section: ClassSection) => ({
    id: section.id,
    title: classSectionLabel(section),
    subtitle: schoolNames.get(section.schoolId) ?? '-',
    badge: null,
    to: PATHS.admin.classSectionEdit(section.id),
  });

  return (
    <section
      aria-labelledby="class-section-directory-title"
      className="relative rounded-2xl border border-gray-200 bg-white p-5 lg:p-6"
    >
      <FormAccentBar segmented />
      <div className="space-y-4">
        <div>
          <h2 id="class-section-directory-title" className="text-lg font-semibold">
            Class Section Directory
          </h2>
          <p className="mt-0.5 text-xs text-gray-600">Search and browse class sections.</p>
        </div>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search by class or section..."
          label="Search class sections"
          maxLength={CLASS_SECTIONS_SEARCH_MAX_LENGTH}
          className="w-full max-w-none"
        />
        <AsyncSelect
          aria-label="Filter directory by school"
          value={schoolId}
          onChange={setSchoolId}
          useSearch={useAnySchoolSearch}
          placeholder="All schools"
        />
      </div>
      <div className="mt-4 rounded-2xl bg-gray-50 p-3">
        <DirectoryList
          rows={data?.items}
          toCard={toCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => {
            void refetch();
          }}
          emptyMessage="No class sections match your filters."
          errorMessage="We couldn't load the class sections. Please try again."
          loadingLabel="Loading class sections"
          cardLayout="compact"
          columns={1}
          currentId={currentId}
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
