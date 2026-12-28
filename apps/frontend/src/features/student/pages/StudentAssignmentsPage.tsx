import { PageTips } from '@/components/ui/page-tips';
import { ClipboardList } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { StudentAssignmentList } from '../components/StudentAssignmentList';
import { getAssignmentStatus, type AssignmentGroup } from '../model/assignment-status';
import { ACCESS_ENDED_MESSAGE } from '../model/course-problem';
import { useStudentAssignmentList, type StudentAssignmentListItem } from '../queries';
import { loadingClass, pageClass, pageTitleClass } from '../components/student-styles';

const TABS = [
  { value: 'TO_DO', label: 'To do', empty: 'All done!' },
  { value: 'SUBMITTED', label: 'Submitted', empty: 'Nothing waiting for a grade' },
  { value: 'GRADED', label: 'Graded', empty: 'No grades yet' },
  { value: 'ALL', label: 'All', empty: 'No assignments yet' },
] as const;

const GROUP_ORDER: AssignmentGroup[] = ['TO_DO', 'SUBMITTED', 'GRADED'];

const timeOf = (date: string | null, missing: number) =>
  date ? new Date(date).getTime() : missing;

/** Work to do comes by due date; finished work shows the latest first. */
function sortGroup(items: StudentAssignmentListItem[], group: AssignmentGroup) {
  return items.toSorted((a, b) =>
    group === 'TO_DO'
      ? // Comparing two missing dates must give 0, not Infinity - Infinity.
        timeOf(a.dueAt, Number.MAX_SAFE_INTEGER) - timeOf(b.dueAt, Number.MAX_SAFE_INTEGER)
      : timeOf(b.submittedAt, 0) - timeOf(a.submittedAt, 0),
  );
}

const TIPS = [
  'Submit before you close the tab. Files you chose are not kept until you submit.',
  'You usually get one try. Each assignment says if you can resubmit.',
  'You can still submit after the due date, but your work is marked late.',
  'Joined the class late? Ask your teacher which older work to do.',
];

export function StudentAssignmentsPage() {
  const list = useUrlListParams();
  const [tab, setTab] = list.option('status', TABS);
  const [courseId, setCourseId] = list.id('course');
  const { courses, items, failed, isPending } = useStudentAssignmentList();

  const activeCourses = (courses.data ?? []).filter((course) => course.subscriptionActive);
  const endedCourses = (courses.data ?? []).filter((course) => !course.subscriptionActive);
  // An old link can name a course the student has left; that shows all courses.
  const chosen = activeCourses.some(({ deliveryId }) => deliveryId === courseId) ? courseId : '';
  const inCourse = ({ deliveryId }: { deliveryId: string }) => !chosen || deliveryId === chosen;

  const shownItems = items.filter(inCourse);
  const shownFailed = failed.filter(({ course }) => inCourse(course));
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: sortGroup(
      shownItems.filter((item) => getAssignmentStatus(item).group === group),
      group,
    ),
  }));
  const visibleItems = groups
    .filter(({ group }) => tab === 'ALL' || group === tab)
    .flatMap((group) => group.items);
  const hasCounts = !isPending && shownFailed.length === 0;
  const countFor = (value: (typeof TABS)[number]['value']) =>
    value === 'ALL' ? shownItems.length : groups.find(({ group }) => group === value)?.items.length;

  let content;
  if (courses.isError && !courses.data) {
    content = (
      <ErrorState
        error={courses.error}
        context="We couldn't load your assignments."
        onRetry={() => void courses.refetch()}
      />
    );
  } else if (isPending) {
    content = (
      <div role="status" aria-label="Loading assignments" className="grid gap-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className={`${loadingClass} h-36`} />
        ))}
      </div>
    );
  } else if (courses.data?.length === 0) {
    content = (
      <EmptyState
        icon={ClipboardList}
        title="You're not in any course yet"
        description="Ask your teacher to add you."
      />
    );
  } else {
    content = (
      <>
        {shownFailed.map(({ course, error, refetch }) => (
          <ErrorState
            key={course.deliveryId}
            error={error}
            context={`Couldn't load ${course.course.title}.`}
            overrides={{ SUBSCRIPTION_EXPIRED: ACCESS_ENDED_MESSAGE }}
            onRetry={() => void refetch()}
          />
        ))}
        {visibleItems.length > 0 ? (
          <StudentAssignmentList items={visibleItems} />
        ) : (
          hasCounts &&
          activeCourses.length > 0 && (
            <EmptyState
              icon={ClipboardList}
              title={TABS.find(({ value }) => value === tab)?.empty ?? ''}
            />
          )
        )}
      </>
    );
  }

  return (
    <section className={pageClass} aria-labelledby="student-assignments-title">
      <div className="flex items-center gap-1">
        <h1 id="student-assignments-title" tabIndex={-1} className={pageTitleClass}>
          Assignments
        </h1>
        <PageTips tips={TIPS} />
      </div>
      {endedCourses.length > 0 && (
        <Alert variant="info" title={endedCourses.map(({ course }) => course.title).join(', ')}>
          {ACCESS_ENDED_MESSAGE}
        </Alert>
      )}
      {activeCourses.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Assignment status"
            className="-m-1 flex max-w-[calc(100%+--spacing(2))] gap-2 overflow-x-auto p-1"
          >
            {TABS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={tab === value}
                onClick={() => {
                  setTab(value);
                }}
                className={`min-h-11 shrink-0 rounded-lg px-4 py-2 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring/40 ${
                  tab === value
                    ? 'border border-primary bg-primary-tint text-primary-dark'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {label}{' '}
                {hasCounts && (
                  <Badge className={tab === value ? 'ml-2 bg-white text-primary-dark' : 'ml-2'}>
                    {countFor(value)}
                  </Badge>
                )}
              </button>
            ))}
          </nav>
          {activeCourses.length > 1 && (
            <Select
              aria-label="Course"
              value={chosen}
              onChange={(event) => {
                setCourseId(event.target.value);
              }}
              className="max-w-full"
            >
              <option value="">All courses</option>
              {activeCourses.map(({ deliveryId, course, label }) => (
                <option key={deliveryId} value={deliveryId}>
                  {course.title} · {label}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
      {content}
    </section>
  );
}
