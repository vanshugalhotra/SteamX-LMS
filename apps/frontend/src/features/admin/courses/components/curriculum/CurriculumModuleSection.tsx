import { useState } from 'react';
import { Archive, Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { LessonStatusDialog } from '@/features/admin/modules/lessons/components/LessonStatusDialog';
import { useDeleteLesson } from '@/features/admin/modules/lessons/queries';
import { useDeleteCourseModule } from '@/features/admin/modules/queries';
import { plural } from '@/lib/plural';
import { useDragReorder, type DragHandleProps } from '@/lib/use-drag-reorder';
import type { ContentStatus } from '@/lib/content-status';
import { cn } from '@/lib/utils';
import type { CourseOutlineLesson, CourseOutlineModule } from '../../model/types';
import { CurriculumLessonRow } from './CurriculumLessonRow';
import { DragHandle } from './DragHandle';
import { ModuleStatusDialog } from './ModuleStatusDialog';
import { getMoveActions } from './move-actions';

type NextStatus = 'ACTIVE' | 'ARCHIVED';

function moduleInfo({ lessons }: CourseOutlineModule): string {
  if (lessons.length === 0) return 'No lessons';
  const published = lessons.filter((lesson) => lesson.status === 'ACTIVE').length;
  return `${plural(lessons.length, 'lesson')} · ${String(published)} published`;
}

interface CurriculumModuleSectionProps {
  module: CourseOutlineModule;
  courseStatus: ContentStatus;
  /** Background of the module number, in the colour of the course. */
  numberClass: string;
  index: number;
  count: number;
  expanded: boolean;
  /** An order is being saved, so moving is paused. */
  reordering: boolean;
  isDragging: boolean;
  itemProps: { 'data-drag-item': string };
  handleProps: DragHandleProps;
  onToggle: () => void;
  onEdit: () => void;
  onAddLesson: () => void;
  onMoveTo: (toIndex: number) => void;
  onEditLesson: (lesson: CourseOutlineLesson) => void;
  onCopyLesson: (lesson: CourseOutlineLesson) => void;
  onMoveLesson: (fromIndex: number, toIndex: number) => void;
}

export function CurriculumModuleSection({
  module,
  courseStatus,
  numberClass,
  index,
  count,
  expanded,
  reordering,
  isDragging,
  itemProps,
  handleProps,
  onToggle,
  onEdit,
  onAddLesson,
  onMoveTo,
  onEditLesson,
  onCopyLesson,
  onMoveLesson,
}: CurriculumModuleSectionProps) {
  const [nextStatus, setNextStatus] = useState<NextStatus | null>(null);
  const [lessonStatusAction, setLessonStatusAction] = useState<{
    lesson: CourseOutlineLesson;
    nextStatus: NextStatus;
  } | null>(null);
  const deleteModule = useDeleteCourseModule();
  const deleteLesson = useDeleteLesson();
  const [deletingModule, setDeletingModule] = useState(false);
  const [lessonToDelete, setLessonToDelete] = useState<CourseOutlineLesson | null>(null);
  const lessonDrag = useDragReorder(
    module.lessons.map((lesson) => lesson.id),
    onMoveLesson,
  );

  return (
    <section
      {...itemProps}
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-white',
        isDragging && 'relative z-20 border-primary shadow-overlay',
      )}
    >
      <div className="flex items-start gap-2 px-3 py-3 sm:items-center sm:gap-3 sm:px-4">
        <DragHandle disabled={reordering} {...handleProps} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-expanded={expanded}
          aria-controls={`module-lessons-${module.id}`}
          aria-label={`Lessons in ${module.title}`}
          onClick={onToggle}
        >
          <ChevronDown
            className={cn(
              'transition-transform motion-reduce:transition-none',
              !expanded && '-rotate-90',
            )}
            aria-hidden="true"
          />
        </Button>
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold text-neutral-900 tabular-nums max-sm:hidden',
            module.status === 'ARCHIVED' ? 'bg-neutral-200' : numberClass,
          )}
        >
          <span className="sr-only">Module </span>
          {index + 1}
        </span>
        {/* On phones the badge and button move below the title. */}
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-sans text-base font-semibold wrap-anywhere">{module.title}</h3>
            <p className="text-xs text-neutral-600">{moduleInfo(module)}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 sm:mt-0 sm:shrink-0">
            <CourseStatusBadge status={module.status} />
            {module.status !== 'ARCHIVED' && (
              <Button type="button" size="sm" variant="secondary" onClick={onAddLesson}>
                <Plus aria-hidden="true" />
                Add lesson
              </Button>
            )}
          </div>
        </div>
        <ActionMenu
          label={`Actions for module ${module.title}`}
          actions={[
            { label: 'Edit module', icon: Pencil, onSelect: onEdit },
            ...(module.status !== 'ACTIVE'
              ? [
                  {
                    label: [
                      module.status === 'ARCHIVED' ? 'Publish module again' : 'Publish module',
                      courseStatus !== 'ACTIVE' && 'publish the course first',
                    ]
                      .filter(Boolean)
                      .join(' — '),
                    icon: Check,
                    disabled: courseStatus !== 'ACTIVE',
                    onSelect: () => {
                      setNextStatus('ACTIVE');
                    },
                  },
                ]
              : []),
            ...getMoveActions(index, count, reordering, onMoveTo),
            ...(module.status !== 'ARCHIVED'
              ? [
                  {
                    label: 'Archive module',
                    icon: Archive,
                    danger: true,
                    onSelect: () => {
                      setNextStatus('ARCHIVED');
                    },
                  },
                ]
              : []),
            {
              label: 'Delete module',
              icon: Trash2,
              danger: true,
              onSelect: () => {
                setDeletingModule(true);
              },
            },
          ]}
        />
      </div>
      <ol
        id={`module-lessons-${module.id}`}
        hidden={!expanded}
        className="divide-y divide-border border-t border-border"
      >
        {module.lessons.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-neutral-600">
            No lessons in this module yet.
          </li>
        ) : (
          module.lessons.map((lesson, lessonIndex) => (
            <CurriculumLessonRow
              key={lesson.id}
              lesson={lesson}
              moduleStatus={module.status}
              index={lessonIndex}
              count={module.lessons.length}
              reordering={reordering}
              isDragging={lessonDrag.draggedId === lesson.id}
              itemProps={lessonDrag.itemProps}
              handleProps={lessonDrag.handleProps(lesson.id)}
              onEdit={() => {
                onEditLesson(lesson);
              }}
              onCopy={() => {
                onCopyLesson(lesson);
              }}
              onMoveTo={(toIndex) => {
                onMoveLesson(lessonIndex, toIndex);
              }}
              onRequestStatus={(status) => {
                setLessonStatusAction({ lesson, nextStatus: status });
              }}
              onRequestDelete={() => {
                setLessonToDelete(lesson);
              }}
            />
          ))
        )}
      </ol>
      {nextStatus && (
        <ModuleStatusDialog
          module={module}
          nextStatus={nextStatus}
          onClose={() => {
            setNextStatus(null);
          }}
        />
      )}
      {lessonStatusAction && (
        <LessonStatusDialog
          {...lessonStatusAction}
          onClose={() => {
            setLessonStatusAction(null);
          }}
        />
      )}
      <DeleteDialog
        open={deletingModule}
        resource="Module"
        name={module.title}
        description="Only a module with no lessons or assignments can be deleted."
        inUseMessage="This module has lessons or assignments, so it cannot be deleted. Remove them first, or archive the module instead."
        onDelete={() => deleteModule.mutateAsync(module.id)}
        onClose={() => {
          setDeletingModule(false);
        }}
      />
      {lessonToDelete && (
        <DeleteDialog
          open
          resource="Lesson"
          name={lessonToDelete.title}
          description="Only an empty lesson that was never used can be deleted."
          inUseMessage="This lesson still has content, or is used by a release, student progress or an assignment. If it only has content, clear and save it first. Otherwise, archive the lesson."
          onDelete={() => deleteLesson.mutateAsync(lessonToDelete.id)}
          onClose={() => {
            setLessonToDelete(null);
          }}
        />
      )}
    </section>
  );
}
