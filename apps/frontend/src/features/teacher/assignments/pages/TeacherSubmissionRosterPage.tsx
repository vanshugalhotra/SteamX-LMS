import { useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { GraduationCap, SearchX, CircleCheck } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { ListToolbar, SearchBox, type FilterOption } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { RecordError } from '@/components/ui/record-error';
import { getReturnPath } from '@/features/auth/model/redirects';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { useDelivery } from '@/features/deliveries/queries';
import { formatDateTime } from '@/lib/date-helper';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import { ResubmissionWarning } from '../components/ResubmissionWarning';
import { SubmissionReview } from '../components/SubmissionReview';
import { describeDueDate } from '@/lib/due-date';
import {
  filterRoster,
  findNeighbours,
  findNextToGrade,
  formatGrade,
  ROSTER_SORTS,
  sortRoster,
  type RosterFilter,
} from '../model/roster';
import type { TeacherSubmissionListItem } from '../model/types';
import { useDeliveryAssignment, useTeacherSubmissions } from '../queries';

const FILTERS: FilterOption<RosterFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'SUBMITTED', label: 'To grade' },
  { value: 'GRADED', label: 'Graded' },
  { value: 'NOT_SUBMITTED', label: 'Not submitted' },
];

function StudentStatus({ row }: { row: TeacherSubmissionListItem }) {
  if (row.state === 'NOT_SUBMITTED') {
    // The API marks missing work as late once the due date has passed.
    return row.isLate ? (
      <Badge variant="danger">Missing</Badge>
    ) : (
      <Badge variant="neutral">Not submitted</Badge>
    );
  }
  return (
    <>
      {row.isLate && <Badge variant="danger">Late</Badge>}
      {row.grade ? (
        <span className="text-xs font-semibold text-brand-navy">{formatGrade(row.grade)}</span>
      ) : (
        <Badge variant="warning">To grade</Badge>
      )}
    </>
  );
}

function StudentSummary({ row }: { row: TeacherSubmissionListItem }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-brand-navy">{row.name}</span>
        <span className="block text-xs text-gray-600">{row.steamxId}</span>
        {row.submittedAt && (
          <span className="block text-xs text-gray-600">
            Submitted {formatDateTime(row.submittedAt)}
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <StudentStatus row={row} />
      </span>
    </>
  );
}

function classAverage(rows: TeacherSubmissionListItem[]) {
  const percents = rows.flatMap(({ grade }) => (grade ? [grade.percent] : []));
  if (percents.length === 0) return '—';
  const sum = percents.reduce((total, percent) => total + percent, 0);
  return `${String(Math.floor(sum / percents.length))}%`;
}

export function TeacherSubmissionRosterPage() {
  const { id = '', assignmentId = '', submissionId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const list = useUrlListParams();
  const [filter, setFilter] = list.option('state', FILTERS);
  const [sort, setSort] = list.option('sort', ROSTER_SORTS);
  const delivery = useDelivery(id);
  const assignment = useDeliveryAssignment(id, assignmentId);
  const roster = useTeacherSubmissions(id, assignmentId);

  const from = getReturnPath(location.state) ?? PATHS.teacher.deliveryAssignments(id);
  // These pages open grading directly, so Back skips the assignment page.
  let directBackLabel: string | null = null;
  if (isTeacherDashboard(from)) directBackLabel = 'Back to dashboard';
  else if (from.startsWith(`${PATHS.teacher.deliveryStudents(id)}/`)) {
    directBackLabel = 'Back to student page';
  }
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
  const graded = count('GRADED');

  // Opens the first student. Not while searching: opening one loads the page again.
  const firstId = submissionId || list.q ? null : (openableRows.at(0)?.submissionId ?? null);
  useEffect(() => {
    if (!firstId) return;
    void navigate(
      { pathname: PATHS.teacher.teacherSubmissionDetail(id, assignmentId, firstId), search },
      { replace: true, state: { from } },
    );
  }, [firstId, navigate, id, assignmentId, search, from]);

  let students;
  if (roster.isPending) {
    students = (
      <p role="status" aria-label="Loading submissions" className="p-8 text-center text-sm">
        Loading submissions…
      </p>
    );
  } else if (getLoadError(roster)) {
    students = (
      <RecordError
        resource="Assignment"
        error={roster.error}
        backTo={from}
        backLabel={directBackLabel ?? 'Back to assignments'}
        onRetry={() => void roster.refetch()}
      />
    );
  } else if (rows.length === 0) {
    students = (
      <EmptyState
        compact
        icon={GraduationCap}
        title="No students enrolled yet"
        action={
          <ButtonLink to={PATHS.teacher.deliveryStudents(id)} variant="secondary" size="sm">
            Go to students
          </ButtonLink>
        }
      />
    );
  } else if (visibleRows.length === 0) {
    const waitingForNone = filter === 'SUBMITTED' && !list.q;
    students = waitingForNone ? (
      <EmptyState
        compact
        icon={CircleCheck}
        iconClass="bg-teal-100 text-teal-900"
        title={graded > 0 ? 'All graded' : 'Nothing to grade'}
      />
    ) : (
      <EmptyState
        compact
        icon={SearchX}
        iconClass="bg-neutral-100 text-neutral-700"
        title="No students match"
      />
    );
  } else {
    students = (
      // About four students on small screens, so the answers start close to the top.
      <ul className="max-h-72 divide-y divide-gray-200 overflow-y-auto lg:max-h-none lg:overflow-visible">
        {visibleRows.map((row) => {
          const selected = row.submissionId === submissionId;
          return (
            <li key={row.studentId}>
              {row.submissionId ? (
                <Link
                  to={submissionPath(row.submissionId)}
                  state={{ from }}
                  aria-current={selected ? 'page' : undefined}
                  className={cn(
                    'flex items-start gap-3 border-l-4 px-4 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 focus-visible:ring-inset',
                    selected ? 'border-l-coral-500 bg-coral-50' : 'border-l-transparent',
                  )}
                >
                  <StudentSummary row={row} />
                </Link>
              ) : (
                <div className="flex items-start gap-3 border-l-4 border-l-transparent px-4 py-3">
                  <StudentSummary row={row} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  if (!id || !assignmentId) return <Alert>Assignment not found.</Alert>;

  const tiles = [
    { label: 'Submitted', value: `${String(toGrade + graded)} of ${String(rows.length)}` },
    { label: 'To grade', value: String(toGrade) },
    { label: 'Graded', value: String(graded) },
    { label: 'Class average', value: classAverage(rows) },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {delivery.data && <DeliveryBlockedNotice delivery={delivery.data} />}
      {delivery.data && !isDeliveryBlocked(delivery.data) && assignment.data && (
        <ResubmissionWarning deliveryId={id} assignment={assignment.data} />
      )}
      <section
        aria-label="Grade submissions"
        className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
      >
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-5 py-4 lg:px-6">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-brand-navy">Grade submissions</h1>
            {assignment.data && (
              <p className="mt-1 truncate text-sm text-gray-600">
                {assignment.data.title} · {describeDueDate(assignment.data.dueAt)}
              </p>
            )}
          </div>
          <ButtonLink
            to={directBackLabel ? from : PATHS.teacher.deliveryAssignment(id, assignmentId)}
            state={directBackLabel ? undefined : { from }}
            variant="secondary"
            size="sm"
          >
            {directBackLabel ?? 'Back to assignment'}
          </ButtonLink>
        </header>

        <dl
          aria-label="Class summary"
          className="grid grid-cols-2 divide-x divide-gray-200 border-b border-gray-200 sm:grid-cols-4"
        >
          {tiles.map((tile) => (
            <div key={tile.label} className="min-w-0 px-5 py-4 lg:px-6">
              <dt className="text-xs text-gray-600">{tile.label}</dt>
              <dd className="mt-1 text-lg font-semibold text-brand-navy">
                {roster.data ? tile.value : '—'}
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid min-h-128 lg:h-[calc(100dvh-20rem)] lg:min-h-120 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside
            className="min-h-0 border-b border-gray-200 bg-gray-50/40 lg:overflow-y-auto lg:border-r lg:border-b-0"
            aria-label="Student submissions"
          >
            <div className="space-y-3 border-b border-gray-200 p-4">
              <SearchBox
                value={list.search}
                onChange={list.setSearch}
                maxLength={LIST_SEARCH_MAX_LENGTH}
                placeholder="Search name or SteamX ID"
                label="Search students"
              />
              <ListToolbar
                filters={FILTERS.map((option) => ({
                  ...option,
                  label: roster.data
                    ? `${option.label} (${String(count(option.value))})`
                    : option.label,
                }))}
                filter={filter}
                onFilterChange={setFilter}
                filterLabel="Filter submissions"
                className="[&_button]:h-8 [&_button]:px-2 [&_button]:text-xs"
              />
              <SortSelect options={ROSTER_SORTS} value={sort} onChange={setSort} />
            </div>
            {students}
          </aside>
          <section className="min-h-0 min-w-0" aria-label="Selected submission">
            {submissionId ? (
              <SubmissionReview
                key={submissionId}
                deliveryId={id}
                assignmentId={assignmentId}
                submissionId={submissionId}
                assignmentItems={assignment.data?.items}
                blocked={delivery.data !== undefined && isDeliveryBlocked(delivery.data)}
                position={
                  openIndex >= 0
                    ? `${String(openIndex + 1)} of ${String(openableRows.length)}`
                    : undefined
                }
                previousId={previous}
                nextId={next}
                nextToGradeId={findNextToGrade(rows, submissionId)}
                onOpen={(openId, options) =>
                  void navigate(submissionPath(openId), { state: { from, ...options } })
                }
              />
            ) : (
              <p className="p-8 text-center text-sm text-gray-600">
                Select a student who has submitted to review their work.
              </p>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
