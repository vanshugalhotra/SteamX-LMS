import { useState, type ComponentProps } from 'react';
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
import type { CourseOutlineLesson, CourseOutlineModule } from '../model/types';
import { CurriculumLessonRow } from './CurriculumLessonRow';
import { DragHandle } from './DragHandle';
import { ModuleStatusDialog } from './ModuleStatusDialog';
import { getMoveActions } from './move-actions';

type NextStatus = 'ACTIVE' | 'ARCHIVED';

interface CurriculumModuleSectionProps {
  module: CourseOutlineModule;
  courseStatus: ContentStatus;
  index: number;
  count: number;
  expanded: boolean;
  /** An order is being saved, so moving is paused. */
  reordering: boolean;
  isDropTarget: boolean;
  dropProps: Pick<ComponentProps<'section'>, 'onDragLeave' | 'onDragOver' | 'onDrop'>;
  handleProps: DragHandleProps;
  onToggle: () => void;
  onEdit: () => void;
  onAddLesson: () => void;
  onMoveTo: (toIndex: number) => void;
  onEditLesson: (lesson: CourseOutlineLesson) => void;
  onMoveLesson: (fromIndex: number, toIndex: number) => void;
}

export function CurriculumModuleSection({
  module,
  courseStatus,
  index,
  count,
  expanded,
  reordering,
  isDropTarget,
  dropProps,
  handleProps,
  onToggle,
  onEdit,
  onAddLesson,
  onMoveTo,
  onEditLesson,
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
      {...dropProps}
      className={cn(
        'rounded-3xl bg-brand-side p-2',
        module.status === 'ARCHIVED' && 'opacity-80',
        isDropTarget && 'ring-2 ring-ring',
      )}
    >
      <div className="flex items-start gap-2 px-2 py-1.5 sm:items-center">
        <DragHandle disabled={reordering} {...handleProps} />
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`module-lessons-${module.id}`}
          aria-label={`Lessons in ${module.title}`}
          onClick={onToggle}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-brand-navy shadow-sm outline-none hover:bg-gray-100 focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          <ChevronDown
            className={cn('size-4 transition-transform', !expanded && '-rotate-90')}
            aria-hidden="true"
          />
        </button>
        <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-full bg-brand-sun text-[10px] font-semibold text-brand-navy sm:mt-0">
          {index + 1}
        </span>
        {/* On phones the badge and button move below the title. */}
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-[13px] font-semibold break-words">{module.title}</h3>
            <p className="text-[11px] text-gray-600">{plural(module.lessons.length, 'lesson')}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-0 sm:shrink-0">
            <CourseStatusBadge status={module.status} />
            {module.status !== 'ARCHIVED' && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onAddLesson}
                className="rounded-full"
              >
                <Plus className="size-3.5" aria-hidden="true" />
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
        className="mt-2 space-y-2 px-2 pt-2"
      >
        {module.lessons.length === 0 ? (
          <li className="rounded-2xl border-2 border-dashed border-brand-line bg-white px-4 py-6 text-center text-xs text-gray-600">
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
              isDropTarget={lessonDrag.dropTargetId === lesson.id}
              dropProps={lessonDrag.itemProps(lesson.id)}
              handleProps={lessonDrag.handleProps(lesson.id)}
              onEdit={() => {
                onEditLesson(lesson);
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
        description="Only a module with no lessons, assignments or templates can be deleted."
        inUseMessage="This module has lessons, assignments or templates, so it cannot be deleted. Remove them first, or archive the module instead."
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
          inUseMessage="This lesson still has content, or is used by a release, student progress, an assignment or a template. If it only has content, clear and save it first. Otherwise, archive the lesson."
          onDelete={() => deleteLesson.mutateAsync(lessonToDelete.id)}
          onClose={() => {
            setLessonToDelete(null);
          }}
        />
      )}
    </section>
  );
}
