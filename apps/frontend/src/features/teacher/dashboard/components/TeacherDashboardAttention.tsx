import { useId, useState } from 'react';
import { Link } from 'react-router';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { calendarDaysBetween } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import type { TeacherStudentAttentionItem, TeacherStudentsAttentionResponse } from '../model/types';
import {
  DashboardEmptyState,
  DashboardPanel,
  DashboardPanelFooter,
  dashboardRowClass,
  dashboardTextLinkClass,
} from './DashboardPanel';
import { RowArrow } from './RowArrow';

const COLLAPSED_ROWS = 5;

/** Not "last activity": it means completing a lesson, or joining the delivery, not signing in. */
function attentionReasons({ overdueCount, lastActivityAt }: TeacherStudentAttentionItem) {
  const reasons: string[] = [];
  if (overdueCount) reasons.push(`${overdueCount.toLocaleString()} overdue`);
  if (lastActivityAt) {
    const days = calendarDaysBetween(new Date(lastActivityAt), new Date());
    reasons.push(`No lesson completed for ${plural(days, 'day')}`);
  }
  return reasons;
}

export function TeacherDashboardAttention({ data }: { data: TeacherStudentsAttentionResponse }) {
  const [expanded, setExpanded] = useState(false);
  const returnState = useReturnState();
  const listId = useId();
  const { items, total } = data;
  const isCutShort = total > items.length;

  return (
    <DashboardPanel
      title="Students to check"
      titleId="teacher-dashboard-attention-title"
      note={total > 0 ? plural(total, 'student') : undefined}
    >
      {items.length === 0 ? (
        <DashboardEmptyState
          title="No students need attention"
          description="Students who fall behind appear here: overdue work, or no lesson completed for 14 days."
        />
      ) : (
        <ul id={listId} className="divide-y divide-border">
          {(expanded ? items : items.slice(0, COLLAPSED_ROWS)).map((item) => (
            <li key={`${item.studentId}-${item.deliveryId}`}>
              <Link
                to={PATHS.teacher.deliveryStudent(item.deliveryId, item.studentId)}
                state={returnState}
                className={dashboardRowClass}
              >
                <AvatarInitial name={item.studentName} colorId={item.studentId} />
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere font-semibold text-neutral-900">
                    {item.studentName}
                  </span>{' '}
                  <span className="block wrap-anywhere text-xs text-neutral-600">
                    {item.deliveryLabel} · {item.courseTitle}
                  </span>{' '}
                  <span className="mt-1 flex flex-wrap gap-1">
                    {attentionReasons(item).map((reason) => (
                      <span
                        key={reason}
                        className="rounded-sm bg-warning-tint px-2 py-1 text-xs font-semibold text-warning-ink"
                      >
                        {reason}{' '}
                      </span>
                    ))}
                  </span>
                </span>
                <RowArrow />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(items.length > COLLAPSED_ROWS || isCutShort) && (
        <DashboardPanelFooter>
          {items.length > COLLAPSED_ROWS && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => {
                setExpanded(!expanded);
              }}
              className={dashboardTextLinkClass}
            >
              {expanded
                ? 'Show fewer'
                : `Show ${isCutShort ? 'first' : 'all'} ${String(items.length)}`}
            </button>
          )}
          {isCutShort && (
            <p className="text-xs text-neutral-600">
              {items.length} of {total.toLocaleString()} are listed. The rest appear as these are
              solved.
            </p>
          )}
        </DashboardPanelFooter>
      )}
    </DashboardPanel>
  );
}
