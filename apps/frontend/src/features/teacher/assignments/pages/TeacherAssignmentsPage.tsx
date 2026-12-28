import { useParams } from 'react-router';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { RecordError } from '@/components/ui/record-error';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { TeacherDeliveryLayout } from '@/features/teacher/components/TeacherDeliveryLayout';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { useReturnState } from '@/lib/use-return-state';
import { AssignmentRow } from '../components/AssignmentRow';
import { ASSIGNMENT_SORTS, ASSIGNMENT_VIEWS, TEACHER_ASSIGNMENT_PAGE_SIZE } from '../config';
import { anchorLabel } from '../model/assignment';
import { useDeliveryAssignments } from '../queries';

const TIPS = [
  'An assignment linked to a lesson appears when that lesson is released.',
  'To correct questions, unpublish, edit and publish again. This works only before the first submission.',
  'Unpublishing hides the assignment, submitted work and grades until you publish it again.',
  'Moving the due date doesn’t remove Late marks already given.',
];

export function TeacherAssignmentsPage() {
  const { id = '' } = useParams();
  const list = useUrlListParams();
  const returnState = useReturnState();
  const [view, setView] = list.option('view', ASSIGNMENT_VIEWS);
  const [sort, setSort] = list.option('sort', ASSIGNMENT_SORTS);
  const delivery = useDelivery(id);
  const outline = useDeliveryReleaseOutline(id);
  const assignments = useDeliveryAssignments(id, {
    page: list.page,
    limit: TEACHER_ASSIGNMENT_PAGE_SIZE,
    q: list.q,
    sort,
    ...(view === 'TO_GRADE' ? { needsGrading: true } : view === 'ALL' ? {} : { status: view }),
  });
  const loadError = getLoadError(assignments) ?? getLoadError(delivery);

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (loadError) {
    content = (
      <RecordError
        resource="Delivery"
        error={loadError}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void Promise.all([delivery.refetch(), assignments.refetch()])}
      />
    );
  } else if (!delivery.data || !assignments.data) {
    content = (
      <p role="status" aria-label="Loading assignments" className="p-8 text-center text-sm">
        Loading assignments…
      </p>
    );
  } else {
    content = (
      <ListResults
        label="Assignment results"
        data={assignments.data}
        isRefreshing={assignments.isPlaceholderData}
        onPageChange={list.setPage}
      >
        {assignments.data.items.length > 0 ? (
          <div className="space-y-3">
            {assignments.data.items.map((assignment) => (
              <AssignmentRow
                key={assignment.id}
                delivery={delivery.data}
                assignment={assignment}
                context={anchorLabel(assignment, outline.data)}
              />
            ))}
          </div>
        ) : (
          <ListEmptyState
            plural="assignments"
            description="Create one from scratch, or start from a template."
            hasFilters={view !== 'ALL' || list.q !== ''}
            onClearFilters={list.clear}
          />
        )}
      </ListResults>
    );
  }

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery.data}
      subtitle="Set work for this delivery and grade it."
      tips={TIPS}
    >
      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            label="Search assignments"
            placeholder="Search by title"
            maxLength={LIST_SEARCH_MAX_LENGTH}
          />
          <div className="ml-auto flex flex-wrap gap-2">
            <ButtonLink
              to={PATHS.teacher.deliveryAssignmentTemplate(id)}
              state={returnState}
              variant="secondary"
              size="sm"
            >
              Use template
            </ButtonLink>
            <ButtonLink
              to={PATHS.teacher.deliveryAssignmentNew(id)}
              state={returnState}
              variant="brand"
              size="sm"
            >
              Create assignment
            </ButtonLink>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ListToolbar
            variant="segmented"
            className="flex-wrap"
            filters={ASSIGNMENT_VIEWS}
            filter={view}
            onFilterChange={setView}
            filterLabel="Filter assignments"
          />
          <SortSelect options={ASSIGNMENT_SORTS} value={sort} onChange={setSort} />
        </div>
      </div>
      {content}
    </TeacherDeliveryLayout>
  );
}
