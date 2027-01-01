import { Skeleton } from '@/components/ui/skeleton';
import { ClipboardList } from 'lucide-react';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { isDueWithinWeek } from '@/lib/due-date';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import {
  StudentAssignmentList,
  type AssignmentListGroup,
} from '../components/StudentAssignmentList';
import { StudentCourseFilter } from '../components/StudentCourseFilter';
import { StudentEndedCourses } from '../components/StudentEndedCourses';
import { StudentPageBanner } from '../components/StudentPageBanner';
import { RobotAllDone } from '../components/StudentRobot';
import { getAssignmentStatus, type AssignmentGroup } from '../model/assignment-status';
import { ACCESS_ENDED_MESSAGE } from '../model/course-problem';
import { useStudentAssignmentList, type StudentAssignmentListItem } from '../queries';
import { pageClass } from '../components/student-styles';
import { usePageTitle } from '@/lib/use-page-title';

const TABS = [
  { value: 'TO_DO', label: 'To do', empty: 'All done!', icon: 'assignments', tone: undefined },
  {
    value: 'SUBMITTED',
    label: 'Submitted',
    empty: 'Nothing waiting for a grade',
    icon: 'deliveries',
    tone: undefined,
  },
  { value: 'GRADED', label: 'Graded', empty: 'No grades yet', icon: 'grades', tone: undefined },
  {
    value: 'ALL',
    label: 'All',
    empty: 'No assignments yet',
    icon: 'dashboard',
    tone: 'fill-neutral-300',
  },
] as const satisfies {
  value: string;
  label: string;
  empty: string;
  icon: IconName;
  tone: string | undefined;
}[];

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
    note: label === 'Overdue' ? 'You can still submit. It will be marked late.' : undefined,
    items: items.filter((item) => labelOf(item) === label),
  }));
}

/** The sentence in the banner, about the work to do. */
function describeToDo(items: StudentAssignmentListItem[]) {
  if (items.length === 0) return 'All done. Nothing to hand in right now.';
  const groups = groupByDueDate(items);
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
  usePageTitle('Assignments');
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
          <Skeleton key={item} className="h-20" />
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
            <EmptyState icon={ClipboardList} title={activeTab.empty} compact />
          ))
        )}
      </>
    );
  }

  const endedTitles = endedCourses.map(({ course }) => course.title).join(', ');

  return (
    <section className={pageClass} aria-labelledby="student-assignments-title">
      <StudentPageBanner
        scene="assignments"
        titleId="student-assignments-title"
        title="Assignments"
        tips={TIPS}
      >
        {hasCounts && activeCourses.length > 0 && describeToDo(groups[0].items)}
      </StudentPageBanner>
      {activeCourses.length > 0 ? (
        <>
          <div className="space-y-4">
            <nav aria-label="Assignment status" className="grid grid-cols-4 gap-2 sm:gap-3">
              {TABS.map(({ value, label, icon, tone }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={tab === value}
                  onClick={() => {
                    setTab(value);
                  }}
                  className={cn(
                    'group flex min-w-0 items-center gap-3 rounded-lg border px-1 py-2 text-neutral-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none max-sm:flex-col max-sm:gap-0 sm:px-4 sm:py-3',
                    tab === value
                      ? 'border-primary bg-primary-tint'
                      : 'border-border bg-white hover:bg-neutral-100',
                  )}
                >
                  <PortalIcon name={icon} tone={tone} className="sm:size-10 sm:[&>svg]:size-8" />
                  <span className="flex min-w-0 flex-col-reverse items-center sm:items-start">
                    <span className="text-xs sm:text-sm">{label}</span>{' '}
                    {/* Keeps its height while loading, so the tabs do not jump. */}
                    <span className="min-h-7 font-heading text-lg leading-7 font-semibold">
                      {hasCounts && countFor(value)}
                    </span>
                  </span>
                </button>
              ))}
            </nav>
            {activeCourses.length > 1 && (
              <StudentCourseFilter
                courses={activeCourses}
                selectedId={chosen}
                withAll
                onSelect={setCourseId}
              />
            )}
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-white">{content}</div>
          <StudentEndedCourses courses={endedCourses} />
        </>
      ) : (
        <>
          {endedCourses.length > 0 && (
            <Alert variant="info" title={endedTitles}>
              {ACCESS_ENDED_MESSAGE}
            </Alert>
          )}
          {content}
        </>
      )}
    </section>
  );
}
