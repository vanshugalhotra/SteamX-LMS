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
  DashboardRowText,
  dashboardTextLinkClass,
} from './DashboardPanel';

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
      title="Students needing attention"
      titleId="teacher-dashboard-attention-title"
      note={total > 0 ? plural(total, 'student') : undefined}
    >
      {items.length === 0 ? (
        <DashboardEmptyState
          title="No students need attention"
          description="Students who fall behind appear here: overdue work, or no lesson completed for 14 days."
        />
      ) : (
        <ul id={listId} className="divide-y divide-gray-200">
          {(expanded ? items : items.slice(0, COLLAPSED_ROWS)).map((item) => (
            <li key={`${item.studentId}-${item.deliveryId}`}>
              <Link
                to={PATHS.teacher.deliveryStudent(item.deliveryId, item.studentId)}
                state={returnState}
                className={dashboardRowClass}
              >
                <AvatarInitial name={item.studentName} colorId={item.studentId} />
                <DashboardRowText
                  title={item.studentName}
                  detail={`${item.deliveryLabel} · ${item.courseTitle}`}
                />{' '}
                <span className="max-w-[45%] shrink-0 text-right text-xs font-medium text-brand-navy">
                  {attentionReasons(item).map((reason) => (
                    <span key={reason} className="block">
                      {reason}{' '}
                    </span>
                  ))}
                </span>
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
            <p className="text-xs text-gray-600">
              {items.length} of {total.toLocaleString()} are listed. The rest appear as these are
              solved.
            </p>
          )}
        </DashboardPanelFooter>
      )}
    </DashboardPanel>
  );
}
