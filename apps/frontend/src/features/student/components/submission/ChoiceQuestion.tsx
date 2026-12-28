import type { StudentAssignmentItem } from '../../model/types';
import { answerControlId } from '../../submission-validation';
import { AnswerMark, QuestionCard, QuestionError } from './QuestionCard';

export function ChoiceQuestion({
  item,
  value,
  isCorrect,
  error,
  disabled,
  onChange,
}: {
  item: StudentAssignmentItem;
  value: string;
  /** The result of the chosen option, once the student may see it. */
  isCorrect: boolean | null | undefined;
  error: string | undefined;
  disabled: boolean;
  onChange: (optionId: string) => void;
}) {
  const id = answerControlId(item);
  return (
    <QuestionCard>
      <fieldset
        className="min-w-0"
        disabled={disabled}
        aria-describedby={`${id}-rules${error ? ` ${id}-error` : ''}`}
      >
        <legend className="text-sm font-semibold whitespace-pre-wrap wrap-anywhere">
          {item.position}. {item.prompt}
        </legend>
        <p id={`${id}-rules`} className="mt-1 text-xs text-gray-600">
          Single choice · Required
        </p>
        <div className="mt-3 grid gap-2">
          {item.options.map((option, index) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-4 py-3 text-sm text-gray-800 has-focus-visible:border-ring has-focus-visible:ring-4 has-focus-visible:ring-ring/30"
            >
              <input
                // The first option takes the focus when the answer is missing.
                id={index === 0 ? id : undefined}
                type="radio"
                name={`answer-${item.id}`}
                checked={value === option.id}
                aria-invalid={Boolean(error)}
                onChange={() => {
                  onChange(option.id);
                }}
                className="size-4 shrink-0 accent-brand-teal"
              />
              <span className="min-w-0 flex-1 wrap-anywhere">{option.text}</span>
              {value === option.id && <AnswerMark isCorrect={isCorrect} />}
            </label>
          ))}
        </div>
        <QuestionError id={`${id}-error`}>{error}</QuestionError>
      </fieldset>
    </QuestionCard>
  );
}
