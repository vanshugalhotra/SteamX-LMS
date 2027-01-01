import { CircleAlert, CircleCheck } from 'lucide-react';
import { flushSync } from 'react-dom';
import { cardClass } from '@/components/ui/card-styles';
import { scrollToElement } from '@/lib/scroll';
import { cn } from '@/lib/utils';
import { questionAnchorId, type ClientBlueprintItem } from '../model/blueprint';
import { ITEM_TYPE_LABELS } from '../model/labels';

/** Every question beside the form, with the unfinished ones marked. A click goes to the question. */
export function QuestionOutline({
  items,
  missing,
  onShowQuestions,
}: {
  items: ClientBlueprintItem[];
  /** Keys from `validateBlueprint`, e.g. "item-0-prompt". */
  missing: string[];
  /** Leaves the preview, which hides the questions. */
  onShowQuestions: () => void;
}) {
  const isFinished = (index: number) =>
    !missing.some((key) => key.startsWith(`item-${String(index)}-`));

  const goToQuestion = (clientId: string) => {
    flushSync(onShowQuestions);
    const question = document.getElementById(questionAnchorId(clientId));
    if (!question) return;
    question.focus({ preventScroll: true });
    scrollToElement(question);
  };

  const unfinished = items.filter((_, index) => !isFinished(index)).length;
  return (
    <nav
      aria-labelledby="question-outline-title"
      // Below this width the panel sits under the form, too far from the questions to help.
      className={cn(cardClass, 'hidden sm:p-5 xl:block')}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="question-outline-title"
          className="font-sans text-base font-semibold text-neutral-900"
        >
          Outline
        </h2>
        <p className="text-xs font-medium text-neutral-600">
          {unfinished > 0 ? `${String(unfinished)} not finished` : 'All finished'}
        </p>
      </div>
      <ol className="scrollbar-subtle -mx-2 mt-2 max-h-72 overflow-y-auto">
        {items.map((item, index) => {
          const finished = isFinished(index);
          const Icon = finished ? CircleCheck : CircleAlert;
          return (
            <li key={item.clientId}>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  goToQuestion(item.clientId);
                }}
              >
                <span className="w-5 shrink-0 text-right font-medium text-neutral-600">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-neutral-900">
                  {item.prompt.trim() ||
                    `New ${ITEM_TYPE_LABELS[item.type].toLowerCase()} question`}
                </span>
                <Icon
                  role="img"
                  aria-label={finished ? 'Finished' : 'Not finished'}
                  className={cn('size-4 shrink-0', finished ? 'text-success' : 'text-warning')}
                  strokeWidth={1.75}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
