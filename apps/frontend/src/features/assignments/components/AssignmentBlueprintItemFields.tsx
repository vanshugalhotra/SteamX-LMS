import { Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import type { AsyncOption } from '@/components/ui/async-select';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AssignmentAllowedFileType, AssignmentDefaults } from '../model/types';
import type { ClientBlueprintItem } from '../model/blueprint';

function fileTypeSelectionKey(types: AssignmentAllowedFileType[]) {
  const ordered = (['PDF', 'IMAGE'] as const).filter((type) => types.includes(type));
  return ordered.join('+');
}

const FILE_TYPE_OPTIONS: {
  value: string;
  label: string;
  types: AssignmentAllowedFileType[];
}[] = [
  { value: 'PDF', label: 'PDF only', types: ['PDF'] },
  { value: 'IMAGE', label: 'Image only', types: ['IMAGE'] },
  { value: 'PDF+IMAGE', label: 'PDF & Image', types: ['PDF', 'IMAGE'] },
];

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
      <FormField label="Question (required)" error={errors[`item-${String(index)}-prompt`]}>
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
        <div className="grid gap-2.5">
          <p className="text-[12.5px] font-semibold text-gray-500">
            Answer options. Select one correct answer.
          </p>
          {item.options.map((option, optionIndex) => (
            <div key={optionIndex}>
              <div className="grid gap-2.5 sm:grid-cols-[22px_1fr_38px]">
                <input
                  type="radio"
                  name={`correct-${item.clientId}`}
                  className="mt-3 size-5.5 accent-[#2B8F81]"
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
                <Input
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
                <Button
                  type="button"
                  variant="secondary"
                  className="size-9.5 p-0"
                  aria-label={`Remove option ${String(optionIndex + 1)}`}
                  disabled={item.options.length <= limits.options.min}
                  onClick={() => {
                    const options = item.options.filter(
                      (_, candidateIndex) => candidateIndex !== optionIndex,
                    );
                    onChange({ ...item, options });
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              {errors[`item-${String(index)}-option-${String(optionIndex)}`] && (
                <p className="mt-1 text-xs text-danger">
                  {errors[`item-${String(index)}-option-${String(optionIndex)}`]}
                </p>
              )}
            </div>
          ))}
          {errors[`item-${String(index)}-options`] && (
            <p data-invalid className="text-xs text-danger">
              {errors[`item-${String(index)}-options`]}
            </p>
          )}
          {errors[`item-${String(index)}-correct`] && (
            <p data-invalid className="text-xs text-danger">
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
              variant="secondary"
              className="w-fit rounded-full"
              onClick={() => {
                onChange({
                  ...item,
                  options: [...item.options, { text: '', isCorrect: false }],
                });
              }}
            >
              <Plus className="size-4" /> Add option
            </Button>
          )}
        </div>
      )}
      {item.type === 'TEXT' && (
        <FormField label="Response size" error={errors[`item-${String(index)}-config`]}>
          {(aria) => (
            <AsyncSelect
              {...aria}
              value={String(item.config?.maxLength ?? limits.text.maxLength)}
              initialLabel={
                (item.config?.maxLength ?? limits.text.maxLength) === 500
                  ? 'Short answer'
                  : (item.config?.maxLength ?? limits.text.maxLength) === limits.text.maxLength
                    ? 'Paragraph'
                    : `Custom (${String(item.config?.maxLength ?? limits.text.maxLength)} characters)`
              }
              placeholder="Select response size"
              onChange={(value) => {
                // Clearing or typing in the search box sends '', which is not a size.
                if (value) onChange({ ...item, config: { maxLength: Number(value) } });
              }}
              useSearch={(search) =>
                staticOptionSearch(
                  [
                    { value: '500', label: 'Short answer' },
                    { value: String(limits.text.maxLength), label: 'Paragraph' },
                    ...((item.config?.maxLength ?? limits.text.maxLength) !== 500 &&
                    (item.config?.maxLength ?? limits.text.maxLength) !== limits.text.maxLength
                      ? [
                          {
                            value: String(item.config?.maxLength ?? limits.text.maxLength),
                            label: `Custom (${String(item.config?.maxLength ?? limits.text.maxLength)} characters)`,
                          },
                        ]
                      : []),
                  ] satisfies AsyncOption[],
                  search,
                )
              }
            />
          )}
        </FormField>
      )}
      {item.type === 'FILE_UPLOAD' && (
        <div className="grid gap-3 sm:grid-cols-2">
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
          <div className="sm:col-span-2">
            <FormField label="Accepted files" error={errors[`item-${String(index)}-types`]}>
              {(aria) => {
                const selectionKey = fileTypeSelectionKey(item.config.allowedTypes);
                const selectedOption = FILE_TYPE_OPTIONS.find(
                  (option) => option.value === selectionKey,
                );
                return (
                  <AsyncSelect
                    {...aria}
                    value={selectionKey}
                    initialLabel={selectedOption?.label}
                    placeholder="Select accepted files"
                    onChange={(value) => {
                      const option = FILE_TYPE_OPTIONS.find(
                        (candidate) => candidate.value === value,
                      );
                      onChange({
                        ...item,
                        config: {
                          ...item.config,
                          allowedTypes: option?.types ?? [],
                        },
                      });
                    }}
                    useSearch={(search) =>
                      staticOptionSearch(
                        FILE_TYPE_OPTIONS.map((option) => ({
                          value: option.value,
                          label: option.label,
                        })),
                        search,
                      )
                    }
                  />
                );
              }}
            </FormField>
          </div>
        </div>
      )}
    </>
  );
}
