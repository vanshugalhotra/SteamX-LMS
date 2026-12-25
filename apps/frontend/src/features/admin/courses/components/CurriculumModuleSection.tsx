import { useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { useDeleteLesson } from '@/features/admin/modules/lessons/queries';
import { useDeleteCourseModule } from '@/features/admin/modules/queries';
import { cn } from '@/lib/utils';
import type { CourseOutlineModule, CourseOutlineLesson } from '../model/types';
import { ActionMenu } from '@/components/ui/action-menu';
import { CurriculumLessonRow } from './CurriculumLessonRow';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';

interface CurriculumModuleSectionProps {
  module: CourseOutlineModule;
  index: number;
  count: number;
  expanded: boolean;
  reordering: boolean;
  statusUpdating: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onAddLesson: () => void;
  onMove: (direction: -1 | 1) => Promise<void>;
  onPublish: () => Promise<void>;
  onArchive: () => Promise<void>;
  onEditLesson: (lesson: CourseOutlineLesson) => void;
  onMoveLesson: (lessonIndex: number, direction: -1 | 1) => Promise<void>;
  onPublishLesson: (lesson: CourseOutlineLesson) => Promise<void>;
  onArchiveLesson: (lesson: CourseOutlineLesson) => Promise<void>;
  lessonReordering: boolean;
  lessonStatusUpdating: boolean;
}

export function CurriculumModuleSection({
  module,
  index,
  count,
  expanded,
  reordering,
  statusUpdating,
  onToggle,
  onEdit,
  onAddLesson,
  onMove,
  onPublish,
  onArchive,
  onEditLesson,
  onMoveLesson,
  onPublishLesson,
  onArchiveLesson,
  lessonReordering,
  lessonStatusUpdating,
}: CurriculumModuleSectionProps) {
  const [confirmStatus, setConfirmStatus] = useState<'ACTIVE' | 'ARCHIVED' | null>(null);
  const [lessonStatusAction, setLessonStatusAction] = useState<{
    lesson: CourseOutlineLesson;
    status: 'ACTIVE' | 'ARCHIVED';
  } | null>(null);
  const deleteModule = useDeleteCourseModule();
  const deleteLesson = useDeleteLesson();
  const [deletingModule, setDeletingModule] = useState(false);
  const [lessonToDelete, setLessonToDelete] = useState<CourseOutlineLesson | null>(null);
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const canArchive = module.status !== 'ARCHIVED';
  const canPublish = module.status !== 'ACTIVE';
  const publishLabel = module.status === 'ARCHIVED' ? 'Publish module again' : 'Publish module';
  const lessonStatusTitle = lessonStatusAction ? lessonStatusAction.lesson.title : '';
  const confirmationTitle =
    confirmStatus === 'ACTIVE' ? `Publish “${module.title}”?` : `Archive “${module.title}”?`;
  const confirmationDescription =
    confirmStatus === 'ACTIVE'
      ? 'Students will see its published lessons once a teacher releases them. The course must be published first.'
      : 'Its published lessons are archived too. Lessons already released stay available. You can publish the module again later, but then its lessons need publishing again as well.';
  const confirmLabel = confirmStatus === 'ACTIVE' ? publishLabel : 'Archive module';
  const isLessonPublishing = lessonStatusAction?.status === 'ACTIVE';

  const handleMove = async (direction: -1 | 1) => {
    setActionError(null);
    try {
      await onMove(direction);
    } catch (error) {
      setActionError({ error });
    }
  };

  const handleUpdateStatus = async () => {
    if (!confirmStatus) return;
    setActionError(null);
    try {
      if (confirmStatus === 'ACTIVE') await onPublish();
      else await onArchive();
      setConfirmStatus(null);
    } catch (error) {
      setConfirmStatus(null);
      setActionError({ error });
    }
  };

  const handleUpdateLessonStatus = async () => {
    if (!lessonStatusAction) return;
    setActionError(null);
    try {
      if (isLessonPublishing) await onPublishLesson(lessonStatusAction.lesson);
      else await onArchiveLesson(lessonStatusAction.lesson);
      setLessonStatusAction(null);
    } catch (error) {
      setLessonStatusAction(null);
      setActionError({ error });
    }
  };

  return (
    <section
      className={cn('rounded-3xl bg-brand-side p-2', module.status === 'ARCHIVED' && 'opacity-80')}
    >
      {actionError && <ActionError failure={actionError} className="mb-3" />}
      <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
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
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-sun text-[10px] font-semibold text-brand-navy">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-semibold">{module.title}</h3>
          <p className="text-[11px] text-gray-600">
            {module.lessons.length} {module.lessons.length === 1 ? 'lesson' : 'lessons'}
          </p>
        </div>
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
        <ActionMenu
          label={`Actions for module ${module.title}`}
          actions={[
            { label: 'Edit module', icon: Pencil, onSelect: onEdit },
            ...(canPublish
              ? [
                  {
                    label: publishLabel,
                    icon: Check,
                    onSelect: () => {
                      setConfirmStatus('ACTIVE');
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
                    label: 'Archive module',
                    icon: Archive,
                    danger: true,
                    onSelect: () => {
                      setConfirmStatus('ARCHIVED');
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
              index={lessonIndex}
              count={module.lessons.length}
              reordering={lessonReordering}
              onEdit={() => {
                onEditLesson(lesson);
              }}
              onMove={async (direction) => {
                await onMoveLesson(lessonIndex, direction);
              }}
              onRequestStatus={(status) => {
                setLessonStatusAction({ lesson, status });
              }}
              onRequestDelete={() => {
                setLessonToDelete(lesson);
              }}
            />
          ))
        )}
      </ol>
      <ConfirmDialog
        open={confirmStatus !== null}
        tone={confirmStatus === 'ARCHIVED' ? 'danger' : 'default'}
        title={confirmationTitle}
        description={confirmationDescription}
        confirmLabel={confirmLabel}
        pending={statusUpdating}
        pendingLabel={confirmStatus === 'ACTIVE' ? 'Publishing…' : 'Archiving…'}
        onConfirm={() => {
          void handleUpdateStatus();
        }}
        onCancel={() => {
          if (!statusUpdating) setConfirmStatus(null);
        }}
      />
      <ConfirmDialog
        open={lessonStatusAction !== null}
        tone={isLessonPublishing ? 'default' : 'danger'}
        title={`${isLessonPublishing ? 'Publish' : 'Archive'} “${lessonStatusTitle}”?`}
        description={
          isLessonPublishing
            ? 'Students will see the lesson once a teacher releases it. Its module must be published first.'
            : 'It can no longer be released. Where it is already released, it stays available. You can publish it again later.'
        }
        confirmLabel={isLessonPublishing ? 'Publish lesson' : 'Archive lesson'}
        pending={lessonStatusUpdating}
        pendingLabel={isLessonPublishing ? 'Publishing…' : 'Archiving…'}
        onConfirm={() => {
          void handleUpdateLessonStatus();
        }}
        onCancel={() => {
          if (!lessonStatusUpdating) setLessonStatusAction(null);
        }}
      />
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
