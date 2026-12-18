import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Clock3 } from 'lucide-react';
import { PATHS } from '@/lib/paths';
import type {
  TeacherAssignmentsResponse,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';
import { DashboardEmptyState, DashboardPanel } from './DashboardPanel';

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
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

function BoundedListNote({
  returned,
  total,
  label,
}: {
  returned: number;
  total: number;
  label: string;
}) {
  if (returned >= total) return null;
  return (
    <p className="border-t border-gray-200 px-5 py-3 text-xs text-gray-600 sm:px-6">
      Showing {returned.toLocaleString()} of {total.toLocaleString()} {label}
    </p>
  );
}

export function TeacherDashboardToGrade({ data }: { data: TeacherToGradeResponse }) {
  const firstSubmission = data.items.at(0);
  return (
    <DashboardPanel
      title="To grade"
      titleId="teacher-dashboard-to-grade-title"
      note={`${data.total.toLocaleString()} ${
        data.total === 1 ? 'submission' : 'submissions'
      } awaiting grading`}
    >
      {data.total === 0 && data.items.length === 0 ? (
        <DashboardEmptyState
          title="Nothing to grade"
          description="Submitted work awaiting grading will appear here."
        />
      ) : data.items.length === 0 ? (
        <p role="status" className="p-5 text-sm text-gray-600">
          No submission details were returned for {data.total.toLocaleString()} reported items.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-gray-200">
            {data.items.map((item) => (
              <li key={item.submissionId}>
                <Link
                  to={PATHS.teacher.teacherSubmissionDetail(
                    item.deliveryId,
                    item.assignmentId,
                    item.submissionId,
                  )}
                  state={{ from: PATHS.teacher.dashboard }}
                  className="group flex min-w-0 items-center gap-3 rounded-sm px-5 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-6"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-100 text-xs font-semibold text-brand-navy"
                  >
                    {initials(item.studentName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block wrap-break-word text-sm font-semibold text-brand-navy">
                      {item.studentName}
                    </span>
                    <span className="block wrap-break-word text-xs text-gray-600">
                      {item.assignmentTitle} · {item.courseTitle}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                    {item.isLate && (
                      <span className="rounded-full bg-coral-100 px-2.5 py-1 text-[11px] font-semibold text-brand-navy">
                        Late
                      </span>
                    )}
                    <span className="text-xs text-gray-600">
                      Submitted {formatTimestamp(item.submittedAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <BoundedListNote returned={data.items.length} total={data.total} label="submissions" />
        </>
      )}
      <div className="border-t border-gray-200 px-5 py-3 sm:px-6">
        <Link
          to={
            firstSubmission
              ? PATHS.teacher.teacherSubmissionDetail(
                  firstSubmission.deliveryId,
                  firstSubmission.assignmentId,
                  firstSubmission.submissionId,
                )
              : PATHS.teacher.assignments
          }
          state={{ from: PATHS.teacher.dashboard }}
          className="inline-flex min-h-9 items-center rounded-lg bg-coral-500 px-4 text-sm font-semibold text-brand-navy outline-none hover:bg-coral-600 focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          {firstSubmission ? 'Start grading' : 'Open assignments'}
          <span aria-hidden="true" className="ml-2">
            →
          </span>
        </Link>
      </div>
    </DashboardPanel>
  );
}

type AssignmentTab = 'dueSoon' | 'overdue' | 'drafts';

const assignmentTabs: { id: AssignmentTab; label: string }[] = [
  { id: 'dueSoon', label: 'Due soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'drafts', label: 'Drafts' },
];

export function TeacherDashboardAssignments({ data }: { data: TeacherAssignmentsResponse }) {
  const [selectedTab, setSelectedTab] = useState<AssignmentTab>('dueSoon');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = data[selectedTab];
  const rows =
    selectedTab === 'drafts'
      ? data.drafts.items.map((item) => (
          <li key={item.assignmentId}>
            <Link
              to={PATHS.teacher.deliveryAssignment(item.deliveryId, item.assignmentId)}
              state={{ from: PATHS.teacher.dashboard }}
              className="flex min-w-0 items-center gap-3 px-5 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-6"
            >
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word text-sm font-semibold text-brand-navy">
                  {item.title}
                </span>
                <span className="block wrap-break-word text-xs text-gray-600">
                  {item.courseTitle} · {item.deliveryLabel} · Created{' '}
                  {formatTimestamp(item.createdAt)}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-yellow-100 px-2.5 py-1 text-[11px] font-semibold text-brand-navy">
                Draft
              </span>
            </Link>
          </li>
        ))
      : data[selectedTab].items.map((item) => (
          <li key={item.assignmentId}>
            <Link
              to={PATHS.teacher.deliveryAssignment(item.deliveryId, item.assignmentId)}
              state={{ from: PATHS.teacher.dashboard }}
              className="flex min-w-0 items-center gap-3 px-5 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-6"
            >
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word text-sm font-semibold text-brand-navy">
                  {item.title}
                </span>
                <span className="block wrap-break-word text-xs text-gray-600">
                  {item.courseTitle} · {item.deliveryLabel} · Due {formatTimestamp(item.dueAt)}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-teal-100 px-2.5 py-1 text-[11px] font-semibold text-brand-navy">
                {item.submittedCount.toLocaleString()} of {item.enrolledCount.toLocaleString()}{' '}
                submitted
              </span>
            </Link>
          </li>
        ));

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | undefined;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % assignmentTabs.length;
    if (event.key === 'ArrowLeft')
      nextIndex = (index + assignmentTabs.length - 1) % assignmentTabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = assignmentTabs.length - 1;
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextTab = assignmentTabs[nextIndex];
    setSelectedTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  const emptyDescription: Record<AssignmentTab, string> = {
    dueSoon: 'No published assignments are due within the next seven days.',
    overdue: 'No overdue assignments with outstanding submissions were reported.',
    drafts: 'No draft assignments were reported.',
  };

  return (
    <DashboardPanel
      title="Assignments"
      titleId="teacher-dashboard-assignments-title"
      note="Due soon, overdue, and draft work"
    >
      <div
        role="tablist"
        aria-label="Assignment categories"
        className="mx-5 mt-4 flex w-fit max-w-[calc(100%-2.5rem)] flex-wrap gap-1 rounded-full bg-gray-100 p-1 sm:mx-6"
      >
        {assignmentTabs.map(({ id, label }, index) => (
          <button
            key={id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`teacher-dashboard-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selectedTab === id}
            aria-controls="teacher-dashboard-assignment-panel"
            aria-label={`${label}: ${data[id].total.toLocaleString()} ${
              data[id].total === 1 ? 'assignment' : 'assignments'
            }`}
            tabIndex={selectedTab === id ? 0 : -1}
            onClick={() => {
              setSelectedTab(id);
            }}
            onKeyDown={(event) => {
              onTabKeyDown(event, index);
            }}
            className={`rounded-full px-3 py-2 text-xs outline-none focus-visible:ring-4 focus-visible:ring-ring/40 ${
              selectedTab === id
                ? 'bg-white font-semibold text-brand-navy shadow-sm'
                : 'text-gray-600 hover:text-brand-navy'
            }`}
          >
            {label}
            <span className="ml-1.5 rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold">
              {data[id].total.toLocaleString()}
            </span>
          </button>
        ))}
      </div>
      <div
        id="teacher-dashboard-assignment-panel"
        role="tabpanel"
        aria-labelledby={`teacher-dashboard-tab-${selectedTab}`}
        tabIndex={0}
        className="mt-2 min-h-28 outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40"
      >
        {tab.total === 0 && tab.items.length === 0 ? (
          <DashboardEmptyState
            title={
              selectedTab === 'dueSoon'
                ? 'No upcoming assignments'
                : selectedTab === 'overdue'
                  ? 'No overdue assignments'
                  : 'No draft assignments'
            }
            description={emptyDescription[selectedTab]}
          />
        ) : tab.items.length === 0 ? (
          <p role="status" className="p-5 text-sm text-gray-600">
            No assignment details were returned for {tab.total.toLocaleString()} reported items.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-gray-200">{rows}</ul>
            <BoundedListNote returned={tab.items.length} total={tab.total} label="assignments" />
          </>
        )}
      </div>
      <div className="border-t border-gray-200 px-5 py-3 sm:px-6">
        <Link
          to={PATHS.teacher.assignments}
          className="inline-flex min-h-9 items-center text-sm font-semibold text-brand-navy underline decoration-teal-500 decoration-2 underline-offset-4 outline-none hover:text-brand-coral focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          Open assignments
          <span aria-hidden="true" className="ml-2">
            →
          </span>
        </Link>
      </div>
    </DashboardPanel>
  );
}

export function TeacherDashboardAttention({ data }: { data: TeacherStudentsAttentionResponse }) {
  return (
    <DashboardPanel
      title="Students needing attention"
      titleId="teacher-dashboard-attention-title"
      note={
        data.total === 0
          ? 'Everyone is on track'
          : `${data.total.toLocaleString()} ${data.total === 1 ? 'student' : 'students'} reported`
      }
    >
      {data.total === 0 && data.items.length === 0 ? (
        <DashboardEmptyState
          title="No students currently need attention"
          description="Students with server-reported inactivity or overdue work will appear here."
        />
      ) : data.items.length === 0 ? (
        <p role="status" className="p-5 text-sm text-gray-600">
          No student details were returned for {data.total.toLocaleString()} reported items.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-gray-200">
            {data.items.map((item) => {
              const overdue = item.reason === 'OVERDUE_NOT_SUBMITTED';
              const detail = overdue
                ? item.overdueCount === null
                  ? 'Overdue work not submitted'
                  : `${item.overdueCount.toLocaleString()} overdue ${
                      item.overdueCount === 1 ? 'assignment' : 'assignments'
                    } not submitted`
                : item.lastActivityAt
                  ? `Last activity ${formatTimestamp(item.lastActivityAt)}`
                  : 'Inactive';
              return (
                <li key={`${item.studentId}-${item.deliveryId}`}>
                  <Link
                    to={PATHS.teacher.delivery(item.deliveryId)}
                    className="flex min-w-0 items-center gap-3 px-5 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-6"
                  >
                    <span
                      aria-hidden="true"
                      className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-brand-navy ${
                        overdue ? 'bg-coral-100' : 'bg-yellow-100'
                      }`}
                    >
                      {initials(item.studentName)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-break-word text-sm font-semibold text-brand-navy">
                        {item.studentName}
                      </span>
                      <span className="block wrap-break-word text-xs text-gray-600">
                        {item.courseTitle} · {item.deliveryLabel}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-brand-navy ${
                          overdue ? 'bg-coral-100' : 'bg-yellow-100'
                        }`}
                      >
                        {overdue ? (
                          <AlertTriangle className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Clock3 className="size-3.5" aria-hidden="true" />
                        )}
                        {overdue ? 'Overdue work' : 'Inactive'}
                      </span>
                      <span className="text-xs text-gray-600">{detail}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <BoundedListNote returned={data.items.length} total={data.total} label="students" />
        </>
      )}
    </DashboardPanel>
  );
}
