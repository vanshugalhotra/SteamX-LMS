import { useState } from 'react';
import { Archive, ArrowRight, BookOpen, Check, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/date-helper';
import {
  getAllowedCourseStatusTransitions,
  getCourseStatusActionLabel,
  type CourseStatusTransition,
} from '../model/status-transitions';
import { useCourseOutline, useDeleteCourse } from '../queries';
import type { Course } from '../model/types';
import { courseStatuses } from '../config/courses.config';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { CourseStatusDialog } from './CourseStatusDialog';

export function CourseCard({ course }: { course: Course }) {
  const navigate = useNavigate();
  const [nextStatus, setNextStatus] = useState<CourseStatusTransition | null>(null);
  const remove = useDeleteCourse();
  const [deleting, setDeleting] = useState(false);
  const {
    data: outline,
    isPending: isOutlinePending,
    isError: isOutlineError,
  } = useCourseOutline(course.id);
  const updatedAt = formatDate(course.updatedAt);
  const moduleCount = outline?.modules.length;
  const lessonCount = outline?.modules.reduce((total, module) => total + module.lessons.length, 0);

  return (
    <article className="relative isolate overflow-hidden rounded-3xl bg-white shadow-md transition-shadow hover:shadow-lg">
      <div className="relative">
        <div
          aria-hidden="true"
          className={cn(
            'relative grid h-24 place-items-center overflow-hidden',
            courseStatuses[course.status].bannerClass,
          )}
        >
          <span className="absolute -left-5 top-8 size-20 rounded-full bg-white/25" />
          <span className="absolute -right-3 -top-4 size-14 rounded-full bg-white/20" />
          <BookOpen className="relative size-9 text-indigo-950" />
        </div>
        <div className="absolute right-3 top-3 z-10 rounded-lg bg-white shadow-sm">
          <ActionMenu
            label={`Actions for ${course.title}`}
            actions={[
              {
                label: 'Edit course',
                icon: Pencil,
                onSelect: () => {
                  void navigate(PATHS.admin.courseEdit(course.id));
                },
              },
              ...getAllowedCourseStatusTransitions(course.status).map((status) => ({
                label: getCourseStatusActionLabel(status, course.status),
                icon: status === 'ACTIVE' ? Check : Archive,
                danger: status === 'ARCHIVED',
                onSelect: () => {
                  setNextStatus(status);
                },
              })),
              {
                label: 'Delete',
                icon: Trash2,
                danger: true,
                onSelect: () => {
                  setDeleting(true);
                },
              },
            ]}
          />
        </div>
      </div>
      <div className="flex min-h-48 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-sm font-semibold">
            <Link
              to={PATHS.admin.courseCurriculum(course.id)}
              className={cn(stretchedLinkClass, 'truncate')}
            >
              {course.title}
            </Link>
          </h2>
          <CourseStatusBadge status={course.status} />
        </div>
        <p className="line-clamp-2 min-h-8 text-[11px] text-gray-600">
          {course.description ?? 'No description'}
        </p>
        <p className="text-[11px] text-gray-600">Updated {updatedAt}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3">
          <p className="text-[11px] text-gray-600">
            {isOutlinePending
              ? 'Loading counts…'
              : isOutlineError || moduleCount === undefined || lessonCount === undefined
                ? 'Counts unavailable'
                : `${String(moduleCount)} ${moduleCount === 1 ? 'module' : 'modules'} · ${String(lessonCount)} ${lessonCount === 1 ? 'lesson' : 'lessons'}`}
          </p>
          {/* The title link covers the card, so this is only a visual cue. */}
          <span
            aria-hidden="true"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-950"
          >
            View curriculum
            <ArrowRight className="size-3.5" />
          </span>
        </div>
      </div>
      {nextStatus && (
        <CourseStatusDialog
          course={course}
          nextStatus={nextStatus}
          onClose={() => {
            setNextStatus(null);
          }}
        />
      )}
      <DeleteDialog
        open={deleting}
        resource="Course"
        name={course.title}
        description="Only a course with no modules, subscriptions, deliveries or assignment templates can be deleted."
        inUseMessage="This course has modules, subscriptions, deliveries or assignment templates, so it cannot be deleted. Archive it instead."
        onDelete={() => remove.mutateAsync(course.id)}
        onClose={() => {
          setDeleting(false);
        }}
      />
    </article>
  );
}
