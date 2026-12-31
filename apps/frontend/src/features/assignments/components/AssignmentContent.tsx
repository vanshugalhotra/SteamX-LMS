/** Read-only questions, correct answers and rubric, for teachers. */
import { CircleCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { fileRulesLabel, ITEM_TYPE_LABELS } from '../model/labels';
import type { AssignmentBlueprintItem, AssignmentRubricCategory } from '../model/types';
import { QuestionTypeTile } from './QuestionTypeTile';

const headingClass = 'font-sans text-base font-semibold text-neutral-900';

/** "Text · Up to 500 characters". */
function itemRules(item: AssignmentBlueprintItem) {
  const label = ITEM_TYPE_LABELS[item.type];
  if (item.type === 'FILE_UPLOAD') return `${label} · ${fileRulesLabel(item.config)}`;
  if (item.type === 'TEXT' && item.config) {
    return `${label} · Up to ${item.config.maxLength.toLocaleString()} characters`;
  }
  return label;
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
        <h2 className={headingClass}>Questions</h2>
        {items.length === 0 && (
          <p className="rounded-lg bg-neutral-50 p-5 text-center text-sm text-neutral-600">
            No questions yet.
          </p>
        )}
        {items.map((item, index) => (
          <article
            key={index}
            className="flex items-start gap-3 rounded-lg border border-border bg-white p-4"
          >
            <QuestionTypeTile type={item.type} className="size-9" />
            <div className="min-w-0 flex-1">
              <h3 className="font-sans text-sm font-semibold wrap-anywhere whitespace-pre-wrap text-neutral-900">
                {index + 1}. {item.prompt}
              </h3>
              <p className="mt-0.5 text-sm text-neutral-600">{itemRules(item)}</p>
              {item.type === 'SINGLE_CHOICE' && (
                <ol className="mt-3 space-y-2">
                  {item.options.map((option, optionIndex) => (
                    <li
                      key={optionIndex}
                      className={cn(
                        'flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm wrap-anywhere',
                        option.isCorrect
                          ? 'border-success bg-success-tint'
                          : 'border-border bg-neutral-50',
                      )}
                    >
                      {option.text}
                      {option.isCorrect && (
                        <Badge variant="success" className="ml-auto">
                          <CircleCheck className="size-3.5" aria-hidden="true" />
                          Correct answer
                        </Badge>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </article>
        ))}
      </section>
      {rubric && (
        <section aria-label="Rubric" className="space-y-3">
          <h2 className={headingClass}>Rubric</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            {rubric.map((category, index) => (
              <div key={index} className="rounded-lg border border-border bg-white p-4">
                <dt className="text-sm font-semibold text-neutral-900">{category.name}</dt>
                {category.description && (
                  <dd className="mt-1 text-sm text-neutral-600">{category.description}</dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
