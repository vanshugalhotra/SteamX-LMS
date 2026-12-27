import { Skeleton } from '@/components/ui/skeleton';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { formatDate } from '@/lib/date-helper';
import { formatStudentGrade } from '../../model/assignment-status';
import type { StudentAssignmentDetail, StudentAssignmentSubmission } from '../../model/types';

/** The API sends level codes such as "4-" in the order of the rubric; students see letters. */
function RubricLevels({
  rubric,
  levels,
}: {
  rubric: NonNullable<StudentAssignmentDetail['rubric']>;
  levels: string[];
}) {
  const defaults = useAssignmentDefaults();
  if (defaults.isPending) return <Skeleton className="mt-4 h-16" />;
  const letterOf = (code: string | undefined) =>
    defaults.data?.gradeLevels.find((level) => level.code === code)?.letter ?? code;
  return (
    <dl className="mt-4 grid gap-2 sm:grid-cols-2">
      {rubric.map(({ name }, index) => (
        <div
          key={name}
          className="flex justify-between gap-3 rounded-xl bg-white px-3 py-2 text-sm"
        >
          <dt className="min-w-0 wrap-break-word">{name}</dt>
          <dd className="font-semibold">{letterOf(levels[index])}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AssignmentResult({
  grade,
  rubric,
}: {
  grade: NonNullable<StudentAssignmentSubmission['grade']>;
  rubric: StudentAssignmentDetail['rubric'];
}) {
  return (
    <section
      aria-labelledby="assignment-result-title"
      className="rounded-3xl border border-teal-200 bg-teal-50 p-5 sm:p-6"
    >
      <h2 id="assignment-result-title" className="text-lg font-semibold">
        Your result
      </h2>
      <p className="mt-2 text-2xl font-bold">{formatStudentGrade(grade)}</p>
      {grade.gradedAt && (
        <p className="mt-1 text-sm text-gray-600">Graded {formatDate(grade.gradedAt)}</p>
      )}
      {grade.feedback && (
        <p className="mt-4 text-sm leading-6 whitespace-pre-wrap wrap-break-word text-gray-800">
          {grade.feedback}
        </p>
      )}
      {rubric && grade.rubricLevels && <RubricLevels rubric={rubric} levels={grade.rubricLevels} />}
    </section>
  );
}
