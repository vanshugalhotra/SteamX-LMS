/** The school report on screen. `SchoolReport` shows the same numbers on paper. */
import { BookOpen, ChevronDown, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { avatarTone } from '@/components/ui/avatar-tones';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDayMonthYear } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import {
  describeAttention,
  describeCourseNotes,
  describeTaught,
  type ReportAttention,
  type ReportCourse,
  type ReportDelivery,
  type ReportSubscription,
  type SchoolReport,
} from '../model/school-report';

function TaughtBar({
  taught,
  total,
  barClass,
}: {
  taught: number;
  total: number;
  /** Colour of the filled part, as a background class. */
  barClass: string;
}) {
  const percent = total === 0 ? 0 : (taught / total) * 100;
  return (
    <span
      aria-hidden="true"
      className="mt-1 block h-1.5 overflow-hidden rounded-full bg-neutral-200"
    >
      <span
        className={cn('block h-full rounded-full', barClass)}
        style={{ width: `${String(percent)}%` }}
      />
    </span>
  );
}

function Summary({ totals, hasPeriod }: { totals: SchoolReport['totals']; hasPeriod: boolean }) {
  const stats: {
    label: string;
    value: string;
    note?: string;
    icon: IconName;
    tint: string;
  }[] = [
    {
      label: 'Students',
      value: totals.students.toLocaleString(),
      icon: 'students',
      tint: 'bg-teal-100',
    },
    {
      label: 'Teachers',
      value: totals.teachers.toLocaleString(),
      icon: 'teachers',
      tint: 'bg-coral-100',
    },
    {
      label: 'Classes',
      value: totals.classSections.toLocaleString(),
      icon: 'classes',
      tint: 'bg-yellow-100',
    },
    {
      label: 'Active courses',
      value: totals.courses.active.toLocaleString(),
      note: describeCourseNotes(totals.courses),
      icon: 'courses',
      tint: 'bg-blue-100',
    },
    {
      label: 'Lessons taught',
      value: describeTaught(totals),
      note: hasPeriod ? `${totals.taughtInPeriod.toLocaleString()} in this period` : undefined,
      icon: 'deliveries',
      tint: 'bg-magenta-100',
    },
  ];

  return (
    <dl
      aria-label="Summary"
      className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_1fr_1fr_1.3fr_1.5fr]"
    >
      {stats.map(({ label, value, note, icon, tint }) => (
        <div
          key={label}
          className={cn(
            'flex items-start gap-3 rounded-lg px-3 py-3 text-neutral-900 max-lg:last:col-span-2 sm:px-4',
            tint,
          )}
        >
          <PortalIcon name={icon} className="mt-0.5 size-6 shrink-0" />
          <div className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-xs text-neutral-700">
              {label}
              {note && <span className="block">{note}</span>}
            </dt>
            <dd className="font-heading text-lg leading-tight font-semibold text-heading tabular-nums">
              {value}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function Attention({ items }: { items: ReportAttention[] }) {
  return (
    <section
      aria-labelledby="report-attention"
      className="flex gap-3 rounded-lg border border-warning/30 bg-warning-tint px-4 py-3 text-sm"
    >
      <TriangleAlert
        className="size-5 shrink-0 text-warning"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <h2 id="report-attention" className="font-sans font-semibold">
          Needs attention today ({plural(items.length, 'item')})
        </h2>
        <ul className="mt-1 gap-x-8 space-y-1 lg:columns-2">
          {items.map((item) => {
            const { subject, problem } = describeAttention(item);
            return (
              <li
                key={`${item.reason} ${subject} ${item.endDate ?? ''}`}
                className="break-inside-avoid wrap-anywhere text-neutral-800"
              >
                <span className="font-medium text-neutral-900">{subject}:</span> {problem}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function SubscriptionLine({ subscription }: { subscription: ReportSubscription }) {
  const { startDate, endDate, status } = subscription;
  return (
    <li className="flex items-center gap-2">
      {status === 'UPCOMING' ? (
        <Badge dot variant="info">
          Not started
        </Badge>
      ) : (
        <StatusBadge status={status === 'ACTIVE' ? 'Active' : 'Expired'} />
      )}
      <span>
        {formatDayMonthYear(startDate)} to {formatDayMonthYear(endDate)}
      </span>
    </li>
  );
}

/** The header and every row use the same columns, so they line up. Below 768px a row stacks. */
const rowClass =
  'px-4 md:grid md:grid-cols-[1.4fr_1.6fr_5rem_1.5fr_8rem] md:items-center md:gap-x-6';

function DeliveryRow({
  delivery,
  hasPeriod,
  barClass,
}: {
  delivery: ReportDelivery;
  hasPeriod: boolean;
  barClass: string;
}) {
  const { id, label, academicYear, status, teachers, studentCount, lastTaughtOn } = delivery;
  return (
    <li className={cn(rowClass, 'py-2.5 text-sm max-md:space-y-1')}>
      <div className="min-w-0">
        <Link
          to={PATHS.admin.deliveryTeachers(id)}
          className="rounded-sm font-semibold wrap-anywhere text-neutral-900 underline-offset-4 hover:underline"
        >
          {label}
        </Link>
        <span className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
          {academicYear}
          {status === 'INACTIVE' && <StatusBadge status="Inactive" />}
        </span>
      </div>
      <p className="min-w-0 wrap-anywhere text-neutral-700">
        {teachers.length > 0 ? teachers.join(', ') : 'No teacher assigned'}
      </p>
      <p className="text-neutral-700 tabular-nums">
        {studentCount.toLocaleString()}
        <span className="md:sr-only"> {studentCount === 1 ? 'student' : 'students'}</span>
      </p>
      <div>
        <p className="text-neutral-900 tabular-nums">
          <span className="md:sr-only">Lessons taught: </span>
          {describeTaught(delivery)}
          {hasPeriod && (
            <span className="text-xs text-neutral-600">
              {' '}
              {delivery.taughtInPeriod} in this period
            </span>
          )}
        </p>
        <TaughtBar taught={delivery.taught} total={delivery.total} barClass={barClass} />
      </div>
      <p className="text-neutral-700">
        <span className="md:sr-only">Last taught: </span>
        {lastTaughtOn ? formatDayMonthYear(lastTaughtOn) : 'Not yet'}
      </p>
    </li>
  );
}

/** Modules down, deliveries across, so classes on the same course are easy to compare. */
function ModuleTable({
  course: { title, modules, deliveries },
  barClass,
}: {
  course: ReportCourse;
  barClass: string;
}) {
  return (
    <details className="group border-t border-border">
      <summary className="flex cursor-pointer list-none items-center gap-1 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary-tint focus-visible:-outline-offset-2 pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        Lessons by module
        <span className="sr-only"> in {title}</span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div
        role="region"
        aria-label={`Lessons by module in ${title}`}
        // Focusable, so the keyboard can scroll it.
        tabIndex={0}
        className="overflow-x-auto focus-visible:-outline-offset-2"
      >
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs text-neutral-600">
            <tr>
              <th scope="col" className="min-w-40 px-4 py-2 font-medium">
                Module
              </th>
              {deliveries.map(({ id, label }) => (
                <th key={id} scope="col" className="min-w-28 px-4 py-2 font-medium wrap-anywhere">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {modules.map((module, index) => (
              <tr key={module.id}>
                <th scope="row" className="px-4 py-2 font-normal wrap-anywhere text-neutral-900">
                  {index + 1}. {module.title}
                </th>
                {deliveries.map((delivery) => {
                  const progress = delivery.modules.find(({ moduleId }) => moduleId === module.id);
                  return (
                    <td key={delivery.id} className="px-4 py-2 text-neutral-700 tabular-nums">
                      {progress && progress.total > 0 ? (
                        <>
                          {progress.taught} of {progress.total}
                          <TaughtBar {...progress} barClass={barClass} />
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function CourseCard({ course, hasPeriod }: { course: ReportCourse; hasPeriod: boolean }) {
  const { id, title, subscriptions, activeDeliveries, maxDeliveries, modules, deliveries } = course;
  const tone = avatarTone(id);
  return (
    <article className="overflow-hidden rounded-lg border border-border bg-white">
      <header
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 text-sm text-neutral-900',
          tone.tint,
        )}
      >
        <div className="min-w-0">
          <h3 className="text-base font-semibold wrap-anywhere">{title}</h3>
          <p className="text-neutral-700">
            Active deliveries: {activeDeliveries}
            {maxDeliveries !== null && ` of ${String(maxDeliveries)} allowed`}
          </p>
        </div>
        {subscriptions.length === 0 ? (
          <p className="text-neutral-700">No subscription in this period</p>
        ) : (
          <ul aria-label="Subscriptions" className="space-y-1">
            {subscriptions.map((subscription) => (
              <SubscriptionLine key={subscription.id} subscription={subscription} />
            ))}
          </ul>
        )}
      </header>
      {deliveries.length === 0 ? (
        <p className="px-4 py-3 text-sm text-neutral-600">No deliveries to show.</p>
      ) : (
        <>
          {/* Visual only: every cell says what it is. */}
          <div
            aria-hidden="true"
            className={cn(
              rowClass,
              'border-b border-border py-2 text-xs font-medium text-neutral-600 max-md:hidden',
            )}
          >
            <span>Delivery</span>
            <span>Teachers</span>
            <span>Students</span>
            <span>Lessons taught</span>
            <span>Last taught</span>
          </div>
          <ul className="divide-y divide-border">
            {deliveries.map((delivery) => (
              <DeliveryRow
                key={delivery.id}
                delivery={delivery}
                hasPeriod={hasPeriod}
                barClass={tone.accent}
              />
            ))}
          </ul>
          {modules.length > 0 ? (
            <ModuleTable course={course} barClass={tone.accent} />
          ) : (
            <p className="border-t border-border px-4 py-2.5 text-sm text-neutral-600">
              This course has no lessons yet.
            </p>
          )}
        </>
      )}
    </article>
  );
}

export function SchoolReportView({
  report: { totals, attention, courses },
  hasPeriod,
}: {
  report: SchoolReport;
  /** The dates are limited, so show what was taught in them too. */
  hasPeriod: boolean;
}) {
  return (
    <div className="space-y-5">
      <Summary totals={totals} hasPeriod={hasPeriod} />
      {attention.length > 0 && <Attention items={attention} />}
      <section aria-labelledby="report-courses" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 id="report-courses" className="text-lg font-semibold">
            Courses and teaching
          </h2>
          <p className="text-sm text-neutral-600">
            Lessons that teachers marked as taught{hasPeriod && '. Totals are as of today'}.
          </p>
        </div>
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={hasPeriod ? 'No courses in this period' : 'No courses yet'}
            description={
              hasPeriod
                ? 'Pick other dates, or "Any time" to see everything.'
                : 'Courses show here once the school has a subscription.'
            }
          />
        ) : (
          courses.map((course) => (
            <CourseCard key={course.id} course={course} hasPeriod={hasPeriod} />
          ))
        )}
      </section>
    </div>
  );
}
