import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { CourseOutline, CourseOutlineModule, CourseOutlineLesson } from '../model/types';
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
  const createModule = useCreateCourseModule();
  const updateModule = useUpdateCourseModule();
  const reorderModules = useReorderCourseModules();
  const updateLesson = useUpdateLesson();
  const createLesson = useCreateLesson();
  const reorderLessons = useReorderLessons();
  const allExpanded = outline.modules.every((module) => !collapsedModules.has(module.id));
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
          <h2 id="curriculum-title" className="text-base font-semibold">
            Curriculum
          </h2>
          <p className="text-xs text-gray-600">Organize modules and their lessons.</p>
        </div>
        <div className="flex items-center gap-2">
          {outline.modules.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              className="h-auto rounded-none bg-transparent p-0 text-[11px] font-semibold text-brand-navy hover:bg-transparent hover:underline"
              onClick={toggleAll}
            >
              {allExpanded ? (
                <>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                  Collapse all
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                  Expand all
                </>
              )}
            </Button>
          )}
        </div>
      </div>
      {outline.modules.length === 0 ? (
        <div className="rounded-3xl bg-brand-side px-6 py-12 text-center">
          <h3 className="text-sm font-semibold">No modules yet</h3>
          <p className="mt-1 text-xs text-gray-600">
            Modules and lessons will appear here once they have been added to this course.
          </p>
          {outline.course.status !== 'ARCHIVED' && (
            <Button
              type="button"
              className="mt-4 rounded-full"
              onClick={() => {
                setModuleDialog('new');
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add first module
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {outline.modules.map((module, index) => (
            <CurriculumModuleSection
              key={module.id}
              module={module}
              courseStatus={outline.course.status}
              index={index}
              count={outline.modules.length}
              expanded={!collapsedModules.has(module.id)}
              reordering={reordering}
              isDropTarget={moduleDrag.dropTargetId === module.id}
              dropProps={moduleDrag.itemProps(module.id)}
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
