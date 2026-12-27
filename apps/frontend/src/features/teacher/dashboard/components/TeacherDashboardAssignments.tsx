import { useRef, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { formatDate } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS, withParams } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { NewAssignmentButtons } from '../../assignments/components/NewAssignmentButtons';
import { useActiveTeacherDeliveries } from '../../deliveries/queries';
import type { TeacherAssignmentsResponse } from '../model/types';
import {
  DashboardEmptyState,
  DashboardPanel,
  DashboardPanelFooter,
  dashboardRowClass,
  DashboardRowText,
  dashboardTextLinkClass,
} from './DashboardPanel';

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
  title: string;
  detail: string;
  to: string;
  status: string;
}

function rowsOf(data: TeacherAssignmentsResponse, tab: AssignmentTab): AssignmentRow[] {
  if (tab === 'drafts') {
    return data.drafts.items.map((item) => ({
      id: item.assignmentId,
      title: item.title,
      detail: `${item.deliveryLabel} · ${item.courseTitle}`,
      to: PATHS.teacher.deliveryAssignment(item.deliveryId, item.assignmentId),
      status: `Created ${formatDate(item.createdAt)}`,
    }));
  }
  return data[tab === 'past' ? 'overdue' : 'dueSoon'].items.map((item) => ({
    id: item.assignmentId,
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
  }));
}

export function TeacherDashboardAssignments({ data }: { data: TeacherAssignmentsResponse }) {
  const [selected, setSelected] = useUrlListParams().option('work', TABS);
  const returnState = useReturnState();
  const deliveries = useActiveTeacherDeliveries().data ?? [];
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
        className="mx-5 mt-4 flex w-fit max-w-[calc(100%-2.5rem)] flex-wrap gap-1 rounded-full bg-gray-100 p-1 sm:mx-6"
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
            className={`rounded-full px-3 py-2 text-xs outline-none focus-visible:ring-4 focus-visible:ring-ring/40 ${
              selected === value
                ? 'bg-white font-semibold text-brand-navy shadow-sm'
                : 'text-gray-600 hover:text-brand-navy'
            }`}
          >
            {label}{' '}
            <span className="ml-1 rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold">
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
        className="mt-2 min-h-28 outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40"
      >
        {rows.length === 0 ? (
          <DashboardEmptyState title={tab.emptyTitle} description={tab.emptyText} />
        ) : (
          <>
            {'hint' in tab && <p className="px-5 pt-1 text-xs text-gray-600 sm:px-6">{tab.hint}</p>}
            <ul className="divide-y divide-gray-200">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link to={row.to} state={returnState} className={dashboardRowClass}>
                    <DashboardRowText title={row.title} detail={row.detail} />{' '}
                    <span className="shrink-0 text-xs font-medium text-brand-navy">
                      {row.status}
                    </span>
                  </Link>
                </li>
              ))}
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
