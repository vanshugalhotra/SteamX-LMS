/** The four numbers at the top, each with a glimpse of what is behind it. Each leads there. */
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Skeleton } from '@/components/ui/skeleton';
import { describeDaysAgo } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS, withParams } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type {
  TeacherAssignmentsResponse,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';
import { DraftsTileArt, DueTileArt, GradingTileArt, StudentsTileArt } from './TileArt';

const tileClass =
  'group flex h-full w-full flex-col overflow-hidden rounded-lg border border-border bg-white text-left text-neutral-900 transition-[border-color,translate] hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none';

interface Figure {
  value: number;
  /** A real item behind the number, or why there is none. */
  glimpse: ReactNode;
  /** Something that should not be missed, e.g. "1 past due". */
  warning?: string;
}

function TileContent({
  label,
  art,
  colour,
  figure,
  failed,
}: {
  label: string;
  art: ReactNode;
  /** The tile's own colour. A zero turns grey, so only real work is colourful. */
  colour: string;
  figure: Figure | undefined;
  failed: boolean;
}) {
  const calm = figure?.value === 0;
  let value: ReactNode = figure?.value.toLocaleString();
  if (!figure) value = failed ? '–' : <Skeleton className="h-8 w-10 bg-white" />;

  return (
    <>
      <span
        className={cn(
          'relative isolate flex items-start justify-between gap-2 overflow-hidden p-4',
          calm ? 'bg-neutral-100' : colour,
        )}
      >
        <span
          aria-hidden="true"
          className="absolute -right-6 -bottom-10 -z-10 size-28 rounded-full bg-white/50"
        />
        <span className="min-w-0">
          <span className="block text-2xl font-semibold">{value}</span>{' '}
          <span className="block min-h-10 text-sm leading-tight font-semibold sm:min-h-0">
            {label}
          </span>
        </span>{' '}
        <span
          className={cn(
            'size-12 shrink-0 transition-transform motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-6 motion-reduce:transition-none sm:size-16',
            calm && 'opacity-60 grayscale',
          )}
        >
          {art}
        </span>
      </span>{' '}
      <span className="flex min-h-16 flex-1 items-center gap-2 px-4 py-3">
        <span className="min-w-0 flex-1 text-xs text-neutral-700">
          {figure ? figure.glimpse : failed ? "Couldn't load" : 'Loading'}
          {figure?.warning && (
            <>
              {' '}
              <span className="mt-1 block w-fit rounded-sm bg-warning-tint px-1.5 py-0.5 font-semibold text-warning-ink">
                {figure.warning}
              </span>
            </>
          )}
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-4 shrink-0 text-neutral-500 transition-transform motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none max-sm:hidden"
          strokeWidth={1.75}
        />
      </span>
    </>
  );
}

/** Two lines: what it is about, and the item itself. */
function Glimpse({ hint, children }: { hint: string; children: string }) {
  return (
    <>
      <span className="block">{hint}</span>{' '}
      <span className="line-clamp-1 font-semibold wrap-anywhere text-neutral-900">{children}</span>
    </>
  );
}

function gradingFigure(data: TeacherToGradeResponse): Figure {
  // The list starts with the work that has waited longest.
  const oldest = data.assignments.at(0);
  return {
    value: data.total,
    glimpse: oldest ? (
      <Glimpse hint={`Oldest, ${describeDaysAgo(oldest.oldestSubmittedAt)}`}>
        {oldest.assignmentTitle}
      </Glimpse>
    ) : (
      'All done'
    ),
  };
}

function studentsFigure({ total, items }: TeacherStudentsAttentionResponse): Figure {
  return {
    value: total,
    glimpse:
      total === 0 ? (
        'All on track'
      ) : (
        <span className="flex items-center gap-2">
          <span className="flex shrink-0 -space-x-2">
            {items.slice(0, 3).map((item) => (
              <AvatarInitial
                key={`${item.studentId}-${item.deliveryId}`}
                name={item.studentName}
                colorId={item.studentId}
                size="sm"
                className="ring-2 ring-white"
              />
            ))}
          </span>
          <span className="max-sm:sr-only">Fallen behind</span>
        </span>
      ),
  };
}

function dueFigure({ dueSoon, overdue }: TeacherAssignmentsResponse): Figure {
  const next = dueSoon.items.at(0);
  return {
    value: dueSoon.total,
    glimpse: next ? (
      <Glimpse hint={describeDueDate(next.dueAt)}>{next.title}</Glimpse>
    ) : (
      'Nothing due soon'
    ),
    warning: overdue.total > 0 ? `${overdue.total.toLocaleString()} past due` : undefined,
  };
}

function draftsFigure({ drafts }: TeacherAssignmentsResponse): Figure {
  const first = drafts.items.at(0);
  return {
    value: drafts.total,
    glimpse: first ? <Glimpse hint="Not published yet">{first.title}</Glimpse> : 'None waiting',
  };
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
  const toAssignments = (view: string) => withParams(PATHS.teacher.assignments, { view });

  return (
    <ul aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <li>
        <Link to={toAssignments('TO_GRADE')} className={tileClass}>
          <TileContent
            label="To grade"
            art={<GradingTileArt />}
            colour="bg-coral-100"
            figure={toGrade.data && gradingFigure(toGrade.data)}
            failed={toGrade.isError}
          />
        </Link>
      </li>
      <li>
        {/* There is no list page for these students, so the tile moves to them below. */}
        <button
          type="button"
          className={tileClass}
          onClick={() => {
            // Focus also scrolls. It moves the keyboard to where the reader now looks.
            document.getElementById('teacher-dashboard-attention-title')?.focus();
          }}
        >
          <TileContent
            label="Students to check"
            art={<StudentsTileArt />}
            colour="bg-magenta-100"
            figure={attention.data && studentsFigure(attention.data)}
            failed={attention.isError}
          />
        </button>
      </li>
      <li>
        <Link to={toAssignments('DUE_THIS_WEEK')} className={tileClass}>
          <TileContent
            label="Due in 7 days"
            art={<DueTileArt />}
            colour="bg-blue-100"
            figure={assignments.data && dueFigure(assignments.data)}
            failed={assignments.isError}
          />
        </Link>
      </li>
      <li>
        <Link to={toAssignments('DRAFT')} className={tileClass}>
          <TileContent
            label="Drafts"
            art={<DraftsTileArt />}
            colour="bg-yellow-100"
            figure={assignments.data && draftsFigure(assignments.data)}
            failed={assignments.isError}
          />
        </Link>
      </li>
    </ul>
  );
}
