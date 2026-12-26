import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDate } from '@/lib/date-helper';
import { plural } from '@/lib/plural';
import { toastError } from '@/lib/toast-error';
import { useReleaseDeliveryModule, useUnreleaseDeliveryModule } from '../queries';
import type { ReleaseModule, ReleaseOutlineResponse } from '../model/types';
import { LessonReleaseButton } from './LessonReleaseButton';

function moduleReleaseLabel(module: ReleaseModule) {
  if (module.releasableLessonCount === 0) return 'No student lessons';
  if (module.releaseState === 'ALL') return 'Released';
  if (module.releaseState === 'PARTIAL') return 'Partly released';
  return 'Not released';
}

function getReleasedEligibleStudentLessons(module: ReleaseModule) {
  return module.lessons.filter(
    (lesson) => lesson.audience === 'STUDENT' && lesson.releasable && lesson.released,
  );
}

function countLessonsToRelease(module: ReleaseModule) {
  return module.releasableLessonCount - module.releasedCount;
}

const openModulesKey = (deliveryId: string) => `delivery-open-modules:${deliveryId}`;

/**
 * The modules left open earlier in this browser tab, so coming back from a lesson keeps the place.
 * At first only the module to release from next is open.
 */
function getInitialOpenModules(deliveryId: string, modules: ReleaseModule[]): string[] {
  try {
    const saved = sessionStorage.getItem(openModulesKey(deliveryId));
    if (saved !== null) return saved.split(',');
  } catch {
    // Storage can be blocked in the browser. The default below is fine then.
  }
  const next = modules.find((module) => countLessonsToRelease(module) > 0);
  return next ? [next.id] : [];
}

function saveOpenModules(deliveryId: string, moduleIds: string[]) {
  try {
    sessionStorage.setItem(openModulesKey(deliveryId), moduleIds.join(','));
  } catch {
    // Only the memory of open modules is lost.
  }
}

interface DeliveryReleaseOutlineProps {
  deliveryId: string;
  outline: ReleaseOutlineResponse;
  /** Also stops unreleasing. The page explains why, in DeliveryBlockedNotice. */
  releaseDisabled?: boolean;
  /** When set, lesson titles link to this URL (teacher lesson viewer). */
  lessonHref?: (lessonId: string) => string;
}

export function DeliveryReleaseOutline({
  deliveryId,
  outline,
  releaseDisabled = false,
  lessonHref,
}: DeliveryReleaseOutlineProps) {
  const [openModules, setOpenModules] = useState(() =>
    getInitialOpenModules(deliveryId, outline.modules),
  );
  const [moduleToUnrelease, setModuleToUnrelease] = useState<ReleaseModule | null>(null);
  const unreleaseModule = useUnreleaseDeliveryModule();
  const releaseModule = useReleaseDeliveryModule();
  const actionsDisabled = releaseDisabled || unreleaseModule.isPending || releaseModule.isPending;
  const allOpen = outline.modules.every((module) => openModules.includes(module.id));

  const changeOpenModules = (moduleIds: string[]) => {
    setOpenModules(moduleIds);
    saveOpenModules(deliveryId, moduleIds);
  };

  const toggleModule = (moduleId: string) => {
    changeOpenModules(
      openModules.includes(moduleId)
        ? openModules.filter((id) => id !== moduleId)
        : [...openModules, moduleId],
    );
  };

  const releaseOneModule = async (moduleId: string) => {
    try {
      const result = await releaseModule.mutateAsync({ deliveryId, moduleId });
      toast.success(`${plural(result.newlyReleased, 'lesson')} released`);
    } catch (error) {
      toastError(error);
    }
  };

  const confirmModuleUnrelease = async () => {
    if (!moduleToUnrelease) return;
    const lessons = getReleasedEligibleStudentLessons(moduleToUnrelease);
    try {
      const { succeeded, failures } = await unreleaseModule.mutateAsync({
        deliveryId,
        lessonIds: lessons.map((lesson) => lesson.id),
      });
      if (failures.length > 0) {
        toastError(failures[0], undefined, {
          context: `${String(succeeded)} of ${String(lessons.length)} lessons unreleased; ${String(failures.length)} failed.`,
        });
      } else {
        toast.success(`${plural(succeeded, 'lesson')} unreleased`);
      }
    } catch (error) {
      toastError(error, undefined, { context: 'Module unrelease failed.' });
    } finally {
      setModuleToUnrelease(null);
    }
  };

  if (outline.modules.length === 0) {
    return (
      <div className="rounded-2xl bg-brand-side px-5 py-8 text-center">
        <h3 className="text-sm font-semibold">No active modules available</h3>
        <p className="mt-1 text-xs text-gray-600">
          Only active modules and lessons are shown. If you expect content here, ask your course
          administrator to activate the modules.
        </p>
      </div>
    );
  }

  const moduleUnreleaseCount = moduleToUnrelease
    ? getReleasedEligibleStudentLessons(moduleToUnrelease).length
    : 0;

  return (
    <>
      {outline.modules.length > 1 && (
        <div className="mb-3 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              changeOpenModules(allOpen ? [] : outline.modules.map((module) => module.id));
            }}
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        </div>
      )}
      <ol className="space-y-3">
        {outline.modules.map((module) => {
          const expanded = openModules.includes(module.id);
          const lessonsId = `module-lessons-${module.id}`;
          const hasReleasedLessons = module.releasedCount > 0;
          const lessonsToRelease = countLessonsToRelease(module);

          return (
            <li key={module.id}>
              <section className="rounded-3xl bg-gray-50 p-2">
                <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 sm:px-3">
                  <button
                    type="button"
                    aria-label={`Lessons in ${module.title}`}
                    aria-expanded={expanded}
                    aria-controls={lessonsId}
                    onClick={() => {
                      toggleModule(module.id);
                    }}
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-3 rounded-xl px-1 py-1 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gray-50 text-brand-navy">
                      <ChevronDown
                        className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{module.title}</span>
                      <span className="block text-xs text-gray-600">
                        {module.releasableLessonCount === 0
                          ? 'No lessons to release yet'
                          : `${String(module.releasedCount)} of ${String(module.releasableLessonCount)} lessons released`}
                      </span>
                    </span>
                    <Badge
                      variant={
                        module.releaseState === 'ALL'
                          ? 'success'
                          : module.releaseState === 'PARTIAL'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {moduleReleaseLabel(module)}
                    </Badge>
                  </button>
                  <div className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
                    {lessonsToRelease > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="rounded-full text-brand-navy"
                        aria-label={`Release ${plural(lessonsToRelease, 'lesson')} in ${module.title}`}
                        disabled={actionsDisabled}
                        onClick={() => {
                          void releaseOneModule(module.id);
                        }}
                      >
                        Release {plural(lessonsToRelease, 'lesson')}
                      </Button>
                    )}
                    {hasReleasedLessons && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="rounded-full text-brand-navy"
                        aria-label={`Unrelease module ${module.title}`}
                        disabled={actionsDisabled}
                        onClick={() => {
                          setModuleToUnrelease(module);
                        }}
                      >
                        Unrelease module
                      </Button>
                    )}
                  </div>
                </div>
                {expanded && (
                  <ol id={lessonsId} className="px-3 py-2 sm:px-5">
                    {module.lessons.length > 0 ? (
                      module.lessons.map((lesson) => (
                        <li
                          key={lesson.id}
                          className="flex flex-wrap items-center gap-3 border-b border-gray-200 py-3 last:border-b-0"
                        >
                          <span className="min-w-0 flex-1">
                            {lessonHref ? (
                              <Link
                                to={lessonHref(lesson.id)}
                                className="block text-sm font-medium text-brand-navy underline-offset-2 hover:underline"
                              >
                                {lesson.title}
                              </Link>
                            ) : (
                              <span className="block text-sm font-medium">{lesson.title}</span>
                            )}
                            <span className="block text-xs text-gray-600">
                              {lesson.audience === 'TEACHER_ONLY'
                                ? 'Teacher only'
                                : lesson.releasedAt
                                  ? `Released ${formatDate(lesson.releasedAt)}`
                                  : 'Student lesson'}
                            </span>
                          </span>
                          {lesson.audience === 'TEACHER_ONLY' ? (
                            <Badge variant="neutral">Teacher only</Badge>
                          ) : (
                            <>
                              <Badge
                                variant={
                                  lesson.released
                                    ? 'success'
                                    : lesson.releasable
                                      ? 'neutral'
                                      : 'warning'
                                }
                              >
                                {lesson.released
                                  ? 'Released'
                                  : lesson.releasable
                                    ? 'Not released'
                                    : 'Not releasable'}
                              </Badge>
                              <LessonReleaseButton
                                deliveryId={deliveryId}
                                lesson={lesson}
                                disabled={actionsDisabled}
                              />
                            </>
                          )}
                        </li>
                      ))
                    ) : (
                      <li className="py-3 text-xs text-gray-600">No lessons in this module.</li>
                    )}
                  </ol>
                )}
              </section>
            </li>
          );
        })}
      </ol>
      <ConfirmDialog
        open={moduleToUnrelease !== null}
        tone="danger"
        title={`Unrelease ${plural(moduleUnreleaseCount, 'lesson')} in ${moduleToUnrelease?.title ?? 'this module'}?`}
        description={
          moduleUnreleaseCount === 1
            ? 'Students lose it, and its assignments and grades, until you release it again. Their work is kept.'
            : 'Students lose them, and their assignments and grades, until you release them again. Their work is kept.'
        }
        confirmLabel="Unrelease module"
        pending={unreleaseModule.isPending}
        pendingLabel="Unreleasing…"
        onConfirm={() => {
          void confirmModuleUnrelease();
        }}
        onCancel={() => {
          if (!unreleaseModule.isPending) setModuleToUnrelease(null);
        }}
      />
    </>
  );
}
