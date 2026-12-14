import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import type { StudentAssignmentStatusFilter } from '../model/types';
import { useStudentAssignmentList } from '../queries';
import { StudentAssignmentList } from '../components/StudentAssignmentList';

const tabs: { value: StudentAssignmentStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'TO_DO', label: 'To do' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'GRADED', label: 'Graded' },
  { value: 'CLOSED', label: 'Closed' },
];

function isApiStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

export function StudentAssignmentsPage() {
  const [status, setStatus] = useState<StudentAssignmentStatusFilter>('ALL');
  const assignmentsQuery = useStudentAssignmentList(status);
  const data = assignmentsQuery.data;
  const counts = data?.counts;

  const countFor = (tab: StudentAssignmentStatusFilter) => {
    if (!counts) return 0;
    if (tab === 'ALL') return counts.all;
    if (tab === 'TO_DO') return counts.todo;
    if (tab === 'SUBMITTED') return counts.submitted;
    if (tab === 'GRADED') return counts.graded;
    return counts.closed;
  };

  if (isApiStatus(assignmentsQuery.error, 403)) {
    return (
      <section className="space-y-4" aria-labelledby="student-assignments-title">
        <header>
          <h1 id="student-assignments-title" tabIndex={-1} className="text-[22px] font-semibold">
            Assignments
          </h1>
        </header>
        <Alert>
          <span className="inline-flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            Assignment access is unavailable. Your course subscription may be inactive or expired.
          </span>
        </Alert>
        <Button
          variant="secondary"
          onClick={() => {
            void assignmentsQuery.refetch();
          }}
        >
          Try again
        </Button>
      </section>
    );
  }

  if (isApiStatus(assignmentsQuery.error, 404)) {
    return (
      <section className="space-y-4" aria-labelledby="student-assignments-title">
        <header>
          <h1 id="student-assignments-title" tabIndex={-1} className="text-[22px] font-semibold">
            Assignments
          </h1>
        </header>
        <Alert>These assignments or the delivery are no longer available.</Alert>
        <Button variant="secondary" onClick={() => void assignmentsQuery.refetch()}>
          Try again
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-5" aria-labelledby="student-assignments-title">
      <header>
        <h1
          id="student-assignments-title"
          tabIndex={-1}
          className="text-[22px] font-semibold sm:text-2xl"
        >
          Assignments
        </h1>
        <p className="mt-1 text-sm text-gray-600">Your assignments</p>
      </header>
      {data?.inactive.length ? (
        <Alert>
          <span className="inline-flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            One or more course subscriptions are inactive. Assignments for those courses are hidden.
          </span>
        </Alert>
      ) : null}
      <nav aria-label="Assignment status filters" className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={status === tab.value}
            onClick={() => {
              setStatus(tab.value);
            }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring/40 ${
              status === tab.value
                ? 'bg-brand-navy text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            {tab.label}{' '}
            <Badge
              variant={status === tab.value ? 'success' : 'neutral'}
              className={status === tab.value ? 'ml-1 bg-teal-100 text-brand-navy' : 'ml-1'}
            >
              {assignmentsQuery.isPending ? '-' : countFor(tab.value)}
            </Badge>
          </button>
        ))}
      </nav>
      {assignmentsQuery.isError ? (
        <div className="space-y-3">
          <Alert>
            {`We couldn't load assignments. ${getErrorMessage(assignmentsQuery.error)}`}
          </Alert>
          <Button variant="secondary" onClick={() => void assignmentsQuery.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <StudentAssignmentList
          items={data?.items}
          isPending={assignmentsQuery.isPending}
          isError={false}
          onRetry={() => void assignmentsQuery.refetch()}
        />
      )}
    </section>
  );
}
