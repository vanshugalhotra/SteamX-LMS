import { useParams } from 'react-router';
import { ClipboardList, LayoutTemplate, Plus } from 'lucide-react';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { cardClass } from '@/components/ui/card-styles';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { TeacherDeliveryLayout } from '@/features/teacher/components/TeacherDeliveryLayout';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import { AssignmentRow } from '../components/AssignmentRow';
import {
  ASSIGNMENT_SORTS,
  ASSIGNMENT_VIEWS,
  TEACHER_ASSIGNMENT_PAGE_SIZE,
  type AssignmentView,
} from '../config';
import { anchorLabel } from '../model/assignment';
import type { DeliveryAssignmentListParams } from '../model/types';
import { useDeliveryAssignments } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'An assignment linked to a lesson appears when that lesson is released.',
  'To correct questions, unpublish, edit and publish again. This works only before the first submission.',
  'Unpublishing hides the assignment, submitted work and grades until you publish it again.',
  'Moving the due date doesn’t remove Late marks already given.',
];

function viewParams(
  view: AssignmentView,
): Pick<DeliveryAssignmentListParams, 'needsGrading' | 'status'> {
  if (view === 'ALL') return {};
  return view === 'TO_GRADE' ? { needsGrading: true } : { status: view };
}

/** Adds totals to the tabs. They count assignments and don't follow the search text. */
function useViewTabs(deliveryId: string) {
  const params = { page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<AssignmentView, number | undefined> = {
    ALL: useDeliveryAssignments(deliveryId, params).data?.total,
    TO_GRADE: useDeliveryAssignments(deliveryId, { ...params, ...viewParams('TO_GRADE') }).data
      ?.total,
    PUBLISHED: useDeliveryAssignments(deliveryId, { ...params, ...viewParams('PUBLISHED') }).data
      ?.total,
    DRAFT: useDeliveryAssignments(deliveryId, { ...params, ...viewParams('DRAFT') }).data?.total,
    UNPUBLISHED: useDeliveryAssignments(deliveryId, { ...params, ...viewParams('UNPUBLISHED') })
      .data?.total,
  };
  return ASSIGNMENT_VIEWS.map((option) => ({ ...option, count: totals[option.value] }));
}

export function TeacherAssignmentsPage() {
  const { id = '' } = useParams();
  const list = useUrlListParams();
  const [view, setView] = list.option('view', ASSIGNMENT_VIEWS);
  const [sort, setSort] = list.option('sort', ASSIGNMENT_SORTS);
  const tabs = useViewTabs(id);
  const delivery = useDelivery(id);
  usePageTitle('Assignments', delivery.data?.label ?? 'My deliveries');
  const outline = useDeliveryReleaseOutline(id);
  const assignments = useDeliveryAssignments(id, {
    page: list.page,
    limit: TEACHER_ASSIGNMENT_PAGE_SIZE,
    q: list.q,
    sort,
    ...viewParams(view),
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
      <div role="status" aria-label="Loading assignments" className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24" />
        ))}
      </div>
    );
  } else {
    const { data } = delivery;
    content = (
      <>
        {/* A blocked delivery takes no new work. The notice above says why. */}
        {!isDeliveryBlocked(data) && <NewAssignmentCard delivery={data} />}
        <FilterBar
          tabs={
            <ListToolbar
              filters={tabs}
              filter={view}
              onFilterChange={setView}
              filterLabel="Filter assignments"
            />
          }
        >
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            label="Search assignments"
            placeholder="Search by title"
            maxLength={LIST_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
          <SortSelect options={ASSIGNMENT_SORTS} value={sort} onChange={setSort} />
        </FilterBar>
        <ListResults
          label="Assignment results"
          data={assignments.data}
          isRefreshing={assignments.isPlaceholderData}
          onPageChange={list.setPage}
        >
          {assignments.data.items.length > 0 ? (
            <ul className="space-y-3">
              {assignments.data.items.map((assignment) => (
                <li key={assignment.id}>
                  <AssignmentRow
                    delivery={data}
                    assignment={assignment}
                    context={anchorLabel(assignment, outline.data)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <ListEmptyState
              icon={ClipboardList}
              plural="assignments"
              description="Create one from scratch, or start from a template."
              hasFilters={view !== 'ALL' || list.q !== ''}
              onClearFilters={list.clear}
            />
          )}
        </ListResults>
      </>
    );
  }

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery.data}
      isPending={delivery.isPending}
      subtitle="Set work for this delivery and grade it."
      tips={TIPS}
    >
      {content}
    </TeacherDeliveryLayout>
  );
}

function NewAssignmentCard({ delivery }: { delivery: Delivery }) {
  const returnState = useReturnState();

  return (
    <section
      aria-label="New assignment"
      className={cn(
        cardClass,
        'relative isolate flex flex-wrap items-center justify-between gap-4',
      )}
    >
      <CourseTint className={COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)].sky} />
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-base font-semibold">New assignment</h2>
        <p className="mt-0.5 text-sm text-neutral-600">
          Start from a ready-made template, or write your own.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:w-full">
        <ButtonLink
          to={PATHS.teacher.deliveryAssignmentTemplate(delivery.id)}
          state={returnState}
          variant="secondary"
        >
          <LayoutTemplate aria-hidden="true" />
          Use template
        </ButtonLink>
        <ButtonLink to={PATHS.teacher.deliveryAssignmentNew(delivery.id)} state={returnState}>
          <Plus aria-hidden="true" />
          Create assignment
        </ButtonLink>
      </div>
    </section>
  );
}
