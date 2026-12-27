import type { ComponentProps } from 'react';
import { Archive, Check, FileText, Pencil, Presentation, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { isReleasedToStudents } from '@/features/admin/modules/lessons/model/lesson-release';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import type { DragHandleProps } from '@/lib/use-drag-reorder';
import type { ContentStatus } from '@/lib/content-status';
import { cn } from '@/lib/utils';
import type { CourseOutlineLesson } from '../model/types';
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
  isDropTarget: boolean;
  dropProps: Pick<ComponentProps<'li'>, 'onDragLeave' | 'onDragOver' | 'onDrop'>;
  handleProps: DragHandleProps;
  onEdit: () => void;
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
  isDropTarget,
  dropProps,
  handleProps,
  onEdit,
  onMoveTo,
  onRequestStatus,
  onRequestDelete,
}: CurriculumLessonRowProps) {
  const navigate = useNavigate();

  return (
    <li
      {...dropProps}
      className={cn(
        'flex items-start gap-3 rounded-2xl bg-white px-4 py-3 sm:items-center',
        lesson.status === 'ARCHIVED' && 'opacity-60',
        isDropTarget && 'ring-2 ring-ring',
      )}
    >
      <DragHandle disabled={reordering} {...handleProps} />
      <span className="w-5 shrink-0 text-center text-[11px] leading-5 text-gray-600">
        {index + 1}
      </span>
      {/* On phones the badges move below the title, so the title keeps the full width. */}
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1">
          <Link
            to={PATHS.admin.lessonEdit(lesson.id)}
            className="rounded text-[13px] font-medium break-words text-brand-navy outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {lesson.title}
          </Link>
          <p className="text-[11px] text-gray-600">{lessonInfo(lesson)}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-0 sm:shrink-0">
          {lesson.audience === 'TEACHER_ONLY' && (
            <Badge variant="neutral" className="bg-gray-100 text-gray-600">
              <Presentation className="size-3" aria-hidden="true" />
              Teachers only
            </Badge>
          )}
          <CourseStatusBadge status={lesson.status} />
        </div>
      </div>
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
    </li>
  );
}
