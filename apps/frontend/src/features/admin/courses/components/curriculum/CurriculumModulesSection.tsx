import { useState } from 'react';
import { ChevronsDownUp, ChevronsUpDown, Layers, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import type { CourseOutline, CourseOutlineModule, CourseOutlineLesson } from '../../model/types';
import {
  useCreateCourseModule,
  useReorderCourseModules,
  useUpdateCourseModule,
} from '@/features/admin/modules/queries';
import {
  useCreateLesson,
  useReorderLessons,
  useUpdateLesson,
} from '@/features/admin/modules/lessons/queries';
import { moveItem } from '@/lib/move-item';
import { toastError } from '@/lib/toast-error';
import { useDragReorder } from '@/lib/use-drag-reorder';
import { CopyLessonDialog } from './CopyLessonDialog';
import { CurriculumModuleSection } from './CurriculumModuleSection';
import { LessonFormDialog } from './LessonFormDialog';
import { ModuleFormDialog } from './ModuleFormDialog';

export function CurriculumModulesSection({
  outline,
  moduleDialog,
  setModuleDialog,
}: {
  outline: CourseOutline;
  moduleDialog: CourseOutlineModule | 'new' | null;
  setModuleDialog: (dialog: CourseOutlineModule | 'new' | null) => void;
}) {
  const [collapsedModules, setCollapsedModules] = useState(() => new Set<string>());
  const [lessonDialog, setLessonDialog] = useState<{
    moduleId: string;
    lesson: CourseOutlineLesson | null;
  } | null>(null);
  const [lessonToCopy, setLessonToCopy] = useState<{
    moduleId: string;
    lesson: CourseOutlineLesson;
  } | null>(null);
  const createModule = useCreateCourseModule();
  const updateModule = useUpdateCourseModule();
  const reorderModules = useReorderCourseModules();
  const updateLesson = useUpdateLesson();
  const createLesson = useCreateLesson();
  const reorderLessons = useReorderLessons();
  const allExpanded = outline.modules.every((module) => !collapsedModules.has(module.id));
  const isArchived = outline.course.status === 'ARCHIVED';
  const numberClass = isArchived
    ? 'bg-neutral-200'
    : COURSE_THUMBNAILS[courseThumbnailKey(outline.course)].sky;
  const moduleMutationPending = createModule.isPending || updateModule.isPending;
  const lessonMutationPending = updateLesson.isPending || createLesson.isPending;

  const toggleModule = (moduleId: string) => {
    setCollapsedModules((current) => {
      const next = new Set(current);
      if (next.has(moduleId)) next.delete(moduleId);
      else next.add(moduleId);
      return next;
    });
  };

  const toggleAll = () => {
    setCollapsedModules(
      allExpanded ? new Set(outline.modules.map((module) => module.id)) : new Set(),
    );
  };

  const saveModule = async (title: string) => {
    if (moduleDialog === 'new') {
      await createModule.mutateAsync({ courseId: outline.course.id, body: { title } });
      toast.success('Module added as Draft');
    } else if (moduleDialog) {
      await updateModule.mutateAsync({ id: moduleDialog.id, body: { title } });
      toast.success('Module updated');
    }
  };

  // The list already shows the new order; a failure puts the old one back and says why.
  const moveModule = (from: number, to: number) => {
    const moduleIds = moveItem(outline.modules, from, to).map((module) => module.id);
    reorderModules.mutate(
      { courseId: outline.course.id, body: { moduleIds } },
      {
        onError: (error) => {
          toastError(error);
        },
      },
    );
  };
  const saveLesson = async (title: string, audience: CourseOutlineLesson['audience']) => {
    if (!lessonDialog) return;
    if (lessonDialog.lesson) {
      const { lesson } = lessonDialog;
      // Only what changed here, so a newer change made elsewhere is not overwritten.
      const body = {
        ...(title !== lesson.title && { title }),
        ...(audience !== lesson.audience && { audience }),
      };
      if (Object.keys(body).length === 0) return;
      await updateLesson.mutateAsync({ id: lesson.id, body });
      toast.success('Lesson updated');
    } else {
      await createLesson.mutateAsync({
        moduleId: lessonDialog.moduleId,
        body: { title, audience },
      });
      toast.success('Lesson added as Draft');
    }
  };

  const moveLesson = (module: CourseOutlineModule, from: number, to: number) => {
    const lessonIds = moveItem(module.lessons, from, to).map((lesson) => lesson.id);
    reorderLessons.mutate(
      { courseId: outline.course.id, moduleId: module.id, body: { lessonIds } },
      {
        onError: (error) => {
          toastError(error);
        },
      },
    );
  };
  const reordering = reorderModules.isPending || reorderLessons.isPending;
  const moduleDrag = useDragReorder(
    outline.modules.map((module) => module.id),
    moveModule,
  );

  return (
    <section aria-labelledby="curriculum-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="curriculum-title" className="text-lg font-semibold">
            Curriculum
          </h2>
          <p className="text-sm text-neutral-600">
            Every school shares this curriculum, so changes reach all of them.
          </p>
        </div>
        {outline.modules.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" onClick={toggleAll}>
              {allExpanded ? (
                <ChevronsDownUp aria-hidden="true" />
              ) : (
                <ChevronsUpDown aria-hidden="true" />
              )}
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </Button>
            {!isArchived && (
              <Button
                type="button"
                onClick={() => {
                  setModuleDialog('new');
                }}
              >
                <Plus aria-hidden="true" />
                Add module
              </Button>
            )}
          </div>
        )}
      </div>
      {outline.modules.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No modules yet"
          description={
            isArchived
              ? 'This course has no modules. Publish it again to add some.'
              : 'A module is a group of lessons, like a chapter. Add one, then add lessons to it.'
          }
          action={
            !isArchived && (
              <Button
                type="button"
                onClick={() => {
                  setModuleDialog('new');
                }}
              >
                <Plus aria-hidden="true" />
                Add first module
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {outline.modules.map((module, index) => (
            <CurriculumModuleSection
              key={module.id}
              module={module}
              courseStatus={outline.course.status}
              numberClass={numberClass}
              index={index}
              count={outline.modules.length}
              // Tall open modules are hard to move past each other, so all close during a drag.
              expanded={moduleDrag.draggedId === null && !collapsedModules.has(module.id)}
              reordering={reordering}
              isDragging={moduleDrag.draggedId === module.id}
              itemProps={moduleDrag.itemProps}
              handleProps={moduleDrag.handleProps(module.id)}
              onToggle={() => {
                toggleModule(module.id);
              }}
              onEdit={() => {
                setModuleDialog(module);
              }}
              onAddLesson={() => {
                setLessonDialog({ moduleId: module.id, lesson: null });
              }}
              onMoveTo={(toIndex) => {
                moveModule(index, toIndex);
              }}
              onEditLesson={(lesson) => {
                setLessonDialog({ moduleId: module.id, lesson });
              }}
              onCopyLesson={(lesson) => {
                setLessonToCopy({ moduleId: module.id, lesson });
              }}
              onMoveLesson={(from, to) => {
                moveLesson(module, from, to);
              }}
            />
          ))}
        </div>
      )}
      {moduleDialog && (
        <ModuleFormDialog
          module={moduleDialog === 'new' ? null : moduleDialog}
          pending={moduleMutationPending}
          onSave={saveModule}
          onClose={() => {
            setModuleDialog(null);
          }}
        />
      )}
      {lessonToCopy && (
        <CopyLessonDialog
          lesson={lessonToCopy.lesson}
          course={outline.course}
          moduleId={lessonToCopy.moduleId}
          onClose={() => {
            setLessonToCopy(null);
          }}
        />
      )}
      {lessonDialog && (
        <LessonFormDialog
          key={lessonDialog.lesson?.id ?? lessonDialog.moduleId}
          lesson={lessonDialog.lesson}
          pending={lessonMutationPending}
          onSave={saveLesson}
          onClose={() => {
            setLessonDialog(null);
          }}
        />
      )}
    </section>
  );
}
