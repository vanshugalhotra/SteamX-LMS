import { ClipboardList, FileText, Layers, Pencil, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourseAssignmentTemplates } from '@/features/admin/assignment-templates/queries';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { BundleAssignmentList } from '../components/bundle/BundleAssignmentList';
import { BundleContents, type BundleContentsItem } from '../components/bundle/BundleContents';
import { BundleModuleSection } from '../components/bundle/BundleModuleSection';
import { CourseBannerFrame } from '../components/CourseBannerFrame';
import { buildCourseBundle, type BundleModule } from '../model/course-bundle';
import type { CourseOutline } from '../model/types';
import { useCourseOutline } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const COURSE_ASSIGNMENTS_ID = 'course-assignments';
const DETACHED_ASSIGNMENTS_ID = 'detached-assignments';
const moduleSectionId = (moduleId: string) => `module-${moduleId}`;

function CourseStatusNotice({ status }: { status: CourseOutline['course']['status'] }) {
  if (status === 'ACTIVE') return null;
  return status === 'DRAFT' ? (
    <Alert variant="warning" title="This course is a draft">
      Schools can’t get it yet. This is everything they would get if you published all of it.
    </Alert>
  ) : (
    <Alert variant="warning" title="This course is archived">
      New subscriptions can’t use it. This is its archived content, including anything you archived
      before the course.
    </Alert>
  );
}

function describeModule(module: BundleModule) {
  const assignmentCount = countAssignments([module, ...module.lessons]);
  return [
    module.lessons.length === 0
      ? 'No lessons to show in this module'
      : plural(module.lessons.length, 'lesson'),
    ...(assignmentCount > 0 ? [plural(assignmentCount, 'assignment')] : []),
  ].join(' · ');
}

function countAssignments(items: { assignments: AssignmentTemplateSummary[] }[]) {
  return items.reduce((total, item) => total + item.assignments.length, 0);
}

function Total({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </li>
  );
}

/** Assignments outside the modules. The heading stays outside the card, so it can't pass for one. */
function AssignmentGroup({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-23 space-y-3 pt-4 outline-none"
    >
      <div>
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-neutral-600">{description}</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-white">{children}</div>
    </section>
  );
}

function CourseBundleContent({
  outline,
  templates,
}: {
  outline: CourseOutline;
  templates: AssignmentTemplateSummary[];
}) {
  const { course } = outline;
  const { modules, courseAssignments, detachedAssignments } = buildCourseBundle(outline, templates);
  const lessons = modules.flatMap((module) => module.lessons);
  const assignmentCount = courseAssignments.length + countAssignments([...modules, ...lessons]);
  const isPublished = course.status === 'ACTIVE';
  const isArchived = course.status === 'ARCHIVED';
  const colorClass = isArchived
    ? 'bg-neutral-200'
    : COURSE_THUMBNAILS[courseThumbnailKey(course)].sky;

  const contents: BundleContentsItem[] = [
    ...modules.map((module, index) => ({
      id: moduleSectionId(module.id),
      number: index + 1,
      title: module.title,
      info: describeModule(module),
    })),
    ...(courseAssignments.length > 0
      ? [
          {
            id: COURSE_ASSIGNMENTS_ID,
            title: 'Course assignments',
            info: plural(courseAssignments.length, 'assignment'),
          },
        ]
      : []),
    ...(detachedAssignments.length > 0
      ? [
          {
            id: DETACHED_ASSIGNMENTS_ID,
            title: 'Linked to unpublished content',
            info: plural(detachedAssignments.length, 'assignment'),
          },
        ]
      : []),
  ];
  // A list of one is no help.
  const showContents = contents.length > 1;

  return (
    <>
      <CourseBannerFrame course={course}>
        <ul
          aria-label="Course totals"
          className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-semibold"
        >
          <Total icon={Layers} label={plural(modules.length, 'module')} />
          <Total icon={FileText} label={plural(lessons.length, 'lesson')} />
          <Total icon={ClipboardList} label={plural(assignmentCount, 'assignment')} />
        </ul>
        <div className="mt-6">
          <ButtonLink
            variant="secondary"
            className="rounded-full"
            to={PATHS.admin.courseCurriculum(course.id)}
          >
            <Pencil aria-hidden="true" />
            Edit curriculum
          </ButtonLink>
        </div>
      </CourseBannerFrame>
      <CourseStatusNotice status={course.status} />
      <div className={cn(showContents && 'grid gap-6 xl:grid-cols-[16rem_minmax(0,1fr)]')}>
        {showContents && <BundleContents items={contents} numberClass={colorClass} />}
        <div className="min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Modules and lessons</h2>
            {isPublished && (
              <p className="text-sm text-neutral-600">
                Only published content is shown. Students see a lesson once their teacher releases
                it.
              </p>
            )}
          </div>
          {modules.length === 0 && (
            <EmptyState
              icon={Layers}
              title={isPublished ? 'No published modules' : 'No modules to show'}
              description={
                isPublished
                  ? 'Schools with this course see no lessons until you publish a module.'
                  : undefined
              }
            />
          )}
          {modules.map((module, index) => (
            <BundleModuleSection
              key={module.id}
              id={moduleSectionId(module.id)}
              module={module}
              number={index + 1}
              info={describeModule(module)}
              colorClass={colorClass}
            />
          ))}
          {courseAssignments.length > 0 && (
            <AssignmentGroup
              id={COURSE_ASSIGNMENTS_ID}
              title="Course assignments"
              description="For the whole course, not one module or lesson."
            >
              <BundleAssignmentList label="Course assignments" assignments={courseAssignments} />
            </AssignmentGroup>
          )}
          {detachedAssignments.length > 0 && (
            <AssignmentGroup
              id={DETACHED_ASSIGNMENTS_ID}
              title="Linked to unpublished content"
              description="The lesson or module these assignments belong to is not part of this course view."
            >
              <Alert variant="warning" className="rounded-none border-x-0 border-t-0">
                Teachers can still use the published ones.
              </Alert>
              <BundleAssignmentList
                label="Assignments linked to unpublished content"
                assignments={detachedAssignments}
                showLink
              />
            </AssignmentGroup>
          )}
        </div>
      </div>
    </>
  );
}

/** Read-only view of what a school gets with the course; editing stays on the curriculum page. */
export function CoursePublishedPage() {
  const { id = '' } = useParams();
  const outline = useCourseOutline(id);
  usePageTitle('Published course', outline.data?.course.title ?? 'Courses & Lessons');
  const templates = useCourseAssignmentTemplates(id);
  const error = outline.error ?? templates.error;
  const retry = () => {
    void outline.refetch();
    void templates.refetch();
  };

  const renderContent = () => {
    if (outline.data && templates.data) {
      return (
        <>
          {error && <ErrorState error={error} onRetry={retry} />}
          <CourseBundleContent outline={outline.data} templates={templates.data} />
        </>
      );
    }
    if (error) {
      return (
        <RecordError
          resource="Course"
          error={error}
          backTo={PATHS.admin.courses}
          backLabel="Back to courses"
          onRetry={retry}
        />
      );
    }
    return (
      <div className="space-y-6" role="status" aria-label="Loading course">
        <Skeleton className="h-60" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  };

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[
          { label: 'Courses & Lessons', to: PATHS.admin.courses },
          {
            label: outline.data?.course.title ?? 'Course',
            to: PATHS.admin.courseCurriculum(id),
          },
          {
            label:
              !outline.data || outline.data.course.status === 'ACTIVE'
                ? 'Published course'
                : 'Full course',
          },
        ]}
      />
      {renderContent()}
    </div>
  );
}
