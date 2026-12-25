import { Plus, Trash2 } from 'lucide-react';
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
  const ordered = (['PDF', 'IMAGE', 'PRESENTATION'] as const).filter((type) =>
    types.includes(type),
  );
  return ordered.join('+');
}

const FILE_TYPE_OPTIONS: {
  value: string;
  label: string;
  types: AssignmentAllowedFileType[];
}[] = [
  { value: 'PDF', label: 'PDF only', types: ['PDF'] },
  { value: 'IMAGE', label: 'Image only', types: ['IMAGE'] },
  { value: 'PRESENTATION', label: 'Presentation only', types: ['PRESENTATION'] },
  { value: 'PDF+IMAGE', label: 'PDF & Image', types: ['PDF', 'IMAGE'] },
  { value: 'PDF+PRESENTATION', label: 'PDF & Presentation', types: ['PDF', 'PRESENTATION'] },
  { value: 'IMAGE+PRESENTATION', label: 'Image & Presentation', types: ['IMAGE', 'PRESENTATION'] },
  {
    value: 'PDF+IMAGE+PRESENTATION',
    label: 'Any supported file type',
    types: ['PDF', 'IMAGE', 'PRESENTATION'],
  },
];

interface Props {
  item: ClientBlueprintItem;
  index: number;
  onChange: (item: ClientBlueprintItem) => void;
  defaults: AssignmentDefaults;
  errors: Record<string, string>;
}

export function AssignmentBlueprintItemFields({ item, index, onChange, defaults, errors }: Props) {
  const limits = defaults.limits;

  return (
    <>
      <FormField
        label={`${item.type === 'SINGLE_CHOICE' ? 'Question' : 'Prompt'} (required)`}
        error={errors[`item-${String(index)}-prompt`]}
      >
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
            <p className="text-xs text-danger">{errors[`item-${String(index)}-options`]}</p>
          )}
          {errors[`item-${String(index)}-correct`] && (
            <p className="text-xs text-danger">{errors[`item-${String(index)}-correct`]}</p>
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
                onChange({ ...item, config: { maxLength: Number(value) } });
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
          <FormField label="Maximum files" error={errors[`item-${String(index)}-files`]}>
            {(aria) => (
              <Input
                {...aria}
                type="number"
                min={limits.fileUpload.minFiles}
                max={limits.fileUpload.maxFiles}
                value={item.config.maxFiles}
                onChange={(event) => {
                  onChange({
                    ...item,
                    config: { ...item.config, maxFiles: Number(event.target.value) },
                  });
                }}
              />
            )}
          </FormField>
          <FormField label="Maximum size (MiB)" error={errors[`item-${String(index)}-size`]}>
            {(aria) => (
              <Input
                {...aria}
                type="number"
                min={limits.fileUpload.minSizeMb}
                max={limits.fileUpload.maxSizeMb}
                value={item.config.maxSizeMb}
                onChange={(event) => {
                  onChange({
                    ...item,
                    config: { ...item.config, maxSizeMb: Number(event.target.value) },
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
                const fileOptions = FILE_TYPE_OPTIONS.filter((option) =>
                  option.types.every((type) => limits.fileUpload.allowedTypes.includes(type)),
                );
                return (
                  <AsyncSelect
                    {...aria}
                    value={selectionKey}
                    initialLabel={selectedOption?.label ?? 'Any supported file type'}
                    placeholder="Select accepted files"
                    onChange={(value) => {
                      const option = fileOptions.find((candidate) => candidate.value === value);
                      onChange({
                        ...item,
                        config: {
                          ...item.config,
                          allowedTypes: option?.types ?? limits.fileUpload.allowedTypes,
                        },
                      });
                    }}
                    useSearch={(search) =>
                      staticOptionSearch(
                        fileOptions.map((option) => ({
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
