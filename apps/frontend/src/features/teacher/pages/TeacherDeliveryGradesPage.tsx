/** Grades tab: all students against all assignments, with averages. */
import { ClipboardList, GraduationCap } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PrintButton } from '@/components/PrintButton';
import { FilterBar } from '@/components/list/FilterBar';
import { AsyncSelect } from '@/components/ui/async-select';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { classSectionLabel } from '@/features/admin/class-sections/model/types';
import { useClassSection, useClassSectionSearch } from '@/features/admin/class-sections/queries';
import type {
  Delivery,
  DeliveryGrades,
  DeliveryGradesCell,
} from '@/features/deliveries/model/types';
import { useDelivery, useDeliveryGrades } from '@/features/deliveries/queries';
import { CourseReport } from '@/features/teacher/reports/components/CourseReport';
import { cellLabel, gradeLabel } from '@/features/teacher/reports/model/report-text';
import { getLoadError } from '@/lib/api-errors';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { cn } from '@/lib/utils';
import { TeacherDeliveryLayout } from '../components/TeacherDeliveryLayout';
import { usePageTitle } from '@/lib/use-page-title';

const headClass = 'px-4 py-3 text-left align-bottom font-medium';
const cellClass = 'px-4 py-3 align-top';
/** The names stay in view while the assignments scroll sideways. Phones have no room for that. */
const nameClass = 'sm:sticky sm:left-0 sm:z-10 min-w-44 max-w-60 border-r border-border';
const linkClass =
  'rounded-sm wrap-anywhere underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring';

function GradeCell({ cell }: { cell: DeliveryGradesCell | undefined }) {
  return (
    <td
      className={cn(
        cellClass,
        cell?.grade
          ? 'font-semibold text-neutral-900'
          : cell?.isMissing
            ? 'text-warning-ink'
            : 'text-neutral-600',
      )}
    >
      {cellLabel(cell)}
      {cell?.isLate && <span className="block text-xs font-normal text-neutral-600">Late</span>}
    </td>
  );
}

function GradesTable({ deliveryId, grades }: { deliveryId: string; grades: DeliveryGrades }) {
  const returnState = useReturnState();
  const { students, assignments, classAverage } = grades;

  return (
    <div
      role="region"
      aria-label="Grades table"
      // Focusable, so the keyboard can scroll it.
      tabIndex={0}
      className="relative overflow-x-auto rounded-lg border border-border bg-white focus-visible:outline-2 focus-visible:outline-ring"
    >
      <table className="w-full border-collapse text-sm">
        <thead className="bg-neutral-100 text-neutral-700">
          <tr>
            <th scope="col" className={cn(headClass, nameClass, 'bg-neutral-100')}>
              Student
            </th>
            <th scope="col" className={cn(headClass, 'min-w-40')}>
              Average
            </th>
            {assignments.map(({ id, title, dueAt }) => (
              <th key={id} scope="col" className={cn(headClass, 'max-w-52 min-w-36')}>
                <Link
                  to={PATHS.teacher.deliveryAssignmentSubmissions(deliveryId, id)}
                  state={returnState}
                  className={linkClass}
                >
                  {title}
                </Link>
                {dueAt && (
                  <span className="block text-xs font-normal">Due {formatDate(dueAt)}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {students.map((student) => (
            <tr key={student.id}>
              <th
                scope="row"
                className={cn(cellClass, nameClass, 'bg-white text-left font-medium')}
              >
                <Link
                  to={PATHS.teacher.deliveryStudent(deliveryId, student.id)}
                  state={returnState}
                  className={linkClass}
                >
                  {student.name}
                </Link>
                <span className="block text-xs font-normal text-neutral-600">
                  {student.classSection.className} - {student.classSection.sectionName}
                </span>
              </th>
              <td className={cellClass}>
                <span className="font-semibold text-neutral-900">
                  {student.average ? gradeLabel(student.average) : 'No grades yet'}
                </span>
                <span className="block text-xs text-neutral-600">
                  {student.gradedCount} graded, {student.missingCount} missing
                </span>
              </td>
              {assignments.map(({ id }) => (
                <GradeCell
                  key={id}
                  cell={student.cells.find(({ assignmentId }) => assignmentId === id)}
                />
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-border bg-neutral-50 font-semibold text-neutral-900">
          <tr>
            <th scope="row" className={cn(cellClass, nameClass, 'bg-neutral-50 text-left')}>
              Class average
            </th>
            <td className={cellClass}>{classAverage ? gradeLabel(classAverage) : '—'}</td>
            {assignments.map(({ id, average }) => (
              <td key={id} className={cellClass}>
                {average ? gradeLabel(average) : '—'}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Grades({ delivery }: { delivery: Delivery }) {
  const list = useUrlListParams();
  const [classId, setClassId] = list.id('classSectionId');
  const classSection = useClassSection(classId);
  const grades = useDeliveryGrades(delivery.id, classId);
  const error = getLoadError(grades);
  const className = classSection.data && classSectionLabel(classSection.data);
  // Without the class name a filtered report would say "All classes".
  const canPrint =
    grades.data &&
    grades.data.students.length > 0 &&
    grades.data.assignments.length > 0 &&
    (classId === '' || className !== undefined);

  let content;
  if (error) {
    content = (
      <RecordError
        resource="Grades"
        error={error}
        backTo={PATHS.teacher.delivery(delivery.id)}
        backLabel="Back to lessons"
        onRetry={() => void grades.refetch()}
      />
    );
  } else if (!grades.data) {
    content = (
      <div role="status" aria-label="Loading grades">
        <Skeleton className="h-80" />
      </div>
    );
  } else if (grades.data.students.length === 0) {
    content = (
      <EmptyState
        icon={GraduationCap}
        title={classId ? 'No students of this class here' : 'No students enrolled yet'}
        description={
          classId
            ? 'Choose another class, or clear the filter.'
            : 'Enroll students in this delivery, and their grades appear here.'
        }
        action={
          classId ? undefined : (
            <ButtonLink to={PATHS.teacher.deliveryStudents(delivery.id)} variant="secondary">
              Go to students
            </ButtonLink>
          )
        }
      />
    );
  } else if (grades.data.assignments.length === 0) {
    content = (
      <EmptyState
        icon={ClipboardList}
        title="No published assignments yet"
        description="Grades appear here after you publish an assignment."
      />
    );
  } else {
    content = <GradesTable deliveryId={delivery.id} grades={grades.data} />;
  }

  return (
    <div className="space-y-4">
      <FilterBar>
        <div className="w-full sm:max-w-64">
          <AsyncSelect
            aria-label="Filter by class"
            icon={GraduationCap}
            value={classId}
            onChange={setClassId}
            useSearch={useClassSectionSearch}
            searchContext={delivery.schoolId}
            initialLabel={className}
            placeholder="All classes"
          />
        </div>
        {canPrint && (
          <PrintButton landscape fileName={`Grades - ${delivery.displayName}`}>
            <CourseReport delivery={delivery} grades={grades.data} className={className} />
          </PrintButton>
        )}
      </FilterBar>
      {content}
    </div>
  );
}

const TIPS = [
  'Averages count graded work only. Missing work is shown beside them but doesn’t lower them.',
  'A grade still counts after you unrelease its lesson or unpublish its assignment.',
  'This table shows quiz scores before the due date. Students can’t see those yet, so don’t share it with them.',
  'To print one student’s report card, open the student.',
];

export function TeacherDeliveryGradesPage() {
  const { id = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const delivery = deliveryQuery.data;
  usePageTitle('Grades', delivery?.label ?? 'My deliveries');
  const loadError = getLoadError(deliveryQuery);

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery}
      isPending={deliveryQuery.isPending}
      subtitle="Every student’s grades in this delivery."
      tips={TIPS}
    >
      {loadError ? (
        <RecordError
          resource="Delivery"
          error={loadError}
          backTo={PATHS.teacher.deliveries}
          backLabel="Back to deliveries"
          onRetry={() => void deliveryQuery.refetch()}
        />
      ) : delivery ? (
        <Grades key={id} delivery={delivery} />
      ) : (
        <div role="status" aria-label="Loading grades">
          <Skeleton className="h-80" />
        </div>
      )}
    </TeacherDeliveryLayout>
  );
}
