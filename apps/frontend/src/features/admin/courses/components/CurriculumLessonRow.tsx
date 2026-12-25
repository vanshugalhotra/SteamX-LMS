import { useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  FileText,
  Pencil,
  Presentation,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { CourseOutlineLesson } from '../model/types';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';

export function CurriculumLessonRow({
  lesson,
  index,
  count,
  reordering,
  onEdit,
  onMove,
  onRequestStatus,
  onRequestDelete,
}: {
  lesson: CourseOutlineLesson;
  index: number;
  count: number;
  reordering: boolean;
  onEdit: () => void;
  onMove: (direction: -1 | 1) => Promise<void>;
  onRequestStatus: (status: 'ACTIVE' | 'ARCHIVED') => void;
  onRequestDelete: () => void;
}) {
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const navigate = useNavigate();
  const canPublish = lesson.status !== 'ACTIVE';
  const canArchive = lesson.status !== 'ARCHIVED';

  const handleMove = async (direction: -1 | 1) => {
    setActionError(null);
    try {
      await onMove(direction);
    } catch (error) {
      setActionError({ error });
    }
  };

  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3',
        lesson.status === 'ARCHIVED' && 'opacity-60',
      )}
    >
      {actionError && <ActionError failure={actionError} className="w-full" />}
      <span className="w-5 text-center text-[11px] text-gray-600">{index + 1}</span>
      <Link
        to={PATHS.admin.lessonEdit(lesson.id)}
        className="min-w-0 flex-1 truncate rounded text-[13px] font-medium text-brand-navy outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {lesson.title}
      </Link>
      {lesson.audience === 'TEACHER_ONLY' && (
        <Badge variant="neutral" className="bg-gray-100 text-gray-600">
          <Presentation className="size-3" aria-hidden="true" />
          Teachers only
        </Badge>
      )}
      <CourseStatusBadge status={lesson.status} />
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
          ...(canPublish
            ? [
                {
                  label: lesson.status === 'ARCHIVED' ? 'Publish lesson again' : 'Publish lesson',
                  icon: Check,
                  onSelect: () => {
                    onRequestStatus('ACTIVE');
                  },
                },
              ]
            : []),
          {
            label: 'Move up',
            icon: ArrowUp,
            disabled: reordering || index === 0,
            onSelect: () => {
              void handleMove(-1);
            },
          },
          {
            label: 'Move down',
            icon: ArrowDown,
            disabled: reordering || index === count - 1,
            onSelect: () => {
              void handleMove(1);
            },
          },
          ...(canArchive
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
