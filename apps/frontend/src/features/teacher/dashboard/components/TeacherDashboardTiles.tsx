/** The four numbers at the top. Each one leads to the list behind it. */
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { CalendarClock, Check, ClipboardCheck, FilePen, UsersRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { PATHS, withParams } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type {
  TeacherAssignmentsResponse,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';

const tileClass =
  'flex h-full w-full flex-col rounded-lg border border-border p-4 text-left text-neutral-900 transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none';

interface Figure {
  value: number;
  /** One short line about the number. */
  detail: string;
}

function TileContent({
  label,
  icon,
  figure,
  failed,
}: {
  label: string;
  icon: LucideIcon;
  /** Undefined while loading, or when loading failed. */
  figure: Figure | undefined;
  failed: boolean;
}) {
  const Icon = figure?.value === 0 ? Check : icon;
  let value: ReactNode = figure?.value.toLocaleString();
  if (!figure) value = failed ? '–' : <Skeleton className="h-8 w-10 bg-white" />;

  return (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-2xl font-semibold">{value}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </span>{' '}
      <span className="mt-2 text-sm font-semibold">{label}</span>{' '}
      <span className="text-xs text-neutral-800">
        {figure ? figure.detail : failed ? "Couldn't load" : 'Loading'}
      </span>
    </>
  );
}

/** A zero is calm: white, with a tick. */
const tone = (figure: Figure | undefined, colour: string) =>
  cn(tileClass, figure?.value === 0 ? 'bg-white' : colour);

function showPanel(titleId: string) {
  // Focus also scrolls. It moves the keyboard to where the reader now looks.
  document.getElementById(titleId)?.focus();
}

export function TeacherDashboardTiles({
  toGrade,
  assignments,
  attention,
}: {
  toGrade: UseQueryResult<TeacherToGradeResponse>;
  assignments: UseQueryResult<TeacherAssignmentsResponse>;
  attention: UseQueryResult<TeacherStudentsAttentionResponse>;
}) {
  const work = assignments.data;
  const grading: Figure | undefined = toGrade.data && {
    value: toGrade.data.total,
    // The API lists at most 10 assignments, so don't count them.
    detail: toGrade.data.total === 0 ? 'All done' : 'Waiting for you',
  };
  const students: Figure | undefined = attention.data && {
    value: attention.data.total,
    detail: attention.data.total === 0 ? 'All on track' : 'Fallen behind',
  };
  const dueSoon: Figure | undefined = work && {
    value: work.dueSoon.total,
    detail:
      work.overdue.total === 0
        ? 'Nothing past due'
        : `${work.overdue.total.toLocaleString()} past due`,
  };
  const drafts: Figure | undefined = work && {
    value: work.drafts.total,
    detail: work.drafts.total === 0 ? 'None waiting' : 'Not published yet',
  };

  const toAssignments = (view: string) => withParams(PATHS.teacher.assignments, { view });

  return (
    <ul aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <li>
        <Link to={toAssignments('TO_GRADE')} className={tone(grading, 'bg-coral-100')}>
          <TileContent
            label="To grade"
            icon={ClipboardCheck}
            figure={grading}
            failed={toGrade.isError}
          />
        </Link>
      </li>
      <li>
        {/* There is no list page for these students, so the tile moves to them below. */}
        <button
          type="button"
          className={tone(students, 'bg-magenta-100')}
          onClick={() => {
            showPanel('teacher-dashboard-attention-title');
          }}
        >
          <TileContent
            label="Students to check"
            icon={UsersRound}
            figure={students}
            failed={attention.isError}
          />
        </button>
      </li>
      <li>
        <Link to={toAssignments('DUE_THIS_WEEK')} className={tone(dueSoon, 'bg-blue-100')}>
          <TileContent
            label="Due in 7 days"
            icon={CalendarClock}
            figure={dueSoon}
            failed={assignments.isError}
          />
        </Link>
      </li>
      <li>
        <Link to={toAssignments('DRAFT')} className={tone(drafts, 'bg-yellow-100')}>
          <TileContent label="Drafts" icon={FilePen} figure={drafts} failed={assignments.isError} />
        </Link>
      </li>
    </ul>
  );
}
