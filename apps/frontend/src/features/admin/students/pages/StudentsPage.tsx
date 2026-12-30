import { GraduationCap, Presentation, School } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { DataTable } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { classSectionLabel } from '../../class-sections/model/types';
import { useClassSection, useClassSectionSearch } from '../../class-sections/queries';
import { useAnySchoolSearch, useSchoolNames } from '../../schools/queries';
import { USER_STATUS_FILTERS } from '../../users/components/UserDirectory';
import { USER_SORT_OPTIONS } from '../../users/model/sort';
import { useUsers } from '../../users/queries';
import { useStatusFilterCounts } from '../../users/use-status-filter-counts';
import { useUserRowActions } from '../../users/use-user-row-actions';
import {
  getStudentColumns,
  STUDENTS_PAGE_SIZE,
  STUDENTS_SEARCH_MAX_LENGTH,
} from '../config/students.config';

const STATUS_FILTERS = USER_STATUS_FILTERS('students');

const TIPS = [
  'Search before you add a student. Duplicate accounts can’t be merged.',
  'A new student has no courses until you add them to a delivery.',
  'Changing a student’s class doesn’t change their deliveries.',
  'To block someone, set them to Inactive and reset their password.',
];

export function StudentsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [schoolId] = list.id('schoolId');
  const [classParam, setClassId] = list.id('classSectionId');
  // A class belongs to one school, so it only filters together with that school.
  const classId = schoolId ? classParam : '';
  const classSection = useClassSection(classId);
  const [sort, setSort] = list.option('sort', USER_SORT_OPTIONS);
  const filters = useStatusFilterCounts(STATUS_FILTERS, {
    role: 'student',
    schoolId: schoolId || undefined,
    classSectionId: classId || undefined,
  });
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useUsers({
    page: list.page,
    limit: STUDENTS_PAGE_SIZE,
    q: list.q,
    role: 'student',
    status,
    schoolId: schoolId || undefined,
    classSectionId: classId || undefined,
    sort,
  });
  const schoolNames = useSchoolNames();
  const rowActions = useUserRowActions('student', PATHS.admin.studentEdit);
  const columns = getStudentColumns(
    (id) => (id ? (schoolNames.get(id) ?? '-') : '-'),
    rowActions.menu,
  );

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Students"
        description="Manage student profiles, schools and classes."
        addLabel="Add student"
        addTo={PATHS.admin.studentNew}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={filters}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by name or SteamX ID"
          label="Search students"
          maxLength={STUDENTS_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-56">
          <AsyncSelect
            aria-label="Filter by school"
            icon={School}
            value={schoolId}
            onChange={(id) => {
              list.update({ schoolId: id, classSectionId: '' });
            }}
            useSearch={useAnySchoolSearch}
            initialLabel={schoolNames.get(schoolId)}
            placeholder="All schools"
          />
        </div>
        <div className="w-full sm:max-w-56">
          <AsyncSelect
            aria-label="Filter by class"
            icon={Presentation}
            value={classId}
            onChange={setClassId}
            useSearch={useClassSectionSearch}
            searchContext={schoolId}
            initialLabel={classSection.data && classSectionLabel(classSection.data)}
            placeholder={schoolId ? 'All classes' : 'Choose a school first'}
            disabled={!schoolId}
          />
        </div>
        <SortSelect options={USER_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(student) => student.id}
          getRowLink={(student) => PATHS.admin.studentEdit(student.id)}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              icon={GraduationCap}
              plural="students"
              description="Students belong to one school and one class section."
              add={{ label: 'Add first student', to: PATHS.admin.studentNew }}
              hasFilters={list.q !== '' || status !== 'ALL' || schoolId !== ''}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading students"
        />
      </ListResults>
      {rowActions.dialogs}
    </div>
  );
}
