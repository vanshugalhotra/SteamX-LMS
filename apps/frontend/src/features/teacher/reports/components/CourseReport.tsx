/** All students against all assignments of one delivery. */
import type { Delivery, DeliveryGrades } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import { cellLabel, gradeLabel, splitColumns } from '../model/report-text';
import { reportCellClass, reportHeadClass, ReportPage, reportTableClass } from './ReportPage';

/** What fits across A4 landscape beside the names and averages. */
const ASSIGNMENTS_PER_TABLE = 8;

export function CourseReport({
  delivery,
  grades: { students, assignments, classAverage },
  className,
}: {
  delivery: Delivery;
  grades: DeliveryGrades;
  /** The class the grades are limited to. */
  className?: string;
}) {
  const parts = splitColumns(assignments, ASSIGNMENTS_PER_TABLE);

  return (
    <ReportPage
      title="Course grades"
      delivery={delivery}
      facts={[
        ['Class', className ?? 'All classes'],
        ['Students', String(students.length)],
        ['Class average', classAverage ? gradeLabel(classAverage) : 'No grades yet'],
      ]}
    >
      {parts.map((columns, index) => (
        <section key={columns[0].id} className={cn('space-y-2', index > 0 && 'break-before-page')}>
          {parts.length > 1 && (
            <h2 className="text-sm font-semibold text-black">
              Assignments, part {index + 1} of {parts.length}
            </h2>
          )}
          <table className={`${reportTableClass} table-fixed text-xs`}>
            <thead>
              <tr>
                <th className={`${reportHeadClass} w-40`}>Student</th>
                <th className={`${reportHeadClass} w-28`}>Average</th>
                {columns.map(({ id, title, dueAt }) => (
                  <th key={id} className={`${reportHeadClass} wrap-anywhere`}>
                    {title}
                    {dueAt && <span className="block font-normal">Due {formatDate(dueAt)}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td className={reportCellClass}>
                    {student.name}
                    <span className="block">{student.steamxId}</span>
                  </td>
                  <td className={reportCellClass}>
                    {student.average ? gradeLabel(student.average) : '—'}
                    <span className="block">
                      {student.gradedCount} graded, {student.missingCount} missing
                    </span>
                  </td>
                  {columns.map(({ id }) => {
                    const cell = student.cells.find(({ assignmentId }) => assignmentId === id);
                    return (
                      <td key={id} className={reportCellClass}>
                        {cellLabel(cell)}
                        {cell?.isLate && ' (late)'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="font-semibold">
                <td className={reportCellClass}>Class average</td>
                <td className={reportCellClass}>{classAverage ? gradeLabel(classAverage) : '—'}</td>
                {columns.map(({ id, average }) => (
                  <td key={id} className={reportCellClass}>
                    {average ? gradeLabel(average) : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>
      ))}
    </ReportPage>
  );
}
