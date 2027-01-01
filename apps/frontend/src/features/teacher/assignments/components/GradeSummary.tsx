/** A returned grade, read-only: result, rubric levels and feedback. */
import { formatPercent } from '@/lib/format-percent';
import { cn } from '@/lib/utils';
import { levelTone } from '../model/level-tone';
import type { DeliveryAssignmentRubricItem, TeacherSubmissionDetailedGrade } from '../model/types';
import { LevelChip } from './LevelChip';

export function GradeSummary({
  grade,
  rubric,
}: {
  grade: TeacherSubmissionDetailedGrade;
  rubric: DeliveryAssignmentRubricItem[] | null;
}) {
  return (
    <div className="space-y-4 text-sm">
      <p
        className={cn(
          'flex items-center gap-4 rounded-lg px-4 py-3 text-neutral-900',
          levelTone(grade.level),
        )}
      >
        <span className="text-2xl font-semibold">{grade.level}</span>{' '}
        <span className="text-base font-medium">
          {grade.letter} · {formatPercent(grade.percent)}
        </span>
      </p>
      {rubric && grade.rubricLevels && (
        <dl className="divide-y divide-border">
          {rubric.map(({ name }, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0"
            >
              <dt className="min-w-0 wrap-anywhere text-neutral-700">{name}</dt>
              <dd>
                <LevelChip level={grade.rubricLevels?.[index] ?? '—'} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {grade.feedback && (
        <div>
          <h3 className="font-sans text-sm font-medium text-neutral-800">Feedback</h3>
          <p className="mt-1 rounded-lg border border-border bg-white p-3 wrap-anywhere whitespace-pre-wrap text-neutral-800">
            {grade.feedback}
          </p>
        </div>
      )}
    </div>
  );
}
