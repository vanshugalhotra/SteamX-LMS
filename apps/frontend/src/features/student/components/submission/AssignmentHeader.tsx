/**
 * Top of one assignment: the course's picture and colour, what to do and how it stands, then the facts a
 * student checks before starting. Also used by the preview that admins and teachers see.
 */
import type { ReactNode } from 'react';
import { ListChecks, LockKeyhole, RefreshCw, type LucideIcon } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { PortalIcon } from '@/components/PortalIcon';
import { Badge } from '@/components/ui/badge';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { StudentDueDate } from '../StudentDueDate';
import { pageTitleClass } from '../student-styles';
import type { getAssignmentDetailStatus } from '../../model/assignment-status';

function Fact({ icon, title, note }: { icon: ReactNode; title: string; note?: string }) {
  return (
    <li className="flex min-w-0 items-center gap-3 px-4 py-3 @3xl:flex-1 sm:px-6 @3xl:py-4">
      {icon}
      <span className="min-w-0 text-sm">
        <span className="block font-semibold wrap-break-word">{title}</span>
        {note && <span className="block text-neutral-600">{note}</span>}
      </span>
    </li>
  );
}

function FactIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-border bg-white text-neutral-700"
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}

export function AssignmentHeader({
  heading: Heading = 'h1',
  titleId,
  title,
  thumbnail,
  context,
  status,
  dueAt,
  dueText,
  questionCount,
  allowResubmission,
  closed = false,
}: {
  heading?: 'h1' | 'h2';
  titleId?: string;
  title: string;
  /** Missing until the course is known. */
  thumbnail?: CourseThumbnailKey;
  /** Course, module and lesson. */
  context: ReactNode;
  status: Pick<ReturnType<typeof getAssignmentDetailStatus>, 'label' | 'variant'> & {
    line?: string;
  };
  dueAt: string | null;
  dueText: string;
  questionCount: number;
  allowResubmission: boolean;
  /** Nothing can be sent any more, so the rule about sending again is left out. */
  closed?: boolean;
}) {
  return (
    <header className="@container rounded-lg border border-border bg-white">
      <div className="relative isolate flex items-start gap-4 rounded-t-lg p-4 sm:p-6 @3xl:items-center">
        <CourseTint
          className={cn(
            'opacity-50',
            thumbnail ? COURSE_THUMBNAILS[thumbnail].sky : 'bg-neutral-200',
          )}
        />
        {thumbnail ? (
          <CourseCover thumbnail={thumbnail} className="size-14 shrink-0 rounded-lg @3xl:size-20" />
        ) : (
          <PortalIcon
            name="assignments"
            className="size-14 rounded-lg bg-white @3xl:size-20 [&>svg]:size-8"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm wrap-break-word text-neutral-700">{context}</div>
          <Heading id={titleId} tabIndex={-1} className={`${pageTitleClass} mt-1`}>
            {title}
          </Heading>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-medium">
            <Badge variant={status.variant}>{status.label}</Badge>
            {status.line}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-border border-t border-border @3xl:flex @3xl:divide-x @3xl:divide-y-0">
        <Fact
          icon={<StudentDueDate dueAt={dueAt} overdue={status.variant === 'danger'} />}
          title={dueText}
          note={dueAt ? 'Due date' : undefined}
        />
        <Fact
          icon={<FactIcon icon={ListChecks} />}
          title={plural(questionCount, 'question')}
          note={!closed && questionCount > 1 ? 'Answer all of them' : undefined}
        />
        {!closed && (
          <Fact
            icon={<FactIcon icon={allowResubmission ? RefreshCw : LockKeyhole} />}
            title={allowResubmission ? 'You can resubmit' : 'You can submit once'}
            note={allowResubmission ? 'New work replaces the old work' : 'Check your answers first'}
          />
        )}
      </ul>
    </header>
  );
}
