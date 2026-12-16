import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Pagination } from '@/components/ui/pagination';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { useDeliveryAssignment, useTeacherSubmissions } from '../queries';
import type { TeacherSubmissionStateFilter } from '../model/types';
import { TeacherSubmissionReviewContent } from './TeacherSubmissionDetailPage';

const PAGE_SIZE = 20;

const FILTERS: { value: TeacherSubmissionStateFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'NOT_SUBMITTED', label: 'Not submitted' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'GRADED', label: 'Graded' },
];

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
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
  const assignment = useDeliveryAssignment(id, assignmentId);
  const roster = useTeacherSubmissions(id, assignmentId, {
    page,
    limit: PAGE_SIZE,
    ...(filter === 'ALL' ? {} : { state: filter }),
  });
  const allRoster = useTeacherSubmissions(id, assignmentId, { page: 1, limit: 100 });
  const submittedRoster = useTeacherSubmissions(id, assignmentId, {
    page: 1,
    limit: 100,
    state: 'SUBMITTED',
  });
  const gradedRoster = useTeacherSubmissions(id, assignmentId, {
    page: 1,
    limit: 100,
    state: 'GRADED',
  });

  useEffect(() => {
    if (submissionId || !roster.data) return;
    const firstSubmission = roster.data.items.find((row) => row.submissionId);
    if (firstSubmission?.submissionId) {
      void navigate(
        PATHS.teacher.teacherSubmissionDetail(id, assignmentId, firstSubmission.submissionId),
        { replace: true },
      );
    }
  }, [submissionId, roster.data, navigate, id, assignmentId]);

  const forbidden = roster.error instanceof ApiError && roster.error.status === 403;
  const submittedCount = (submittedRoster.data?.total ?? 0) + (gradedRoster.data?.total ?? 0);
  const toGradeCount =
    submittedRoster.data?.items.filter((row) => row.grade === null).length ??
    submittedRoster.data?.total ??
    0;
  const gradedCount = gradedRoster.data?.total ?? 0;
  const averagePercent =
    gradedRoster.data?.items
      .map((row) => row.grade?.percent)
      .filter((value): value is number => typeof value === 'number') ?? [];
  const classAverage =
    averagePercent.length > 0
      ? (averagePercent.reduce((sum, value) => sum + value, 0) / averagePercent.length).toFixed(1)
      : null;

  const normalizedSearch = studentSearch.trim().toLowerCase();
  const visibleRows = normalizedSearch
    ? (roster.data?.items ?? []).filter((row) =>
        `${row.name} ${row.steamxId}`.toLowerCase().includes(normalizedSearch),
      )
    : (roster.data?.items ?? []);
  const selectedIndex = visibleRows.findIndex((row) => row.submissionId === submissionId);
  const previousSubmissionId =
    selectedIndex > 0 ? (visibleRows[selectedIndex - 1]?.submissionId ?? null) : null;
  const nextSubmissionId =
    selectedIndex >= 0 && selectedIndex < visibleRows.length - 1
      ? (visibleRows[selectedIndex + 1]?.submissionId ?? null)
      : null;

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
    const status = roster.error instanceof ApiError ? roster.error.status : 0;
    rosterContent = (
      <div role="alert" className="space-y-3">
        <Alert>
          {forbidden
            ? "You don't have access to these submissions."
            : status === 404
              ? 'Submission roster not found.'
              : "We couldn't load submissions. Please try again."}
        </Alert>
        {status !== 403 && status !== 404 && (
          <Button variant="secondary" onClick={() => void roster.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else if (roster.data.items.length === 0) {
    rosterContent = (
      <div className="px-6 py-12 text-center">
        <p className="text-sm font-semibold">
          {filter === 'ALL'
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
            const submittedDate = formatDate(row.submittedAt);
            const selected = row.submissionId === submissionId;
            const stateLabel =
              row.state === 'GRADED'
                ? 'Graded'
                : row.state === 'SUBMITTED'
                  ? 'Submitted'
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

  const dueLabel = assignment.data?.dueAt ? formatDate(assignment.data.dueAt) : null;

  return (
    <FormPageLayout
      title="Grade submissions"
      subtitle={
        assignment.data
          ? `${assignment.data.title}${dueLabel ? ` · Due ${dueLabel}` : ''}`
          : 'Assignment submissions'
      }
      backTo={PATHS.teacher.deliveryAssignment(id, assignmentId)}
      backLabel="Assignment"
      className="max-w-7xl"
    >
      <section
        aria-label="Submission summary"
        className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-gray-200 bg-gray-200 sm:grid-cols-4"
      >
        {[
          {
            label: 'Submitted',
            value: String(submittedCount),
            detail: allRoster.data ? `of ${String(allRoster.data.total)}` : '',
          },
          { label: 'To grade', value: String(toGradeCount), detail: '' },
          {
            label: 'Graded',
            value: String(gradedCount),
            detail: gradedCount ? `of ${String(submittedCount)}` : '',
          },
          { label: 'Class average', value: classAverage ? `${classAverage}%` : '—', detail: '' },
        ].map((tile) => (
          <div key={tile.label} className="bg-white p-4">
            <p className="text-xs text-gray-600">{tile.label}</p>
            <p className="mt-1 text-2xl font-semibold text-brand-navy">
              {tile.value}{' '}
              {tile.detail && (
                <span className="text-xs font-normal text-gray-600">{tile.detail}</span>
              )}
            </p>
          </div>
        ))}
      </section>

      <div className="grid gap-0 overflow-hidden rounded-2xl border border-gray-200 bg-white lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside
          className="border-b border-gray-200 lg:border-r lg:border-b-0"
          aria-label="Student submissions"
        >
          <div className="border-b border-gray-200 p-4">
            <SearchBox
              value={studentSearch}
              onChange={setStudentSearch}
              placeholder="Search students"
              label="Search students"
              shortcut={false}
              iconPosition="start"
            />
          </div>
          <div className="border-b border-gray-200 px-4 pb-4">
            <ListToolbar
              variant="segmented"
              filters={FILTERS}
              filter={filter}
              onFilterChange={(value) => {
                setFilter(value);
                setPage(1);
              }}
              filterLabel="Filter submissions"
            />
          </div>
          {rosterContent}
        </aside>
        <section className="min-w-0 p-5" aria-label="Selected submission">
          {submissionId ? (
            <TeacherSubmissionReviewContent
              key={submissionId}
              submissionId={submissionId}
              position={selectedIndex >= 0 ? selectedIndex + 1 : null}
              total={visibleRows.length}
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
    </FormPageLayout>
  );
}
