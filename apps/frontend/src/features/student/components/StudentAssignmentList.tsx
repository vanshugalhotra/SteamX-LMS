/** Assignments in labelled groups: work to do by when it is due, the rest by status. */
import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS } from '@/components/course/course-thumbnails';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { formatDate } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getAssignmentStatus } from '../model/assignment-status';
import type { StudentAssignmentListItem } from '../queries';
import { StudentDueDate } from './StudentDueDate';
import { RobotFinishLine, RobotTrack } from './StudentRobot';

export interface AssignmentListGroup {
  label: string;
  /** Said once for the group, next to its label. */
  note?: string;
  items: StudentAssignmentListItem[];
}

/** Room for the robot's track on the left. */
const trackPaddingClass = 'pl-14 sm:pl-20';

function AssignmentRow({
  item,
  groupLabel,
  onTrack,
  onCall,
}: {
  item: StudentAssignmentListItem;
  groupLabel: string;
  onTrack: boolean;
  /** The student points at this row or moves the keyboard focus to it. */
  onCall: () => void;
}) {
  const status = getAssignmentStatus(item);
  const overdue = status.label === 'Overdue';
  const graded = status.group === 'GRADED';
  // The tab or the group label already says the status of most rows.
  const showBadge = status.label !== groupLabel && status.label !== 'To do';

  return (
    <li
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') onCall();
      }}
      onFocus={onCall}
      className={cn(
        'group relative isolate flex items-start gap-4 px-4 py-4 transition-colors hover:bg-neutral-100 motion-reduce:transition-none sm:px-6 lg:items-center',
        onTrack && trackPaddingClass,
      )}
    >
      {onTrack && (
        <span
          aria-hidden="true"
          data-stop={item.id}
          className={cn(
            'absolute top-10 left-7 h-1 w-7 -translate-y-1/2 sm:left-11 sm:w-9 lg:top-1/2',
            overdue ? 'bg-danger' : 'bg-secondary',
          )}
        />
      )}
      <StudentDueDate dueAt={item.dueAt} overdue={overdue} />
      <div className="grid min-w-0 flex-1 gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:items-center">
        <div className="min-w-0">
          <h2 className="wrap-break-word text-base font-semibold text-heading">
            <Link
              to={PATHS.student.assignment(item.deliveryId, item.id)}
              className={cn(
                stretchedLinkClass,
                'group-hover:underline group-hover:underline-offset-4 focus-visible:after:-outline-offset-2',
              )}
            >
              {item.title}
            </Link>
          </h2>
          <p className="mt-1 flex min-w-0 items-center gap-2 text-sm text-neutral-700">
            <CourseCover thumbnail={item.thumbnail} className="size-6 shrink-0 rounded-sm" />
            <span className="min-w-0 wrap-break-word">
              {[item.courseTitle, item.lessonTitle ?? item.moduleTitle].filter(Boolean).join(' · ')}
            </span>
          </p>
        </div>
        <div className="flex min-w-0 flex-col items-start gap-1 text-sm">
          {showBadge && <Badge variant={status.variant}>{status.label}</Badge>}
          <p
            className={cn(
              'wrap-break-word',
              graded
                ? 'font-heading text-lg font-semibold text-heading'
                : 'font-medium text-neutral-800',
              overdue && 'text-danger-ink',
            )}
          >
            {overdue ? describeDueDate(item.dueAt) : status.line}
          </p>
          {/* The calendar page is hidden from screen readers, and here the line is not about it. */}
          {status.group !== 'TO_DO' && item.dueAt && (
            <p className="text-xs text-neutral-600">Due date: {formatDate(item.dueAt)}</p>
          )}
        </div>
      </div>
      {/* The title link covers the row, so this is only a visual cue. */}
      <span
        aria-hidden="true"
        className={cn(
          'grid size-9 shrink-0 place-items-center self-center rounded-full text-neutral-900 max-sm:hidden',
          COURSE_THUMBNAILS[item.thumbnail].sky,
        )}
      >
        <ArrowRight
          className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5"
          strokeWidth={2}
        />
      </span>
    </li>
  );
}

/** Empty groups are left out. A single group is what the open tab says, so its label is hidden. */
export function StudentAssignmentList({
  groups,
  track = false,
}: {
  groups: AssignmentListGroup[];
  /** Work to do gets a track with a robot that waits at the first assignment. */
  track?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [calledId, setCalledId] = useState<string | null>(null);
  const items = groups.flatMap((group) => group.items);
  // The called assignment can be gone after a filter or a reload.
  const called = items.find(({ id }) => id === calledId);
  const stopId = (called ?? items.at(0))?.id;
  const sendHome = () => {
    setCalledId(null);
  };

  return (
    <div
      ref={listRef}
      onPointerLeave={sendHome}
      onBlur={sendHome}
      className="relative isolate overflow-hidden"
    >
      <ul aria-label="Assignments">
        {groups
          .filter((group) => group.items.length > 0)
          .map((group, index) => {
            const labelId = `assignment-group-${String(index)}`;
            return (
              <li key={group.label} className="border-border not-first:border-t">
                <p
                  id={labelId}
                  className={
                    groups.length === 1
                      ? 'sr-only'
                      : cn(
                          'px-4 pt-5 pb-1 text-sm font-semibold text-heading sm:px-6',
                          track && trackPaddingClass,
                        )
                  }
                >
                  {group.label}
                  {group.note && (
                    <span className="font-normal text-neutral-600"> · {group.note}</span>
                  )}
                </p>
                <ul aria-labelledby={labelId} className="divide-y divide-border">
                  {group.items.map((item) => (
                    <AssignmentRow
                      key={item.id}
                      item={item}
                      groupLabel={group.label}
                      onTrack={track}
                      onCall={() => {
                        setCalledId(item.id);
                      }}
                    />
                  ))}
                </ul>
              </li>
            );
          })}
      </ul>
      {track && stopId && (
        <>
          <RobotFinishLine />
          <RobotTrack listRef={listRef} stopId={stopId} called={called !== undefined} />
        </>
      )}
    </div>
  );
}
