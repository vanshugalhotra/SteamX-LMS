import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Pagination } from '@/components/ui/pagination';
import { RecordError } from '@/components/ui/record-error';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { PATHS } from '@/lib/paths';
import { useAllTeacherSubmissions, useDeliveryAssignment, useTeacherSubmissions } from '../queries';
import type { TeacherSubmissionStateFilter } from '../model/types';
import { TeacherSubmissionReviewContent } from './TeacherSubmissionDetailPage';
import { formatDate, formatDayMonthTime } from '@/lib/date-helper';

const PAGE_SIZE = 20;

function formatSubmittedDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDayMonthTime(value);
}

function formatDueDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDate(value, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?'
  );
}

export function TeacherSubmissionRosterPage() {
  const { id = '', assignmentId = '', submissionId = '' } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<TeacherSubmissionStateFilter>('ALL');
  const [studentSearch, setStudentSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(studentSearch.trim());
  const assignment = useDeliveryAssignment(id, assignmentId);
  const roster = useTeacherSubmissions(id, assignmentId, {
    page,
    limit: PAGE_SIZE,
    ...(filter === 'ALL' ? {} : { state: filter }),
    ...(q ? { q } : {}),
  });
  const allRoster = useTeacherSubmissions(id, assignmentId, { page: 1, limit: 1 });
  const submittedRoster = useTeacherSubmissions(id, assignmentId, {
    page: 1,
    limit: 1,
    state: 'SUBMITTED',
  });
  const gradedRoster = useTeacherSubmissions(id, assignmentId, {
    page: 1,
    limit: 1,
    state: 'GRADED',
  });
  const allGradedSubmissions = useAllTeacherSubmissions(id, assignmentId, 'GRADED');

  useEffect(() => {
    // Selecting remounts the page, which would clear a search in progress.
    if (submissionId || !roster.data || q) return;
    const firstSubmission = roster.data.items.find((row) => row.submissionId);
    if (firstSubmission?.submissionId) {
      void navigate(
        PATHS.teacher.teacherSubmissionDetail(id, assignmentId, firstSubmission.submissionId),
        { replace: true },
      );
    }
  }, [submissionId, roster.data, q, navigate, id, assignmentId]);

  const submittedCount = (submittedRoster.data?.total ?? 0) + (gradedRoster.data?.total ?? 0);
  const toGradeCount = submittedRoster.data?.total ?? 0;
  const gradedCount = gradedRoster.data?.total ?? 0;
  const averagePercent = (allGradedSubmissions.data ?? [])
    .map((row) => row.grade?.percent)
    .filter((value): value is number => typeof value === 'number');
  const classAverage =
    averagePercent.length > 0
      ? `${String(Math.round(averagePercent.reduce((sum, value) => sum + value, 0) / averagePercent.length))}%`
      : null;

  const visibleRows = roster.data?.items ?? [];
  const visibleSubmissions = visibleRows.filter(
    (row): row is typeof row & { submissionId: string } => row.submissionId !== null,
  );
  const selectedIndex = visibleSubmissions.findIndex((row) => row.submissionId === submissionId);
  const listKey = `${filter}|${String(page)}|${q}`;
  const [lastSelected, setLastSelected] = useState({ listKey: '', submissionId: '', index: -1 });
  if (
    selectedIndex >= 0 &&
    (lastSelected.listKey !== listKey ||
      lastSelected.submissionId !== submissionId ||
      lastSelected.index !== selectedIndex)
  ) {
    setLastSelected({ listKey, submissionId, index: selectedIndex });
  }
  // A graded row drops out of "To grade". Keep the arrows working from the slot it left.
  const droppedIndex =
    selectedIndex < 0 &&
    lastSelected.listKey === listKey &&
    lastSelected.submissionId === submissionId
      ? lastSelected.index
      : -1;
  const previousIndex = (selectedIndex >= 0 ? selectedIndex : droppedIndex) - 1;
  const nextIndex = selectedIndex >= 0 ? selectedIndex + 1 : droppedIndex;
  const previousSubmissionId = visibleSubmissions[previousIndex]?.submissionId ?? null;
  const nextSubmissionId = visibleSubmissions[nextIndex]?.submissionId ?? null;

  const totalStudents = allRoster.data?.total ?? 0;
  const countsAvailable =
    allRoster.data !== undefined &&
    submittedRoster.data !== undefined &&
    gradedRoster.data !== undefined;
  const summaryFailed =
    allRoster.isError ||
    submittedRoster.isError ||
    gradedRoster.isError ||
    allGradedSubmissions.isError;
  const filters: { value: TeacherSubmissionStateFilter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'NOT_SUBMITTED', label: 'Not submitted' },
    { value: 'SUBMITTED', label: 'To grade' },
    { value: 'GRADED', label: 'Graded' },
  ];

  let rosterContent;
  if (!id || !assignmentId) {
    rosterContent = <Alert>Submission roster not found.</Alert>;
  } else if (roster.isPending) {
    rosterContent = (
      <p role="status" aria-label="Loading submissions" className="p-8 text-center text-sm">
        Loading submissions…
      </p>
    );
  } else if (roster.isError) {
    rosterContent = (
      <RecordError
        resource="Submission roster"
        error={roster.error}
        backTo={PATHS.teacher.deliveryAssignments(id)}
        backLabel="Back to assignments"
        onRetry={() => void roster.refetch()}
      />
    );
  } else if (roster.data.items.length === 0) {
    rosterContent = (
      <div className="px-6 py-12 text-center">
        <p className="text-sm font-semibold">
          {q
            ? 'No students match your search.'
            : filter === 'ALL'
              ? 'No students have submissions or assignment enrollments.'
              : 'No students match this submission status.'}
        </p>
      </div>
    );
  } else {
    rosterContent = (
      <>
        <div className="divide-y divide-gray-200">
          {visibleRows.map((row) => {
            const submittedDate = formatSubmittedDate(row.submittedAt);
            const selected = row.submissionId === submissionId;
            const stateLabel =
              row.state === 'GRADED'
                ? 'Graded'
                : row.state === 'SUBMITTED'
                  ? 'To grade'
                  : 'Not submitted';
            const content = (
              <>
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    selected ? 'bg-coral-100 text-coral-700' : 'bg-indigo-100 text-brand-navy'
                  }`}
                >
                  {initials(row.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-brand-navy">{row.name}</p>
                  {submittedDate ? (
                    <p className="mt-1 text-xs text-gray-600">Submitted {submittedDate}</p>
                  ) : (
                    <p className="mt-1 text-xs text-gray-600">No submission</p>
                  )}
                </div>
                <div className="shrink-0">
                  {row.isLate && (
                    <Badge variant="danger" className="mb-1">
                      Late
                    </Badge>
                  )}
                  {row.state === 'GRADED' && <Badge variant="success">{stateLabel}</Badge>}
                  {row.state === 'SUBMITTED' && <Badge variant="warning">{stateLabel}</Badge>}
                  {row.state === 'NOT_SUBMITTED' && <Badge variant="neutral">{stateLabel}</Badge>}
                  {row.state === 'GRADED' && row.grade && (
                    <p className="mt-1 text-right text-xs font-semibold text-brand-navy">
                      {row.grade.percent}% · {row.grade.letter}
                    </p>
                  )}
                </div>
              </>
            );

            return row.submissionId ? (
              <Link
                key={row.studentId}
                to={PATHS.teacher.teacherSubmissionDetail(id, assignmentId, row.submissionId)}
                className={`flex items-start gap-3 px-4 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 ${
                  selected
                    ? 'border-l-4 border-l-coral-500 bg-coral-50'
                    : 'border-l-4 border-l-transparent'
                }`}
                aria-current={selected ? 'page' : undefined}
              >
                {content}
              </Link>
            ) : (
              <article
                key={row.studentId}
                className="flex items-start gap-3 border-l-4 border-l-transparent px-4 py-3"
              >
                {content}
              </article>
            );
          })}
        </div>
        {roster.data.total > PAGE_SIZE && (
          <Pagination
            page={page}
            limit={PAGE_SIZE}
            total={roster.data.total}
            onPageChange={setPage}
          />
        )}
      </>
    );
  }

  const dueLabel = assignment.data?.dueAt ? formatDueDate(assignment.data.dueAt) : null;

  return (
    <section
      aria-label="Grade submissions"
      className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-gray-200 bg-white"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-5 py-4 lg:px-6">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-brand-navy">Grade submissions</h1>
          <p className="mt-1 truncate text-sm text-gray-600">
            {assignment.data?.title ?? 'Assignment submissions'}
            {dueLabel ? ` · Due ${dueLabel}` : ''}
          </p>
        </div>
        <Link
          to={PATHS.teacher.deliveryAssignment(id, assignmentId)}
          className="inline-flex h-9 shrink-0 items-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-brand-navy hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          Back to assignment
        </Link>
      </header>

      <section
        aria-label="Submission summary"
        className="grid grid-cols-2 divide-x divide-y divide-gray-200 border-b border-gray-200 sm:grid-cols-4 sm:divide-y-0"
      >
        {[
          {
            label: 'Submitted',
            value: countsAvailable ? `${String(submittedCount)} of ${String(totalStudents)}` : '—',
            progress: totalStudents ? (submittedCount / totalStudents) * 100 : 0,
          },
          {
            label: 'To grade',
            value: countsAvailable ? String(toGradeCount) : '—',
            progress: submittedCount ? (toGradeCount / submittedCount) * 100 : 0,
          },
          {
            label: 'Graded',
            value: countsAvailable ? `${String(gradedCount)} of ${String(submittedCount)}` : '—',
            progress: submittedCount ? (gradedCount / submittedCount) * 100 : 0,
          },
          {
            label: 'Class average',
            value: allGradedSubmissions.isPending ? '—' : (classAverage ?? '—'),
            progress: 0,
          },
        ].map((tile) => (
          <div key={tile.label} className="min-w-0 px-5 py-4 lg:px-6">
            <p className="text-xs text-gray-600">{tile.label}</p>
            <p className="mt-1 text-lg font-semibold text-brand-navy">{tile.value}</p>
            {tile.label !== 'Class average' && (
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-teal-500 transition-[width]"
                  style={{ width: `${String(Math.min(100, tile.progress))}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </section>
      {summaryFailed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-3"
        >
          <p className="text-sm text-danger">Some summary counts could not be loaded.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void Promise.all([
                allRoster.refetch(),
                submittedRoster.refetch(),
                gradedRoster.refetch(),
                allGradedSubmissions.refetch(),
              ]);
            }}
          >
            Retry summary
          </Button>
        </div>
      )}

      <div className="grid min-h-128 lg:h-[calc(100dvh-20rem)] lg:min-h-120 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          className="min-h-0 border-b border-gray-200 bg-gray-50/40 lg:overflow-y-auto lg:border-r lg:border-b-0"
          aria-label="Student submissions"
        >
          <div className="border-b border-gray-200 p-4">
            <SearchBox
              value={studentSearch}
              onChange={(value) => {
                setStudentSearch(value);
                setPage(1);
              }}
              maxLength={100}
              placeholder="Search students"
              label="Search students"
              shortcut={false}
              iconPosition="start"
            />
          </div>
          <div className="border-b border-gray-200 px-4 pb-3">
            <div className="-mx-4 overflow-x-auto px-4">
              <ListToolbar
                variant="segmented"
                filters={filters}
                filter={filter}
                onFilterChange={(value) => {
                  setFilter(value);
                  setPage(1);
                }}
                filterLabel="Filter submissions"
                className="[&_button]:px-3 [&_button]:py-1 [&_button]:text-[10px]"
              />
            </div>
          </div>
          {rosterContent}
        </aside>
        <section className="min-h-0 min-w-0 p-0" aria-label="Selected submission">
          {submissionId ? (
            <TeacherSubmissionReviewContent
              key={submissionId}
              submissionId={submissionId}
              position={selectedIndex >= 0 ? selectedIndex + 1 : null}
              total={visibleSubmissions.length}
              previousSubmissionId={previousSubmissionId}
              nextSubmissionId={nextSubmissionId}
            />
          ) : (
            <p className="p-8 text-center text-sm text-gray-600">
              Select a submitted student to review their work.
            </p>
          )}
        </section>
      </div>
      <footer className="border-t border-gray-200 px-5 py-3 text-xs text-gray-600 lg:px-6">
        {countsAvailable
          ? `${String(Math.max(0, totalStudents - submittedCount))} of ${String(totalStudents)} students haven't submitted yet.`
          : summaryFailed
            ? 'Class submission counts are unavailable.'
            : 'Loading class submission counts…'}
      </footer>
    </section>
  );
}
