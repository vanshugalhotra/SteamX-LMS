import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { SearchBox } from '@/components/list/ListToolbar';
import { AsyncSelect } from '@/components/ui/async-select';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import {
  CLASS_SECTIONS_PAGE_SIZE,
  CLASS_SECTIONS_SEARCH_MAX_LENGTH,
  getClassSectionColumns,
} from '../config/class-sections.config';
import { useClassSections } from '../queries';

const TIPS = [
  'Create classes before you add students.',
  'Use one naming style. “Grade 8” and “8” become two different classes.',
  'Only an empty class can be deleted. Move its students first, including inactive ones.',
];

export function ClassSectionsPage() {
  const list = useUrlListParams();
  const [schoolId, setSchoolId] = list.id('schoolId');
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useClassSections({
    page: list.page,
    limit: CLASS_SECTIONS_PAGE_SIZE,
    q: list.q,
    schoolId,
  });
  const schoolNames = useSchoolNames();
  const columns = getClassSectionColumns((id) => schoolNames.get(id) ?? '-');

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Class sections"
        description="Classes and sections students are assigned to."
        addLabel="Add class section"
        addTo={PATHS.admin.classSectionNew}
        tips={TIPS}
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by class or section"
          label="Search class sections"
          maxLength={CLASS_SECTIONS_SEARCH_MAX_LENGTH}
          className="min-w-60"
          iconPosition="start"
        />
        <div className="w-full sm:max-w-64">
          <AsyncSelect
            aria-label="Filter by school"
            value={schoolId}
            onChange={setSchoolId}
            useSearch={useAnySchoolSearch}
            initialLabel={schoolNames.get(schoolId)}
            placeholder="All schools"
          />
        </div>
      </div>

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(c) => c.id}
          getRowLink={(c) => PATHS.admin.classSectionEdit(c.id)}
          isPending={isPending}
          isError={isError}
          onRetry={() => {
            void refetch();
          }}
          emptyMessage={
            <ListEmptyState
              plural="class sections"
              description="A school needs at least one class section before students can be added."
              add={{ label: 'Add first class section', to: PATHS.admin.classSectionNew }}
              hasFilters={list.q !== '' || schoolId !== ''}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading class sections"
        />
      </ListResults>
    </div>
  );
}
