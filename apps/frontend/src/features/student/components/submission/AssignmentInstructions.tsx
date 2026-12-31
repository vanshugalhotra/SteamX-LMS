import { cn } from '@/lib/utils';
import type { StudentAssignmentDetail } from '../../model/types';
import { sectionTitleClass } from '../student-styles';
import { TextWithLinks } from '../TextWithLinks';

/** Also used by the preview that admins and teachers see while they write an assignment. */
export function AssignmentInstructions({
  description,
  rubric,
}: Pick<StudentAssignmentDetail, 'description' | 'rubric'>) {
  const hasRubric = Boolean(rubric?.length);
  if (!description && !hasRubric) return null;
  return (
    <section
      aria-labelledby="assignment-instructions-title"
      className="@container rounded-lg border border-border bg-white"
    >
      <h2
        id="assignment-instructions-title"
        className={`${sectionTitleClass} border-b border-border px-4 py-3 sm:px-6`}
      >
        Instructions
      </h2>
      {/* Side by side when both are there and fit. */}
      <div className={cn(description && hasRubric && '@3xl:grid @3xl:grid-cols-[3fr_2fr]')}>
        {description && (
          <p className="max-w-[75ch] p-4 text-base leading-7 whitespace-pre-wrap wrap-break-word text-neutral-800 sm:p-6">
            <TextWithLinks text={description} />
          </p>
        )}
        {rubric && hasRubric && (
          <div
            className={cn(
              'p-4 sm:p-6',
              description && 'border-t border-border @3xl:border-t-0 @3xl:border-l',
            )}
          >
            <h3 className="text-sm font-semibold">Rubric</h3>
            <p className="text-sm text-neutral-600">What your teacher looks for</p>
            <ul className="mt-3 grid gap-3">
              {rubric.map(({ name, description: details }) => (
                <li key={name} className="border-l-2 border-primary pl-3 text-sm">
                  <span className="font-medium wrap-break-word">{name}</span>
                  {details && (
                    <span className="block wrap-break-word text-neutral-600">{details}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
