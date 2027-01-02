import type { StudentAssignmentItem } from '../../model/types';
import { answerControlId } from '../../model/submission-validation';
import {
  AnswerMark,
  promptClass,
  QuestionCard,
  QuestionError,
  QuestionNumber,
} from './QuestionCard';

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
    <QuestionCard position={item.position} answered={value !== ''}>
      <fieldset
        className="min-w-0"
        disabled={disabled}
        aria-describedby={`${id}-rules${error ? ` ${id}-error` : ''}`}
      >
        <legend className={promptClass}>
          <QuestionNumber position={item.position} />
          {item.prompt}
        </legend>
        <p id={`${id}-rules`} className="mt-1 text-sm text-neutral-600">
          Choose one answer
        </p>
        <div className="mt-4 grid gap-3 @2xl:grid-cols-2">
          {item.options.map((option, index) => (
            <label
              key={option.id}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-neutral-300 px-4 py-3 text-base text-neutral-900 transition-colors hover:bg-neutral-100 has-checked:border-primary has-checked:bg-primary-tint has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-aria-invalid:border-danger"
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
                className="size-5 shrink-0 accent-primary outline-none"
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
