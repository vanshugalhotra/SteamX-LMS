/** Grading: the class on the left, the open student's answers and grade on the right. */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileClock, GraduationCap, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { FilterBar } from '@/components/list/FilterBar';
import { ListToolbar, SearchBox, type FilterOption } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { getReturnPath } from '@/features/auth/model/redirects';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { useDelivery } from '@/features/deliveries/queries';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import { ResubmissionWarning } from '../components/ResubmissionWarning';
import { SubmissionReview } from '../components/SubmissionReview';
import { SubmissionRoster } from '../components/SubmissionRoster';
import { SubmissionSummary } from '../components/SubmissionSummary';
import {
  filterRoster,
  findNeighbours,
  findNextToGrade,
  ROSTER_SORTS,
  sortRoster,
  type RosterFilter,
} from '../model/roster';
import { useDeliveryAssignment, useTeacherSubmissions } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const FILTERS: FilterOption<RosterFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'SUBMITTED', label: 'To grade' },
  { value: 'GRADED', label: 'Graded' },
  { value: 'NOT_SUBMITTED', label: 'Not submitted' },
];

/** Height of the sticky page header. */
const HEADER_OFFSET = 74;

export function TeacherSubmissionRosterPage() {
  const { id = '', assignmentId = '', submissionId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const list = useUrlListParams();
  const [filter, setFilter] = list.option('state', FILTERS);
  const [sort, setSort] = list.option('sort', ROSTER_SORTS);
  // Below the wide layout the list and its filters fold away, so the answers start at the top.
  const [listOpen, setListOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const reviewRef = useRef<HTMLElement>(null);
  const delivery = useDelivery(id);
  const assignment = useDeliveryAssignment(id, assignmentId);
  const roster = useTeacherSubmissions(id, assignmentId);
  const openStudent = roster.data?.find((row) => row.submissionId === submissionId)?.name;
  usePageTitle(
    submissionId ? (openStudent ?? 'Submission') : 'Submissions',
    assignment.data?.title ?? 'Assignment',
  );

  const from = getReturnPath(location.state) ?? PATHS.teacher.deliveryAssignments(id);
  const fromStudent = from.startsWith(`${PATHS.teacher.deliveryStudents(id)}/`);
  let fromLabel = 'Assignments';
  if (isTeacherDashboard(from)) fromLabel = 'Dashboard';
  else if (fromStudent) fromLabel = 'Student';
  // The assignment page has no way back to a student page.
  const assignmentLinkState = fromStudent ? undefined : { from };
  const { search } = location;
  const submissionPath = (openId: string) => ({
    pathname: PATHS.teacher.teacherSubmissionDetail(id, assignmentId, openId),
    search,
  });

  const rows = sortRoster(roster.data ?? [], sort);
  const visibleRows = filterRoster(rows, { filter, q: list.q });
  const openableRows = visibleRows.filter((row) => row.submissionId !== null);
  const openIndex = openableRows.findIndex((row) => row.submissionId === submissionId);
  const { previous, next } = findNeighbours(rows, visibleRows, submissionId);
  const count = (state: RosterFilter) => filterRoster(rows, { filter: state, q: '' }).length;
  const toGrade = count('SUBMITTED');
  const foldedClass = submissionId && !listOpen ? 'max-lg:hidden' : undefined;

  // Opens the first student. Not while searching: opening one loads the page again.
  const firstId = submissionId || list.q ? null : (openableRows.at(0)?.submissionId ?? null);
  useEffect(() => {
    if (!firstId) return;
    void navigate(
      { pathname: PATHS.teacher.teacherSubmissionDetail(id, assignmentId, firstId), search },
      { replace: true, state: { from } },
    );
  }, [firstId, navigate, id, assignmentId, search, from]);

  // The next student starts at the first answer, not where the teacher stopped reading.
  const previousSubmission = useRef(submissionId);
  useEffect(() => {
    const changed =
      previousSubmission.current !== '' && previousSubmission.current !== submissionId;
    previousSubmission.current = submissionId;
    const review = reviewRef.current;
    if (!changed || !review || review.getBoundingClientRect().top >= HEADER_OFFSET) return;
    // jsdom has no scrollIntoView.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    review.scrollIntoView?.({ block: 'start' });
  }, [submissionId]);

  if (!id || !assignmentId) return <Alert>Assignment not found.</Alert>;

  const loadError = getLoadError(assignment) ?? getLoadError(delivery) ?? getLoadError(roster);

  let content;
  if (loadError) {
    content = (
      <RecordError
        resource="Assignment"
        error={loadError}
        backTo={from}
        backLabel={`Back to ${fromLabel.toLowerCase()}`}
        onRetry={() =>
          void Promise.all([assignment.refetch(), delivery.refetch(), roster.refetch()])
        }
      />
    );
  } else if (!assignment.data || !delivery.data || !roster.data) {
    content = (
      <div role="status" aria-label="Loading submissions" className="space-y-4">
        <Skeleton className="h-28" />
        <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] min-[90rem]:grid-cols-[18rem_minmax(0,1fr)]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  } else {
    const blocked = isDeliveryBlocked(delivery.data);
    content = (
      <>
        <DeliveryBlockedNotice delivery={delivery.data} />
        <SubmissionSummary
          delivery={delivery.data}
          assignment={assignment.data}
          rows={rows}
          assignmentLinkState={assignmentLinkState}
        />
        {!blocked && <ResubmissionWarning deliveryId={id} assignment={assignment.data} />}
        {rows.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No students enrolled yet"
            description="Enroll students in this delivery, and their work appears here."
            action={
              <ButtonLink to={PATHS.teacher.deliveryStudents(id)} variant="secondary">
                Go to students
              </ButtonLink>
            }
          />
        ) : (
          <>
            {submissionId && (
              <Button
                variant="secondary"
                className="w-full justify-between lg:hidden"
                aria-expanded={listOpen}
                aria-controls="submission-filters submission-roster"
                onClick={() => {
                  setListOpen(!listOpen);
                }}
              >
                {toGrade > 0 ? `All students · ${String(toGrade)} to grade` : 'All students'}
                <ChevronDown
                  className={cn(
                    'transition-transform motion-reduce:transition-none',
                    listOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </Button>
            )}
            <div id="submission-filters" className={foldedClass}>
              <FilterBar
                inline
                tabs={
                  <ListToolbar
                    filters={FILTERS.map((option) => ({ ...option, count: count(option.value) }))}
                    filter={filter}
                    onFilterChange={setFilter}
                    filterLabel="Filter submissions"
                  />
                }
              >
                <SearchBox
                  value={list.search}
                  onChange={list.setSearch}
                  label="Search students"
                  placeholder="Search by name or STEAMX ID"
                  maxLength={LIST_SEARCH_MAX_LENGTH}
                  className="min-w-60 xl:max-w-none"
                />
                <SortSelect options={ROSTER_SORTS} value={sort} onChange={setSort} />
              </FilterBar>
            </div>
            {/* overflow-clip keeps the corners round without stopping the sticky panes. */}
            <div
              className={cn(
                'grid overflow-clip rounded-lg border border-neutral-300 bg-white',
                collapsed
                  ? 'lg:grid-cols-[4rem_minmax(0,1fr)]'
                  : 'lg:grid-cols-[16rem_minmax(0,1fr)] min-[90rem]:grid-cols-[18rem_minmax(0,1fr)]',
              )}
            >
              <aside
                id="submission-roster"
                aria-label="Student submissions"
                className={cn(
                  'min-w-0 border-border bg-neutral-50 max-lg:border-b lg:border-r',
                  foldedClass,
                )}
              >
                <div className="flex flex-col lg:sticky lg:top-18.5 lg:max-h-[calc(100dvh-4.625rem)]">
                  <div
                    className={cn(
                      'flex h-13 shrink-0 items-center justify-between border-b border-border pr-2 pl-4 max-lg:hidden',
                      collapsed && 'justify-center px-0',
                    )}
                  >
                    {!collapsed && (
                      <h2 className="font-sans text-base font-semibold text-neutral-900">
                        Students
                      </h2>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={collapsed ? 'Show student names' : 'Collapse student list'}
                      title={collapsed ? 'Show student names' : 'Collapse student list'}
                      aria-expanded={!collapsed}
                      onClick={() => {
                        setCollapsed(!collapsed);
                      }}
                    >
                      {collapsed ? (
                        <PanelLeftOpen aria-hidden="true" />
                      ) : (
                        <PanelLeftClose aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                  <SubmissionRoster
                    rows={visibleRows}
                    openId={submissionId}
                    pathOf={submissionPath}
                    linkState={{ from }}
                    nothingToGrade={filter === 'SUBMITTED' && !list.q}
                    compact={collapsed}
                    onOpen={() => {
                      setListOpen(false);
                    }}
                  />
                </div>
              </aside>
              <section
                ref={reviewRef}
                className="min-w-0 scroll-mt-18.5"
                aria-label="Selected submission"
              >
                {submissionId ? (
                  <SubmissionReview
                    key={submissionId}
                    deliveryId={id}
                    assignmentId={assignmentId}
                    submissionId={submissionId}
                    assignmentItems={assignment.data.items}
                    blocked={blocked}
                    position={
                      openIndex >= 0
                        ? `${String(openIndex + 1)} of ${String(openableRows.length)}`
                        : undefined
                    }
                    previousId={previous}
                    nextId={next}
                    nextToGradeId={findNextToGrade(rows, submissionId)}
                    onOpen={(openId, options) =>
                      void navigate(submissionPath(openId), {
                        replace: true,
                        state: { from, ...options },
                      })
                    }
                  />
                ) : count('NOT_SUBMITTED') === rows.length ? (
                  <EmptyState
                    compact
                    icon={FileClock}
                    title="No submissions yet"
                    description="When a student submits, you can read and grade the work here."
                  />
                ) : (
                  <EmptyState
                    compact
                    icon={GraduationCap}
                    title="Pick a student"
                    description="Choose a student who has submitted to see the work."
                  />
                )}
              </section>
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <div className="max-w-7xl space-y-4">
      <Breadcrumb
        items={[
          { label: fromLabel, to: from },
          {
            label: assignment.data?.title ?? 'Assignment',
            to: PATHS.teacher.deliveryAssignment(id, assignmentId),
            state: assignmentLinkState,
          },
          { label: 'Submissions' },
        ]}
      />
      {content}
    </div>
  );
}
