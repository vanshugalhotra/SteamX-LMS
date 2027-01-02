import type { StudentAssignmentItem } from '../../model/types';
import { answerControlId, textMaxLength } from '../../model/submission-validation';
import { promptClass, QuestionCard, QuestionError, QuestionNumber } from './QuestionCard';

export function TextQuestion({
  item,
  value,
  error,
  disabled,
  onChange,
}: {
  item: StudentAssignmentItem;
  value: string;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = answerControlId(item);
  const maxLength = textMaxLength(item);
  return (
    <QuestionCard position={item.position} answered={value.trim() !== ''}>
      <label htmlFor={id} className={promptClass}>
        <QuestionNumber position={item.position} />
        {item.prompt}
      </label>
      <p id={`${id}-rules`} className="mt-1 text-sm text-neutral-600">
        Write your answer
      </p>
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-rules ${id}-count${error ? ` ${id}-error` : ''}`}
        className="mt-4 block min-h-36 w-full resize-y rounded-lg border border-neutral-300 bg-white px-4 py-3 text-base leading-7 outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/30 disabled:bg-neutral-100 aria-invalid:border-danger"
      />
      <p id={`${id}-count`} className="mt-2 text-right text-xs text-neutral-600">
        {value.length.toLocaleString()} / {maxLength.toLocaleString()} characters
      </p>
      <QuestionError id={`${id}-error`}>{error}</QuestionError>
    </QuestionCard>
  );
}
