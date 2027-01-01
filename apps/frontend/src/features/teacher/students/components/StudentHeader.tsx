/** Top of a student's page: who this is, and how they are doing in the delivery at a glance. */
import type { ReactNode } from 'react';
import { PrintButton } from '@/components/PrintButton';
import type { CourseThumbnailStyle } from '@/components/course/course-thumbnails';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { PageTips } from '@/components/ui/page-tips';
import { SteamxIdCell } from '@/features/admin/users/components/SteamxIdCell';
import type { Delivery, StudentProgressDetail } from '@/features/deliveries/model/types';
import { formatPercent } from '@/features/teacher/assignments/model/roster';
import { StudentReport } from '@/features/teacher/reports/components/StudentReport';
import { cn } from '@/lib/utils';

const TIPS = [
  'This page counts released lessons, published assignments and anything already graded.',
  'The average counts graded work only.',
  'The printed report card leaves out quiz scores the student cannot see yet, so its average can differ.',
];

function Stat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="min-w-0 bg-white px-4 py-3 sm:px-6 sm:py-4">
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="mt-0.5">
        <span className="font-heading text-lg font-semibold text-heading">{value}</span>
        {children}
      </dd>
    </div>
  );
}

export function StudentHeader({
  delivery,
  student,
  colors,
}: {
  /** Undefined until it loads; the printed card needs it. */
  delivery: Delivery | undefined;
  student: StudentProgressDetail;
  /** Colours of the course. Undefined until the delivery loads. */
  colors: CourseThumbnailStyle | undefined;
}) {
  const { name, classSection, assignments, lessons } = student;
  const percents = assignments.flatMap(({ gradePercent }) =>
    gradePercent === null ? [] : [gradePercent],
  );
  const average = percents.reduce((total, percent) => total + percent, 0) / percents.length;
  const toGrade = assignments.filter(({ status }) => status === 'SUBMITTED').length;
  const overdue = assignments.filter(({ isOverdue }) => isOverdue).length;
  const completed = lessons.filter((lesson) => lesson.completed).length;

  return (
    <header className="overflow-hidden rounded-lg border border-border bg-white">
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-4 p-4 text-neutral-900 sm:p-6',
          colors?.sky ?? 'bg-neutral-100',
        )}
      >
        <div className="flex min-w-0 items-center gap-4">
          {/* White keeps the avatar visible on a course of the same colour. */}
          <AvatarInitial name={name} colorId={student.id} size="lg" className="ring-4 ring-white" />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h1 className="min-w-0 text-xl font-semibold wrap-anywhere">{name}</h1>
              <PageTips tips={TIPS} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm">
              <span>
                {classSection.className} - {classSection.sectionName}
              </span>
              <SteamxIdCell steamxId={student.steamxId} />
            </p>
            {delivery && <p className="text-sm wrap-anywhere">{delivery.displayName}</p>}
          </div>
        </div>
        {delivery && (
          <PrintButton fileName={`Report card - ${name} - ${delivery.displayName}`}>
            <StudentReport delivery={delivery} student={student} />
          </PrintButton>
        )}
      </div>
      <dl aria-label="Student summary" className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
        <Stat
          label="Average grade"
          value={percents.length === 0 ? 'No grades yet' : formatPercent(average)}
        />
        <Stat label="Graded" value={`${String(percents.length)} of ${String(assignments.length)}`}>
          {toGrade > 0 && (
            <span className="block text-sm text-neutral-700">{toGrade} waiting for a grade</span>
          )}
        </Stat>
        <Stat label="Overdue" value={overdue === 0 ? 'None' : String(overdue)} />
        <Stat
          label="Lessons completed"
          value={
            lessons.length === 0
              ? 'None released'
              : `${String(completed)} of ${String(lessons.length)}`
          }
        />
      </dl>
    </header>
  );
}
