/** What one school subscribed to and how far teaching has got, on paper. `SchoolReportView` is the screen. */
import { Fragment } from 'react';
import {
  reportCellClass,
  reportHeadClass,
  ReportPage,
  ReportSummary,
  reportTableClass,
} from '@/components/ReportPage';
import { formatDayMonthYear } from '@/lib/date-helper';
import { plural } from '@/lib/plural';
import { splitColumns } from '@/lib/split-columns';
import {
  describeAttention,
  describeCourseNotes,
  describePeriod,
  describeTaught,
  type ReportCourse,
  type ReportDelivery,
  type ReportPeriod,
  type SchoolReport as SchoolReportData,
} from '../model/school-report';

/** What fits across A4 beside the module names. */
const DELIVERIES_PER_TABLE = 6;

const SUBSCRIPTION_STATUS = { UPCOMING: 'not started', ACTIVE: 'active', EXPIRED: 'ended' };

const headingClass = 'break-after-avoid text-base font-semibold text-neutral-900';
const nameClass = 'font-semibold text-neutral-900';
const noteClass = 'block text-xs font-normal text-neutral-600';

function DeliveryNote({ academicYear, status }: ReportDelivery) {
  return (
    <span className={noteClass}>
      {academicYear}
      {status === 'INACTIVE' && ', inactive'}
    </span>
  );
}

function TeachingProgress({ courses, hasPeriod }: { courses: ReportCourse[]; hasPeriod: boolean }) {
  const taughtCourses = courses.filter(({ deliveries }) => deliveries.length > 0);
  return (
    <section className="space-y-2">
      <h2 className={headingClass}>Teaching progress</h2>
      <p className="break-after-avoid text-xs text-neutral-600">
        Lessons that teachers marked as taught{hasPeriod && '. Totals are as of today'}.
      </p>
      {taughtCourses.length === 0 ? (
        <p>No deliveries to show.</p>
      ) : (
        <table className={reportTableClass}>
          <thead>
            <tr>
              <th className={`${reportHeadClass} w-44`}>Delivery</th>
              <th className={reportHeadClass}>Teachers</th>
              <th className={reportHeadClass}>Students</th>
              {hasPeriod && <th className={reportHeadClass}>Taught in period</th>}
              <th className={reportHeadClass}>{hasPeriod ? 'Taught in total' : 'Taught'}</th>
              <th className={reportHeadClass}>Last taught</th>
            </tr>
          </thead>
          <tbody>
            {taughtCourses.map((course) => (
              <Fragment key={course.id}>
                <tr className="break-after-avoid">
                  <td colSpan={hasPeriod ? 6 : 5} className={`${reportCellClass} ${nameClass}`}>
                    {course.title}
                  </td>
                </tr>
                {course.deliveries.map((delivery) => (
                  <tr key={delivery.id}>
                    <td className={`${reportCellClass} pl-5`}>
                      {delivery.label}
                      <DeliveryNote {...delivery} />
                    </td>
                    <td className={reportCellClass}>{delivery.teachers.join(', ') || '—'}</td>
                    <td className={reportCellClass}>{delivery.studentCount}</td>
                    {hasPeriod && <td className={reportCellClass}>{delivery.taughtInPeriod}</td>}
                    <td className={`${reportCellClass} whitespace-nowrap`}>
                      {describeTaught(delivery)}
                    </td>
                    <td className={`${reportCellClass} whitespace-nowrap`}>
                      {delivery.lastTaughtOn ? formatDayMonthYear(delivery.lastTaughtOn) : '—'}
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function CourseDetails({ course }: { course: ReportCourse }) {
  const { subscriptions, activeDeliveries, maxDeliveries, modules, deliveries } = course;
  return (
    <section className="space-y-2">
      <div className="print-together break-after-avoid space-y-0.5">
        <h3 className="font-semibold text-neutral-900">{course.title}</h3>
        {subscriptions.length === 0 && <p>No subscription in this period.</p>}
        {subscriptions.map(({ id, startDate, endDate, status }) => (
          <p key={id}>
            Subscription: {formatDayMonthYear(startDate)} to {formatDayMonthYear(endDate)} (
            {SUBSCRIPTION_STATUS[status]})
          </p>
        ))}
        <p>
          Active deliveries: {activeDeliveries}
          {maxDeliveries !== null && ` of ${String(maxDeliveries)} allowed`}
        </p>
        {deliveries.length > 0 && modules.length === 0 && <p>This course has no lessons yet.</p>}
      </div>
      {modules.length > 0 &&
        splitColumns(deliveries, DELIVERIES_PER_TABLE).map((columns) => (
          <table key={columns[0].id} className={`${reportTableClass} table-fixed`}>
            <thead>
              <tr>
                <th className={`${reportHeadClass} w-52`}>Lessons taught by module</th>
                {columns.map((delivery) => (
                  <th key={delivery.id} className={`${reportHeadClass} wrap-anywhere`}>
                    {delivery.label}
                    <DeliveryNote {...delivery} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((module, index) => (
                <tr key={module.id}>
                  <td className={reportCellClass}>
                    {index + 1}. {module.title}
                  </td>
                  {columns.map((delivery) => {
                    const progress = delivery.modules.find(
                      ({ moduleId }) => moduleId === module.id,
                    );
                    return (
                      <td key={delivery.id} className={reportCellClass}>
                        {progress && progress.total > 0
                          ? `${String(progress.taught)} of ${String(progress.total)}`
                          : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </section>
  );
}

export function SchoolReport({
  report: { school, totals, attention, courses },
  period,
}: {
  report: SchoolReportData;
  period: ReportPeriod;
}) {
  const hasPeriod = period.from !== '' || period.to !== '';
  const contact = [school.contactName, school.contactPhone, school.contactEmail]
    .filter(Boolean)
    .join(', ');

  return (
    <ReportPage
      schoolName={school.name}
      title="School report"
      subtitle={school.status === 'INACTIVE' ? 'This school is inactive' : 'Courses and teaching'}
      facts={[
        ['School code', school.code],
        ['Location', `${school.city}, ${school.state}`],
        ...(contact ? [['Contact', contact] as [string, string]] : []),
        ['Period', describePeriod(period)],
      ]}
    >
      <ReportSummary
        items={[
          ['Students', String(totals.students)],
          ['Teachers', String(totals.teachers)],
          ['Classes', String(totals.classSections)],
          ['Active courses', String(totals.courses.active), describeCourseNotes(totals.courses)],
          [
            'Lessons taught',
            describeTaught(totals),
            hasPeriod ? `${String(totals.taughtInPeriod)} in this period` : undefined,
          ],
        ]}
      />
      {attention.length > 0 && (
        <section className="space-y-2">
          <h2 className={headingClass}>
            Needs attention today ({plural(attention.length, 'item')})
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            {attention.map((item) => {
              const { subject, problem } = describeAttention(item);
              return (
                <li key={`${item.reason} ${subject} ${item.endDate ?? ''}`}>
                  <span className={nameClass}>{subject}:</span> {problem}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <TeachingProgress courses={courses} hasPeriod={hasPeriod} />
      <section className="space-y-5">
        <h2 className={headingClass}>Course details</h2>
        {courses.length === 0 ? (
          <p>No courses in this period.</p>
        ) : (
          courses.map((course) => <CourseDetails key={course.id} course={course} />)
        )}
      </section>
    </ReportPage>
  );
}
