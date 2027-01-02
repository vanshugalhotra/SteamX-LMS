import { Archive, Check, Copy, FileText, Pencil, Presentation, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { isReleasedToStudents } from '@/features/admin/modules/lessons/model/lesson-release';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import type { DragHandleProps } from '@/lib/use-drag-reorder';
import type { ContentStatus } from '@/lib/content-status';
import { cn } from '@/lib/utils';
import type { CourseOutlineLesson } from '../../model/types';
import { DragHandle } from './DragHandle';
import { getMoveActions } from './move-actions';

function lessonInfo(lesson: CourseOutlineLesson): string {
  const content = lesson.blockCount === 0 ? 'Empty' : plural(lesson.blockCount, 'block');
  if (!isReleasedToStudents(lesson)) return content;
  return `${content} · Released in ${plural(lesson.releaseCount, 'delivery', 'deliveries')}`;
}

interface CurriculumLessonRowProps {
  lesson: CourseOutlineLesson;
  moduleStatus: ContentStatus;
  index: number;
  count: number;
  reordering: boolean;
  isDragging: boolean;
  itemProps: { 'data-drag-item': string };
  handleProps: DragHandleProps;
  onEdit: () => void;
  onCopy: () => void;
  onMoveTo: (toIndex: number) => void;
  onRequestStatus: (status: 'ACTIVE' | 'ARCHIVED') => void;
  onRequestDelete: () => void;
}

export function CurriculumLessonRow({
  lesson,
  moduleStatus,
  index,
  count,
  reordering,
  isDragging,
  itemProps,
  handleProps,
  onEdit,
  onCopy,
  onMoveTo,
  onRequestStatus,
  onRequestDelete,
}: CurriculumLessonRowProps) {
  const navigate = useNavigate();

  return (
    <li
      {...itemProps}
      className={cn(
        'relative isolate flex items-start gap-2 px-3 py-3 transition-colors hover:bg-neutral-50 motion-reduce:transition-none sm:items-center sm:gap-3 sm:px-4',
        isDragging && 'z-20 rounded-lg bg-white shadow-overlay ring-1 ring-primary ring-inset',
      )}
    >
      <DragHandle disabled={reordering} {...handleProps} />
      <span className="w-9 shrink-0 text-center text-sm text-neutral-500 tabular-nums">
        <span className="sr-only">Lesson </span>
        {index + 1}
      </span>
      {/* On phones the badges move below the title, so the title keeps the full width. */}
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1">
          <Link
            to={PATHS.admin.lessonEdit(lesson.id)}
            // A link can be dragged by default, which would look like reordering.
            draggable={false}
            className={cn(
              stretchedLinkClass,
              // The card cuts off anything outside the row, so the focus ring goes inside.
              'text-sm font-medium wrap-anywhere focus-visible:after:-outline-offset-2',
              lesson.status === 'ARCHIVED' ? 'text-neutral-600' : 'text-neutral-900',
            )}
          >
            {lesson.title}
          </Link>
          <p
            className={cn(
              'text-xs',
              lesson.blockCount === 0 && lesson.status !== 'ARCHIVED'
                ? 'text-warning-ink'
                : 'text-neutral-600',
            )}
          >
            {lessonInfo(lesson)}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-0 sm:shrink-0">
          {lesson.audience === 'TEACHER_ONLY' && (
            <Badge>
              <Presentation className="size-3" aria-hidden="true" />
              Teachers only
            </Badge>
          )}
          <CourseStatusBadge status={lesson.status} />
        </div>
      </div>
      {/* Above the link that covers the row. */}
      <div className="relative z-10">
        <ActionMenu
          label={`Actions for lesson ${lesson.title}`}
          actions={[
            { label: 'Edit lesson', icon: Pencil, onSelect: onEdit },
            {
              label: 'Edit content',
              icon: FileText,
              onSelect: () => {
                void navigate(PATHS.admin.lessonEdit(lesson.id));
              },
            },
            { label: 'Copy to a module', icon: Copy, onSelect: onCopy },
            ...(lesson.status !== 'ACTIVE'
              ? [
                  {
                    label: [
                      lesson.status === 'ARCHIVED' ? 'Publish lesson again' : 'Publish lesson',
                      moduleStatus !== 'ACTIVE' && 'publish the module first',
                    ]
                      .filter(Boolean)
                      .join(' — '),
                    icon: Check,
                    disabled: moduleStatus !== 'ACTIVE',
                    onSelect: () => {
                      onRequestStatus('ACTIVE');
                    },
                  },
                ]
              : []),
            ...getMoveActions(index, count, reordering, onMoveTo),
            ...(lesson.status !== 'ARCHIVED'
              ? [
                  {
                    label: 'Archive lesson',
                    icon: Archive,
                    danger: true,
                    onSelect: () => {
                      onRequestStatus('ARCHIVED');
                    },
                  },
                ]
              : []),
            { label: 'Delete lesson', icon: Trash2, danger: true, onSelect: onRequestDelete },
          ]}
        />
      </div>
    </li>
  );
}
