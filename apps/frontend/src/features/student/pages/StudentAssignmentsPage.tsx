import { PageTips } from '@/components/ui/page-tips';
import { ClipboardList } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { isDueWithinWeek } from '@/lib/due-date';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import {
  StudentAssignmentList,
  type AssignmentListGroup,
} from '../components/StudentAssignmentList';
import { RobotAllDone } from '../components/StudentRobot';
import { getAssignmentStatus, type AssignmentGroup } from '../model/assignment-status';
import { ACCESS_ENDED_MESSAGE } from '../model/course-problem';
import { useStudentAssignmentList, type StudentAssignmentListItem } from '../queries';
import { loadingClass, pageClass, pageTitleClass } from '../components/student-styles';

/** `active` is also the band under the tabs. The colours mean the same as on the course cards. */
const TABS = [
  {
    value: 'TO_DO',
    label: 'To do',
    empty: 'All done!',
    active: 'bg-yellow-500',
    idle: 'bg-yellow-100 hover:bg-yellow-200',
  },
  {
    value: 'SUBMITTED',
    label: 'Submitted',
    empty: 'Nothing waiting for a grade',
    active: 'bg-coral-500',
    idle: 'bg-coral-100 hover:bg-coral-200',
  },
  {
    value: 'GRADED',
    label: 'Graded',
    empty: 'No grades yet',
    active: 'bg-teal-500',
    idle: 'bg-teal-100 hover:bg-teal-200',
  },
  {
    value: 'ALL',
    label: 'All',
    empty: 'No assignments yet',
    active: 'bg-neutral-300',
    idle: 'bg-neutral-100 hover:bg-neutral-200',
  },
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

/** Work to do, split by when it is due. Keeps the order of `items`. */
function groupByDueDate(items: StudentAssignmentListItem[]): AssignmentListGroup[] {
  const labelOf = (item: StudentAssignmentListItem) => {
    if (getAssignmentStatus(item).label === 'Overdue') return 'Overdue';
    if (!item.dueAt) return 'No due date';
    // A date that passed since the list loaded is not "Later".
    return isDueWithinWeek(item.dueAt) || new Date(item.dueAt) < new Date()
      ? 'Next 7 days'
      : 'Later';
  };
  return ['Overdue', 'Next 7 days', 'Later', 'No due date'].map((label) => ({
    label,
    items: items.filter((item) => labelOf(item) === label),
  }));
}

/** The sentence on the coloured band. */
function describeTab(tab: (typeof TABS)[number]['value'], groups: AssignmentListGroup[]) {
  if (tab === 'SUBMITTED') return 'Handed in. The grade comes later.';
  if (tab === 'GRADED') return 'Open an assignment to see how it was graded.';
  if (tab === 'ALL') return 'Everything from your courses.';
  const countOf = (label: string) =>
    groups.find((group) => group.label === label)?.items.length ?? 0;
  const overdue = countOf('Overdue');
  const soon = countOf('Next 7 days');
  if (overdue === 0 && soon === 0) return 'Nothing due in the next 7 days.';
  return [
    overdue > 0 && `${String(overdue)} overdue`,
    soon > 0 && `${String(soon)} due in the next 7 days`,
  ]
    .filter(Boolean)
    .join(', ');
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
  const activeTab = TABS.find(({ value }) => value === tab) ?? TABS[0];
  const shownGroups =
    tab === 'TO_DO'
      ? groupByDueDate(groups[0].items)
      : groups
          .filter(({ group }) => tab === 'ALL' || group === tab)
          .map(({ group, items: groupItems }) => ({
            label: TABS.find(({ value }) => value === group)?.label ?? '',
            items: groupItems,
          }));
  const hasItems = shownGroups.some((group) => group.items.length > 0);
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
      <div role="status" aria-label="Loading assignments" className="grid gap-3 p-4 sm:p-6">
        {[0, 1, 2].map((item) => (
          <div key={item} className={`${loadingClass} h-20`} />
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
            className="m-4 sm:m-6"
          />
        ))}
        {hasItems ? (
          <StudentAssignmentList groups={shownGroups} track={tab === 'TO_DO'} />
        ) : (
          hasCounts &&
          activeCourses.length > 0 &&
          (tab === 'TO_DO' ? (
            <RobotAllDone title={activeTab.empty} />
          ) : (
            <EmptyState icon={ClipboardList} title={activeTab.empty} className="border-0" />
          ))
        )}
      </>
    );
  }

  return (
    <section className={pageClass} aria-labelledby="student-assignments-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h1 id="student-assignments-title" tabIndex={-1} className={pageTitleClass}>
            Assignments
          </h1>
          <PageTips tips={TIPS} />
        </div>
        {activeCourses.length > 1 && (
          <Select
            aria-label="Course"
            value={chosen}
            onChange={(event) => {
              setCourseId(event.target.value);
            }}
            className="max-w-full max-sm:w-full"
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
      {endedCourses.length > 0 && (
        <Alert variant="info" title={endedCourses.map(({ course }) => course.title).join(', ')}>
          {ACCESS_ENDED_MESSAGE}
        </Alert>
      )}
      {activeCourses.length > 0 ? (
        <div>
          {/* Divider tabs of a school binder: the open one is taller and runs into the band. */}
          <nav
            aria-label="Assignment status"
            className="grid grid-cols-4 items-end gap-1 sm:flex sm:gap-1.5 sm:pl-4"
          >
            {TABS.map(({ value, label, active, idle }) => (
              <button
                key={value}
                type="button"
                aria-pressed={tab === value}
                onClick={() => {
                  setTab(value);
                }}
                className={cn(
                  'flex min-w-0 items-center justify-center rounded-t-lg px-1 text-sm text-neutral-900 outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-neutral-900 max-sm:flex-col-reverse max-[22.5rem]:text-xs sm:gap-2 sm:px-5',
                  tab === value
                    ? cn('min-h-14 font-semibold max-sm:min-h-16', active)
                    : cn('min-h-11 font-medium max-sm:min-h-14', idle),
                )}
              >
                {label}{' '}
                {hasCounts && <span className="text-base font-semibold">{countFor(value)}</span>}
              </button>
            ))}
          </nav>
          <div className="overflow-hidden rounded-lg border border-t-0 border-border bg-white max-sm:rounded-t-none">
            <div
              className={cn(
                'px-4 text-sm font-medium text-neutral-900 sm:px-6',
                // A thin strip when there is nothing to say; full height while that is not known yet.
                isPending || (hasCounts && hasItems) ? 'min-h-12 py-3.5' : 'h-3',
                activeTab.active,
              )}
            >
              {hasCounts && hasItems && <p>{describeTab(tab, shownGroups)}</p>}
            </div>
            {content}
          </div>
        </div>
      ) : (
        content
      )}
    </section>
  );
}
