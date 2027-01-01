import { useState } from 'react';
import { Pencil, School, Trash2, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { SearchBox } from '@/components/list/ListToolbar';
import { ActionMenu } from '@/components/ui/action-menu';
import { AsyncSelect } from '@/components/ui/async-select';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import { ClassSectionDeleteDialog } from '../components/ClassSectionDeleteDialog';
import {
  CLASS_SECTIONS_PAGE_SIZE,
  CLASS_SECTIONS_SEARCH_MAX_LENGTH,
  getClassSectionColumns,
} from '../config/class-sections.config';
import { classSectionLabel, type ClassSection } from '../model/types';
import { useClassSections } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function ClassSectionsPage() {
  usePageTitle('Classes');
  const navigate = useNavigate();
  // Kept here, not in the row: a refreshed list can drop the row while the dialog is open.
  const [deleting, setDeleting] = useState<ClassSection | null>(null);
  const list = useUrlListParams();
  const [schoolId, setSchoolId] = list.id('schoolId');
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useClassSections({
    page: list.page,
    limit: CLASS_SECTIONS_PAGE_SIZE,
    q: list.q,
    schoolId,
  });
  const schoolNames = useSchoolNames();
  const columns = getClassSectionColumns(
    (id) => schoolNames.get(id) ?? '-',
    (section) => (
      <ActionMenu
        label={`Actions for ${classSectionLabel(section)}`}
        actions={[
          {
            label: 'Edit',
            icon: Pencil,
            onSelect: () => {
              void navigate(PATHS.admin.classSectionEdit(section.id));
            },
          },
          {
            label: 'Delete',
            icon: Trash2,
            danger: true,
            onSelect: () => {
              setDeleting(section);
            },
          },
        ]}
      />
    ),
  );

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Class sections"
        description="The classes in each school. Add them here before you add students."
        add={{ label: 'Add class section', to: PATHS.admin.classSectionNew }}
      />

      <FilterBar>
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by class or section"
          label="Search class sections"
          maxLength={CLASS_SECTIONS_SEARCH_MAX_LENGTH}
          className="min-w-60"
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
      </FilterBar>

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
              icon={UsersRound}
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
      {deleting && (
        <ClassSectionDeleteDialog
          section={deleting}
          open
          onClose={() => {
            setDeleting(null);
          }}
        />
      )}
    </div>
  );
}
