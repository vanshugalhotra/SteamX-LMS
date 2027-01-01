import { useRef, type KeyboardEvent } from 'react';
import { FilePen } from 'lucide-react';
import { Link } from 'react-router';
import { COURSE_THUMBNAILS } from '@/components/course/course-thumbnails';
import { DateTile } from '@/components/DateTile';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { formatDate } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS, withParams } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import { NewAssignmentButtons } from '../../assignments/components/NewAssignmentButtons';
import { useActiveTeacherDeliveries } from '../../deliveries/queries';
import type { TeacherAssignmentItem, TeacherAssignmentsResponse } from '../model/types';
import { useDeliveryThumbnails } from '../use-delivery-thumbnails';
import {
  DashboardEmptyState,
  DashboardPanel,
  DashboardPanelFooter,
  dashboardRowClass,
  dashboardTextLinkClass,
} from './DashboardPanel';
import { RowArrow } from './RowArrow';

/** The first tab is the default. Values are used in the URL. */
const TABS = [
  {
    value: 'soon',
    label: 'Due in 7 days',
    emptyTitle: 'Nothing due in the next 7 days',
    emptyText: 'Published assignments appear here a week before their due date.',
    // My Assignments with the matching filter.
    allView: 'DUE_THIS_WEEK',
  },
  {
    value: 'past',
    label: 'Past due',
    hint: 'Last 14 days, with work still missing.',
    emptyTitle: 'No missing work',
    emptyText: 'Assignments due in the last 14 days appear here while students have not submitted.',
    allView: undefined,
  },
  {
    value: 'drafts',
    label: 'Drafts',
    emptyTitle: 'No drafts',
    emptyText: 'Assignments you have not published yet appear here.',
    allView: 'DRAFT',
  },
] as const;

type AssignmentTab = (typeof TABS)[number]['value'];

interface AssignmentRow {
  id: string;
  deliveryId: string;
  title: string;
  detail: string;
  to: string;
  status: string;
  /** Missing for drafts. */
  submissions?: Pick<TeacherAssignmentItem, 'dueAt' | 'submittedCount' | 'enrolledCount'>;
}

function rowsOf(data: TeacherAssignmentsResponse, tab: AssignmentTab): AssignmentRow[] {
  if (tab === 'drafts') {
    return data.drafts.items.map((item) => ({
      id: item.assignmentId,
      deliveryId: item.deliveryId,
      title: item.title,
      detail: `${item.deliveryLabel} · ${item.courseTitle}`,
      to: PATHS.teacher.deliveryAssignment(item.deliveryId, item.assignmentId),
      status: `Created ${formatDate(item.createdAt)}`,
    }));
  }
  return data[tab === 'past' ? 'overdue' : 'dueSoon'].items.map((item) => ({
    id: item.assignmentId,
    deliveryId: item.deliveryId,
    title: item.title,
    detail: `${item.deliveryLabel} · ${item.courseTitle} · ${describeDueDate(item.dueAt)}`,
    to:
      tab === 'past'
        ? withParams(
            PATHS.teacher.deliveryAssignmentSubmissions(item.deliveryId, item.assignmentId),
            { state: 'NOT_SUBMITTED' },
          )
        : PATHS.teacher.deliveryAssignment(item.deliveryId, item.assignmentId),
    status: `${item.submittedCount.toLocaleString()} of ${item.enrolledCount.toLocaleString()} submitted`,
    submissions: item,
  }));
}

export function TeacherDashboardAssignments({ data }: { data: TeacherAssignmentsResponse }) {
  const [selected, setSelected] = useUrlListParams().option('work', TABS);
  const returnState = useReturnState();
  const deliveries = useActiveTeacherDeliveries().data ?? [];
  const thumbnails = useDeliveryThumbnails();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = TABS.find(({ value }) => value === selected) ?? TABS[0];
  const rows = rowsOf(data, selected);
  const totals: Record<AssignmentTab, number> = {
    soon: data.dueSoon.total,
    past: data.overdue.total,
    drafts: data.drafts.total,
  };

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | undefined;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (index + TABS.length - 1) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === undefined) return;
    event.preventDefault();
    setSelected(TABS[nextIndex].value);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <DashboardPanel
      title="Assignments"
      titleId="teacher-dashboard-assignments-title"
      actions={
        <NewAssignmentButtons
          deliveries={deliveries.filter((delivery) => !isDeliveryBlocked(delivery))}
        />
      }
    >
      <div
        role="tablist"
        aria-label="Assignment categories"
        className="flex flex-wrap gap-1 px-2 pt-3 sm:px-4"
      >
        {TABS.map(({ value, label }, index) => (
          <button
            key={value}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`teacher-dashboard-tab-${value}`}
            type="button"
            role="tab"
            aria-selected={selected === value}
            aria-controls="teacher-dashboard-assignment-panel"
            tabIndex={selected === value ? 0 : -1}
            onClick={() => {
              setSelected(value);
            }}
            onKeyDown={(event) => {
              onTabKeyDown(event, index);
            }}
            className={cn(
              'flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11',
              selected === value
                ? 'bg-secondary text-secondary-foreground'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200',
            )}
          >
            {label}{' '}
            <span className="rounded-full bg-white px-2 text-xs font-semibold text-neutral-900">
              {totals[value].toLocaleString()}
            </span>
          </button>
        ))}
      </div>
      <div
        id="teacher-dashboard-assignment-panel"
        role="tabpanel"
        aria-labelledby={`teacher-dashboard-tab-${selected}`}
        tabIndex={0}
        className="mt-2 min-h-28 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {rows.length === 0 ? (
          <DashboardEmptyState title={tab.emptyTitle} description={tab.emptyText} />
        ) : (
          <>
            {'hint' in tab && <p className="px-4 py-1 text-xs text-neutral-600">{tab.hint}</p>}
            <ul className="divide-y divide-border">
              {rows.map((row) => {
                const { submissions } = row;
                const thumbnail = thumbnails.get(row.deliveryId);
                return (
                  <li key={row.id}>
                    <Link to={row.to} state={returnState} className={dashboardRowClass}>
                      {submissions ? (
                        <DateTile
                          date={new Date(submissions.dueAt)}
                          overdue={selected === 'past'}
                        />
                      ) : (
                        <span className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-dashed border-neutral-300 text-neutral-500">
                          <FilePen className="size-5" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                      )}
                      <span className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-4">
                        <span className="min-w-0 flex-1">
                          <span className="block wrap-anywhere font-semibold text-neutral-900">
                            {row.title}
                          </span>{' '}
                          <span className="block wrap-anywhere text-xs text-neutral-600">
                            {row.detail}
                          </span>
                        </span>{' '}
                        <span className="text-xs text-neutral-700 md:w-48 md:shrink-0">
                          {row.status}
                          {submissions && (
                            <span
                              aria-hidden="true"
                              className="mt-1 block h-1.5 overflow-hidden rounded-full bg-neutral-200"
                            >
                              <span
                                className={cn(
                                  'block h-full rounded-full',
                                  thumbnail ? COURSE_THUMBNAILS[thumbnail].bar : 'bg-neutral-500',
                                )}
                                style={{
                                  width: `${String(
                                    submissions.enrolledCount === 0
                                      ? 0
                                      : Math.min(
                                          100,
                                          (submissions.submittedCount / submissions.enrolledCount) *
                                            100,
                                        ),
                                  )}%`,
                                }}
                              />
                            </span>
                          )}
                        </span>
                      </span>
                      <RowArrow />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      <DashboardPanelFooter>
        <Link
          to={withParams(PATHS.teacher.assignments, { view: tab.allView })}
          className={dashboardTextLinkClass}
        >
          {tab.allView ? `All: ${tab.label.toLowerCase()}` : 'All assignments'}
        </Link>
      </DashboardPanelFooter>
    </DashboardPanel>
  );
}
