import { cardClass } from '@/components/ui/card-styles';
import type { StudentAssignmentDetail } from '../../model/types';
import { sectionTitleClass } from '../student-styles';
import { TextWithLinks } from '../TextWithLinks';

/** Also used by the preview that admins and teachers see while they write an assignment. */
export function AssignmentInstructions({
  description,
  rubric,
}: Pick<StudentAssignmentDetail, 'description' | 'rubric'>) {
  if (!description && !rubric?.length) return null;
  return (
    <section aria-labelledby="assignment-instructions-title" className={cardClass}>
      <h2 id="assignment-instructions-title" className={sectionTitleClass}>
        Instructions
      </h2>
      {description && (
        <p className="mt-2 text-sm leading-6 whitespace-pre-wrap wrap-break-word text-gray-700">
          <TextWithLinks text={description} />
        </p>
      )}
      {rubric && rubric.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Rubric</h3>
          <ul className="mt-2 grid gap-2">
            {rubric.map(({ name, description: details }) => (
              <li key={name} className="text-sm">
                <span className="font-medium">{name}</span>
                {details && <span className="block text-xs text-gray-600">{details}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
