import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { AssignmentAllowedFileType, AssignmentDefaults } from '../model/types';
import { SHORT_ANSWER_LENGTH, type ClientBlueprintItem } from '../model/blueprint';

function fileTypeSelectionKey(types: AssignmentAllowedFileType[]) {
  const ordered = (['PDF', 'IMAGE', 'PPTX'] as const).filter((type) => types.includes(type));
  return ordered.join('+');
}

const FILE_TYPE_OPTIONS: {
  value: string;
  label: string;
  types: AssignmentAllowedFileType[];
}[] = [
  { value: 'PDF', label: 'PDF only', types: ['PDF'] },
  { value: 'IMAGE', label: 'Image only', types: ['IMAGE'] },
  { value: 'PPTX', label: 'PowerPoint only', types: ['PPTX'] },
  { value: 'PDF+IMAGE', label: 'PDF or image', types: ['PDF', 'IMAGE'] },
  { value: 'PDF+PPTX', label: 'PDF or PowerPoint', types: ['PDF', 'PPTX'] },
  { value: 'IMAGE+PPTX', label: 'Image or PowerPoint', types: ['IMAGE', 'PPTX'] },
  {
    value: 'PDF+IMAGE+PPTX',
    label: 'PDF, image or PowerPoint',
    types: ['PDF', 'IMAGE', 'PPTX'],
  },
];

const errorClass = 'text-sm text-danger-ink';

// An emptied number field stays empty (NaN) instead of turning into 0. Validation rejects it.
const numberValue = (value: number) => (Number.isNaN(value) ? '' : value);
const parseNumber = (text: string) => (text === '' ? Number.NaN : Number(text));

/** The first two options with the same text, or null. */
function findDuplicateOptions(options: { text: string }[]) {
  const texts = options.map((option) => option.text.trim().toLowerCase());
  const second = texts.findIndex((text, index) => text !== '' && texts.indexOf(text) < index);
  return second === -1 ? null : [texts.indexOf(texts[second]) + 1, second + 1];
}

interface Props {
  item: ClientBlueprintItem;
  index: number;
  onChange: (item: ClientBlueprintItem) => void;
  defaults: AssignmentDefaults;
  errors: Record<string, string>;
}

export function AssignmentBlueprintItemFields({ item, index, onChange, defaults, errors }: Props) {
  const limits = defaults.limits;
  const duplicates = item.type === 'SINGLE_CHOICE' ? findDuplicateOptions(item.options) : null;

  return (
    <>
      <FormField label="Question" required error={errors[`item-${String(index)}-prompt`]}>
        {(aria) =>
          item.type === 'SINGLE_CHOICE' ? (
            <Input
              {...aria}
              value={item.prompt}
              maxLength={limits.promptMaxLength}
              placeholder="e.g. Which part of a robot senses its surroundings?"
              onChange={(event) => {
                onChange({ ...item, prompt: event.target.value });
              }}
            />
          ) : (
            <Textarea
              {...aria}
              value={item.prompt}
              maxLength={limits.promptMaxLength}
              rows={2}
              placeholder={
                item.type === 'TEXT'
                  ? 'What should students write about?'
                  : 'What should students upload?'
              }
              onChange={(event) => {
                onChange({ ...item, prompt: event.target.value });
              }}
            />
          )
        }
      </FormField>
      {item.type === 'SINGLE_CHOICE' && (
        <div className="space-y-2.5">
          <div>
            <p className="text-sm font-medium text-neutral-800">Answer options</p>
            <p className="text-sm text-neutral-600">Select the circle next to the correct one.</p>
          </div>
          {item.options.map((option, optionIndex) => (
            <div key={optionIndex}>
              <div className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name={`correct-${item.clientId}`}
                  className="size-5 shrink-0 cursor-pointer accent-success focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
                  aria-label={`Set option ${String(optionIndex + 1)} as correct`}
                  checked={option.isCorrect}
                  onChange={() => {
                    const options = item.options.map((candidate, candidateIndex) => ({
                      ...candidate,
                      isCorrect: candidateIndex === optionIndex,
                    }));
                    onChange({ ...item, options });
                  }}
                />
                <div className="relative min-w-0 flex-1">
                  <Input
                    className={cn(option.isCorrect && 'border-success bg-success-tint pr-20')}
                    aria-label={`Option ${String(optionIndex + 1)} text`}
                    aria-invalid={Boolean(
                      errors[`item-${String(index)}-option-${String(optionIndex)}`],
                    )}
                    value={option.text}
                    placeholder={`Option ${String(optionIndex + 1)}`}
                    maxLength={limits.options.textMaxLength}
                    onChange={(event) => {
                      const options = [...item.options];
                      options[optionIndex] = {
                        ...options[optionIndex],
                        text: event.target.value,
                      };
                      onChange({ ...item, options });
                    }}
                  />
                  {option.isCorrect && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-success-ink"
                    >
                      Correct
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="hover:bg-danger-tint hover:text-danger-ink"
                  aria-label={`Remove option ${String(optionIndex + 1)}`}
                  disabled={item.options.length <= limits.options.min}
                  onClick={() => {
                    const options = item.options.filter(
                      (_, candidateIndex) => candidateIndex !== optionIndex,
                    );
                    onChange({ ...item, options });
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              {errors[`item-${String(index)}-option-${String(optionIndex)}`] && (
                <p className={cn(errorClass, 'mt-1 pl-7.5')}>
                  {errors[`item-${String(index)}-option-${String(optionIndex)}`]}
                </p>
              )}
            </div>
          ))}
          {errors[`item-${String(index)}-options`] && (
            <p data-invalid className={errorClass}>
              {errors[`item-${String(index)}-options`]}
            </p>
          )}
          {errors[`item-${String(index)}-correct`] && (
            <p data-invalid className={errorClass}>
              {errors[`item-${String(index)}-correct`]}
            </p>
          )}
          {duplicates && (
            <Alert variant="warning">
              Options {duplicates[0]} and {duplicates[1]} are the same.
            </Alert>
          )}
          {item.options.length < limits.options.max && (
            <Button
              type="button"
              variant="ghostPrimary"
              size="sm"
              className="ml-5"
              onClick={() => {
                onChange({
                  ...item,
                  options: [...item.options, { text: '', isCorrect: false }],
                });
              }}
            >
              <Plus aria-hidden="true" /> Add option
            </Button>
          )}
        </div>
      )}
      {item.type === 'TEXT' && (
        <FormField
          label="Response size"
          help="Longest answer, in characters"
          error={errors[`item-${String(index)}-config`]}
        >
          {(aria) => (
            <Select
              {...aria}
              className="w-full sm:w-64"
              value={
                item.config?.maxLength === SHORT_ANSWER_LENGTH
                  ? SHORT_ANSWER_LENGTH
                  : limits.text.maxLength
              }
              onChange={(event) => {
                onChange({ ...item, config: { maxLength: Number(event.target.value) } });
              }}
            >
              <option value={SHORT_ANSWER_LENGTH}>
                {`Short answer (max ${String(SHORT_ANSWER_LENGTH)})`}
              </option>
              <option value={limits.text.maxLength}>
                {`Paragraph (max ${limits.text.maxLength.toLocaleString()})`}
              </option>
            </Select>
          )}
        </FormField>
      )}
      {item.type === 'FILE_UPLOAD' && (
        <div className="grid gap-x-4 sm:grid-cols-3">
          <FormField
            label="Accepted files"
            help="What students can upload"
            error={errors[`item-${String(index)}-types`]}
          >
            {(aria) => {
              const selected = fileTypeSelectionKey(item.config.allowedTypes);
              return (
                <Select
                  {...aria}
                  className="w-full"
                  value={selected}
                  onChange={(event) => {
                    const option = FILE_TYPE_OPTIONS.find(
                      ({ value }) => value === event.target.value,
                    );
                    if (!option) return;
                    onChange({ ...item, config: { ...item.config, allowedTypes: option.types } });
                  }}
                >
                  {selected === '' && <option value="">Choose a file type</option>}
                  {FILE_TYPE_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              );
            }}
          </FormField>
          <FormField
            label="Maximum files"
            help={`Up to ${String(limits.fileUpload.maxFiles)}`}
            error={errors[`item-${String(index)}-files`]}
          >
            {(aria) => (
              <Input
                {...aria}
                type="number"
                min={limits.fileUpload.minFiles}
                max={limits.fileUpload.maxFiles}
                value={numberValue(item.config.maxFiles)}
                onChange={(event) => {
                  onChange({
                    ...item,
                    config: { ...item.config, maxFiles: parseNumber(event.target.value) },
                  });
                }}
              />
            )}
          </FormField>
          <FormField
            label="Maximum size (MiB)"
            help={`Up to ${String(limits.fileUpload.maxSizeMb)} MiB`}
            error={errors[`item-${String(index)}-size`]}
          >
            {(aria) => (
              <Input
                {...aria}
                type="number"
                min={limits.fileUpload.minSizeMb}
                max={limits.fileUpload.maxSizeMb}
                value={numberValue(item.config.maxSizeMb)}
                onChange={(event) => {
                  onChange({
                    ...item,
                    config: { ...item.config, maxSizeMb: parseNumber(event.target.value) },
                  });
                }}
              />
            )}
          </FormField>
        </div>
      )}
    </>
  );
}
