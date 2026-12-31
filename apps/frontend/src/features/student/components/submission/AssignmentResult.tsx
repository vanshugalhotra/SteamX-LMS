import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { formatDate } from '@/lib/date-helper';
import { formatStudentGrade } from '../../model/assignment-status';
import type { StudentAssignmentDetail, StudentAssignmentSubmission } from '../../model/types';
import { PortalIcon } from '@/components/PortalIcon';
import { sectionTitleClass } from '../student-styles';

/** The API sends level codes such as "4-" in the order of the rubric; students see letters. */
function RubricLevels({
  rubric,
  levels,
}: {
  rubric: NonNullable<StudentAssignmentDetail['rubric']>;
  levels: string[];
}) {
  const defaults = useAssignmentDefaults();
  if (defaults.isPending) return <Skeleton className="h-16" />;
  if (!defaults.data) {
    return (
      <ErrorState
        error={defaults.error}
        context="We couldn't load your rubric marks."
        onRetry={() => void defaults.refetch()}
      />
    );
  }
  const letterOf = (code: string | undefined) =>
    defaults.data.gradeLevels.find((level) => level.code === code)?.letter ?? code;
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2">
      {rubric.map(({ name }, index) => (
        <div key={name} className="flex items-center justify-between gap-3 py-2 text-sm">
          <dt className="min-w-0 wrap-break-word">{name}</dt>
          <dd className="grid h-8 min-w-10 place-items-center rounded-lg bg-teal-100 px-2 font-semibold">
            {letterOf(levels[index])}
          </dd>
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
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-teal-50 p-4 sm:px-6">
        <PortalIcon name="grades" className="size-14 rounded-lg bg-white [&>svg]:size-9" />
        <div className="min-w-0">
          <h2 id="assignment-result-title" className={sectionTitleClass}>
            Your result
          </h2>
          <p className="text-2xl font-semibold whitespace-nowrap">{formatStudentGrade(grade)}</p>
        </div>
        {grade.gradedAt && (
          <p className="text-sm sm:ml-auto sm:self-end text-neutral-700">
            Graded {formatDate(grade.gradedAt)}
          </p>
        )}
      </div>
      {grade.feedback && (
        <div className="border-t border-border p-4 sm:px-6">
          <h3 className="text-sm font-semibold">Feedback from your teacher</h3>
          <p className="mt-1 max-w-[75ch] text-base leading-7 whitespace-pre-wrap wrap-break-word text-neutral-800">
            {grade.feedback}
          </p>
        </div>
      )}
      {rubric && grade.rubricLevels && (
        <div className="border-t border-border p-4 sm:px-6">
          <h3 className="mb-1 text-sm font-semibold">Your rubric marks</h3>
          <RubricLevels rubric={rubric} levels={grade.rubricLevels} />
        </div>
      )}
    </section>
  );
}
