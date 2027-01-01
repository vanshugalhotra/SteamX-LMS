import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, ChevronDown, EyeOff, Layers } from 'lucide-react';
import { toast } from 'sonner';
import { CourseTint } from '@/components/course/CourseTint';
import type { CourseThumbnailStyle } from '@/components/course/course-thumbnails';
import { ActionMenu } from '@/components/ui/action-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDate } from '@/lib/date-helper';
import { plural } from '@/lib/plural';
import { toastError } from '@/lib/toast-error';
import { cn } from '@/lib/utils';
import { getStudentLessonReleaseProgress } from '../model/release-progress';
import { useReleaseDeliveryModule, useUnreleaseDeliveryModule } from '../queries';
import type { ReleaseLesson, ReleaseModule, ReleaseOutlineResponse } from '../model/types';
import { DeliveryStudentLessonProgress } from './DeliveryStudentLessonProgress';
import { LessonReleaseButton } from './LessonReleaseButton';
import { LessonTaughtControl } from './LessonTaughtControl';

/** The header and the controls share these widths, so each control sits under its name. */
const taughtColumnClass = 'sm:w-44 sm:shrink-0';
const releasedColumnClass = 'flex w-14 shrink-0 justify-center';

function describeModuleRelease({ releasedCount, releasableLessonCount }: ReleaseModule) {
  if (releasableLessonCount === 0) return 'No lessons to release yet';
  return `${String(releasedCount)} of ${plural(releasableLessonCount, 'lesson')} released`;
}

function describeLesson({ audience, released, releasedAt, releasable }: ReleaseLesson) {
  if (audience === 'TEACHER_ONLY') return 'Teachers only';
  if (released) return releasedAt ? `Released ${formatDate(releasedAt)}` : 'Released';
  return releasable ? 'Not released' : 'Can’t be released';
}

function describeTaught(modules: ReleaseModule[]) {
  const taught = modules.reduce((sum, module) => sum + module.taughtCount, 0);
  const total = modules.reduce((sum, module) => sum + module.lessons.length, 0);
  return `${String(taught)} of ${plural(total, 'lesson')} taught`;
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
  /** The course's own colours, for the numbers and progress bars. */
  colors: Pick<CourseThumbnailStyle, 'sky' | 'bar'>;
  /** Also stops unreleasing and the taught marks. The page explains why, in DeliveryBlockedNotice. */
  releaseDisabled?: boolean;
  /** When set, lesson titles link to this URL (teacher lesson viewer). */
  lessonHref?: (lessonId: string) => string;
}

export function DeliveryReleaseOutline({
  deliveryId,
  outline,
  colors,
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
  /** Only this one gets the blue button, so the next step stands out. */
  const nextModuleId = outline.modules.find((module) => countLessonsToRelease(module) > 0)?.id;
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
      <EmptyState
        icon={Layers}
        title="No active modules available"
        description="Only active modules and lessons are shown. If you expect content here, ask your course administrator to activate the modules."
      />
    );
  }

  const moduleUnreleaseCount = moduleToUnrelease
    ? getReleasedEligibleStudentLessons(moduleToUnrelease).length
    : 0;

  return (
    <>
      <section
        aria-label="Lesson progress"
        className="relative isolate mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 overflow-hidden rounded-lg border border-border p-4 sm:px-5"
      >
        <CourseTint className={colors.sky} />
        <div className="min-w-0 flex-1 basis-60">
          <DeliveryStudentLessonProgress
            {...getStudentLessonReleaseProgress(outline)}
            barClass={colors.bar}
          />
          <p className="mt-2 text-sm text-neutral-700">{describeTaught(outline.modules)}</p>
        </div>
        {outline.modules.length > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              changeOpenModules(allOpen ? [] : outline.modules.map((module) => module.id));
            }}
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        )}
      </section>

      <ol aria-label="Course modules" className="space-y-4">
        {outline.modules.map((module, index) => {
          const expanded = openModules.includes(module.id);
          const lessonsId = `module-lessons-${module.id}`;
          const lessonsToRelease = countLessonsToRelease(module);
          const allReleased = module.releaseState === 'ALL' && module.releasableLessonCount > 0;

          return (
            <li key={module.id} className="rounded-lg border border-border bg-white">
              <div
                className={cn(
                  'relative isolate flex flex-wrap items-center gap-x-4 gap-y-1 overflow-hidden p-3 sm:flex-nowrap sm:px-4',
                  expanded ? 'rounded-t-lg' : 'rounded-lg',
                )}
              >
                <CourseTint className={colors.sky} />
                <button
                  type="button"
                  aria-label={`Lessons in ${module.title}`}
                  aria-expanded={expanded}
                  aria-controls={expanded ? lessonsId : undefined}
                  onClick={() => {
                    toggleModule(module.id);
                  }}
                  className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <ChevronDown
                    className={cn(
                      'size-5 shrink-0 text-neutral-500 transition-transform group-hover:text-neutral-900 motion-reduce:transition-none',
                      !expanded && '-rotate-90',
                    )}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-lg text-sm font-semibold text-neutral-900 tabular-nums',
                      allReleased ? 'bg-white text-success' : colors.sky,
                    )}
                  >
                    {allReleased ? <Check className="size-5" strokeWidth={2.5} /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold wrap-anywhere text-neutral-900">
                      {module.title}
                    </span>
                    <span className="block text-xs text-neutral-600">
                      {describeModuleRelease(module)}
                      {module.lessons.length > 0 && ` · ${describeTaught([module])}`}
                    </span>
                  </span>
                  {module.releasableLessonCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-white max-md:hidden"
                    >
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          allReleased ? 'bg-success' : colors.bar,
                        )}
                        style={{
                          width: `${String((module.releasedCount / module.releasableLessonCount) * 100)}%`,
                        }}
                      />
                    </span>
                  )}
                </button>
                {/* A fixed width, so the buttons and bars line up from module to module. On phones the
                    release button moves below the title. */}
                <div className="flex shrink-0 items-center gap-2 max-sm:contents sm:w-46 sm:justify-end">
                  {lessonsToRelease > 0 && (
                    <div className="max-sm:order-last max-sm:basis-full max-sm:pl-21">
                      <Button
                        type="button"
                        variant={module.id === nextModuleId ? 'default' : 'secondary'}
                        size="sm"
                        aria-label={`Release ${plural(lessonsToRelease, 'lesson')} in ${module.title}`}
                        disabled={actionsDisabled}
                        onClick={() => {
                          void releaseOneModule(module.id);
                        }}
                      >
                        Release {plural(lessonsToRelease, 'lesson')}
                      </Button>
                    </div>
                  )}
                  {module.releasedCount > 0 ? (
                    <ActionMenu
                      label={`Actions for ${module.title}`}
                      actions={[
                        {
                          label: 'Unrelease module',
                          icon: EyeOff,
                          danger: true,
                          disabled: actionsDisabled,
                          onSelect: () => {
                            setModuleToUnrelease(module);
                          },
                        },
                      ]}
                    />
                  ) : (
                    <span className="size-9 max-sm:hidden" />
                  )}
                </div>
              </div>
              {expanded && (
                <div id={lessonsId} className="border-t border-border">
                  {module.lessons.length === 0 ? (
                    <p className="px-5 py-4 text-sm text-neutral-600">No lessons in this module.</p>
                  ) : (
                    <>
                      <div
                        aria-hidden="true"
                        className="flex gap-3 bg-neutral-50 py-2 pr-4 pl-12 text-xs font-medium text-neutral-600 sm:pr-6 sm:pl-25"
                      >
                        <span className="flex-1">Lesson</span>
                        <span className={cn(taughtColumnClass, 'max-sm:hidden')}>Taught</span>
                        <span className={releasedColumnClass}>Released</span>
                      </div>
                      <ol className="divide-y divide-border border-t border-border">
                        {module.lessons.map((lesson, lessonIndex) => (
                          <LessonRow
                            key={lesson.id}
                            lesson={lesson}
                            number={lessonIndex + 1}
                            href={lessonHref?.(lesson.id)}
                          >
                            {/* On phones it moves below the title. */}
                            <div
                              className={cn(
                                taughtColumnClass,
                                'relative z-10 max-sm:order-last max-sm:basis-full max-sm:pl-9',
                              )}
                            >
                              <LessonTaughtControl
                                deliveryId={deliveryId}
                                lesson={lesson}
                                disabled={releaseDisabled}
                              />
                            </div>
                            <div className={cn(releasedColumnClass, 'relative z-10')}>
                              <LessonReleaseButton
                                deliveryId={deliveryId}
                                lesson={lesson}
                                disabled={actionsDisabled}
                                asSwitch
                              />
                            </div>
                          </LessonRow>
                        ))}
                      </ol>
                    </>
                  )}
                </div>
              )}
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

function LessonRow({
  lesson,
  number,
  href,
  children,
}: {
  lesson: ReleaseLesson;
  number: number;
  href: string | undefined;
  /** The taught control and the release switch. Each needs z-10 to stay above the row's link. */
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        'relative isolate flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-4 pl-3 last:rounded-b-lg sm:flex-nowrap sm:pr-6 sm:pl-12',
        href && 'transition-colors hover:bg-neutral-50 motion-reduce:transition-none',
      )}
    >
      {/* Under the module number. */}
      <span className="w-6 shrink-0 text-center text-sm text-neutral-500 tabular-nums sm:w-10">
        <span className="sr-only">Lesson </span>
        {number}
      </span>
      <div className="min-w-0 flex-1">
        {href ? (
          <Link
            to={href}
            className={cn(
              stretchedLinkClass,
              'text-sm font-medium wrap-anywhere text-neutral-900 focus-visible:after:-outline-offset-2',
            )}
          >
            {lesson.title}
          </Link>
        ) : (
          <span className="block text-sm font-medium wrap-anywhere">{lesson.title}</span>
        )}
        <span
          className={cn('block text-xs', lesson.released ? 'text-success-ink' : 'text-neutral-600')}
        >
          {describeLesson(lesson)}
        </span>
      </div>
      {children}
    </li>
  );
}
