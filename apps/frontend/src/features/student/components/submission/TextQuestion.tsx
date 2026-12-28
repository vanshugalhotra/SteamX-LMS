import type { StudentAssignmentItem } from '../../model/types';
import { answerControlId, textMaxLength } from '../../submission-validation';
import { QuestionCard, QuestionError } from './QuestionCard';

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
    <QuestionCard>
      <label htmlFor={id} className="text-sm font-semibold whitespace-pre-wrap wrap-anywhere">
        {item.position}. {item.prompt}
      </label>
      <p id={`${id}-rules`} className="mt-1 text-xs text-gray-600">
        Written answer · Required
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
        className="mt-3 min-h-32 w-full resize-y rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/30 disabled:bg-gray-100"
      />
      <p id={`${id}-count`} className="mt-2 text-xs text-gray-600">
        {value.length.toLocaleString()} / {maxLength.toLocaleString()} characters
      </p>
      <QuestionError id={`${id}-error`}>{error}</QuestionError>
    </QuestionCard>
  );
}
