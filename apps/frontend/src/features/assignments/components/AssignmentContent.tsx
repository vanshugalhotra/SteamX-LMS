/** Read-only questions, correct answers and rubric, for teachers. */
import { Badge } from '@/components/ui/badge';
import { fileRulesLabel, ITEM_TYPE_LABELS } from '../model/labels';
import type { AssignmentBlueprintItem, AssignmentRubricCategory } from '../model/types';

function AnswerRules({ item }: { item: AssignmentBlueprintItem }) {
  if (item.type === 'SINGLE_CHOICE') {
    return (
      <ol className="mt-3 space-y-2">
        {item.options.map((option, index) => (
          <li key={index} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
            {option.text}
            {option.isCorrect && (
              <Badge variant="success" className="ml-2">
                Correct answer
              </Badge>
            )}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <p className="mt-3 text-xs text-gray-600">
      {item.type === 'FILE_UPLOAD'
        ? fileRulesLabel(item.config)
        : item.config && `Up to ${item.config.maxLength.toLocaleString()} characters`}
    </p>
  );
}

export function AssignmentContent({
  items,
  rubric,
}: {
  items: AssignmentBlueprintItem[];
  rubric: AssignmentRubricCategory[] | null;
}) {
  return (
    <>
      <section aria-label="Questions" className="space-y-3">
        <h2 className="text-sm font-semibold">Questions</h2>
        {items.length === 0 && (
          <p className="rounded-lg bg-neutral-50 p-5 text-center text-sm text-neutral-600">
            No questions yet.
          </p>
        )}
        {items.map((item, index) => (
          <article key={index} className="rounded-2xl border border-gray-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold whitespace-pre-wrap">
                {index + 1}. {item.prompt}
              </h3>
              <Badge variant="neutral">{ITEM_TYPE_LABELS[item.type]}</Badge>
            </div>
            <AnswerRules item={item} />
          </article>
        ))}
      </section>
      {rubric && (
        <section aria-label="Rubric" className="space-y-3">
          <h2 className="text-sm font-semibold">Rubric</h2>
          <dl className="grid gap-2 sm:grid-cols-2">
            {rubric.map((category, index) => (
              <div key={index} className="rounded-xl border border-gray-200 p-3">
                <dt className="text-sm font-semibold">{category.name}</dt>
                {category.description && (
                  <dd className="mt-1 text-xs text-gray-600">{category.description}</dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
