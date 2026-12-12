import { AlertTriangle, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AssignmentAllowedFileType, AssignmentDefaults } from '../model/types';
import { temporaryBlueprintId, type ClientBlueprintItem } from '../model/blueprint';

function fileTypeSelectionKey(types: AssignmentAllowedFileType[]) {
  const ordered = ['PDF', 'IMAGE', 'PRESENTATION'].filter((type) =>
    types.includes(type as AssignmentAllowedFileType),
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
  items: ClientBlueprintItem[];
  onChange: (items: ClientBlueprintItem[]) => void;
  defaults: AssignmentDefaults;
  busy: boolean;
  archived: boolean;
  errors: Record<string, string>;
}

export function AssignmentTemplateBlueprintEditor({
  items,
  onChange,
  defaults,
  busy,
  archived,
  errors,
}: Props) {
  const limits = defaults.limits;
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  const hasOther = items.some((item) => item.type === 'TEXT' || item.type === 'FILE_UPLOAD');
  const mixed = hasChoice && hasOther;
  const atLimit = items.length >= limits.maxItems;

  const updateItem = (index: number, item: ClientBlueprintItem) => {
    const next = [...items];
    next[index] = item;
    onChange(next);
  };

  const addItem = (type: 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD') => {
    if (archived || atLimit) return;
    if (type === 'SINGLE_CHOICE' && hasOther) return;
    if (type !== 'SINGLE_CHOICE' && hasChoice) return;
    let item: ClientBlueprintItem;
    if (type === 'SINGLE_CHOICE') {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        options: [
          { text: '', isCorrect: true },
          { text: '', isCorrect: false },
        ],
      };
    } else if (type === 'TEXT') {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        config: { maxLength: limits.text.maxLength },
      };
    } else {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        config: {
          maxFiles: limits.fileUpload.minFiles,
          maxSizeMb: limits.fileUpload.minSizeMb,
          allowedTypes: limits.fileUpload.allowedTypes,
        },
      };
    }
    onChange([...items, item]);
  };

  return (
    <section className="rounded-[20px] border border-gray-200 bg-white p-5.5">
      <div>
        <h2 className="text-[17px] font-bold text-brand-navy">Blueprint</h2>
        <p className="mt-1 text-[13px] text-gray-500">
          Items appear to students in this order.{' '}
          {items.length
            ? `${String(items.length)} ${items.length === 1 ? 'item' : 'items'} so far.`
            : 'Nothing added yet.'}
        </p>
      </div>
      {mixed && (
        <Alert className="mt-4">
          Single-choice items cannot be mixed with text or file-upload items.
        </Alert>
      )}
      {errors.blueprint && <p className="mt-3 text-xs text-danger">{errors.blueprint}</p>}
      {items.length === 0 ? (
        <div className="px-5 py-7 text-center">
          <div className="relative mx-auto h-18 w-24" aria-hidden="true">
            <span className="absolute left-1 top-1.5 size-10 rounded-full bg-[#FF6955]" />
            <span className="absolute left-8.5 top-6.5 size-9.5 -rotate-10 rounded-[11px] bg-[#62CABD]" />
            <span className="absolute left-14.5 top-0 border-x-19 border-b-33 border-x-transparent border-b-[#F2C13B]" />
            <span className="absolute left-16 top-11 h-3.5 w-7 rounded-t-[28px] bg-[#F293D5]" />
          </div>
          <h3 className="mt-2 text-[19px] font-bold text-brand-navy">Start your blueprint</h3>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-gray-500">
            Add a Single choice, Text or File upload item. A blueprint is either all Single choice
            or all Text and File upload.
          </p>
        </div>
      ) : (
        <ol className="mt-4 grid gap-3.5">
          {items.map((item, index) => (
            <fieldset
              key={item.clientId}
              disabled={busy || archived}
              className="grid gap-3.5 rounded-[18px] border-[1.5px] border-gray-200 p-4"
            >
              <legend className="sr-only">Item {String(index + 1)}</legend>
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid size-7.5 shrink-0 place-items-center rounded-full text-[13px] font-bold ${
                    item.type === 'SINGLE_CHOICE'
                      ? 'bg-[#62CABD]'
                      : item.type === 'TEXT'
                        ? 'bg-[#F2C13B]'
                        : 'bg-[#F293D5]'
                  }`}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <b className="text-[14px]">
                  {item.type === 'SINGLE_CHOICE'
                    ? 'Single choice'
                    : item.type === 'TEXT'
                      ? 'Text'
                      : 'File upload'}
                </b>
                <div className="ml-auto flex gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9.5 p-0"
                    aria-label={`Move item ${String(index + 1)} up`}
                    disabled={index === 0}
                    onClick={() => {
                      if (index > 0) {
                        const next = [...items];
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        onChange(next);
                      }
                    }}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9.5 p-0"
                    aria-label={`Move item ${String(index + 1)} down`}
                    disabled={index === items.length - 1}
                    onClick={() => {
                      if (index < items.length - 1) {
                        const next = [...items];
                        [next[index], next[index + 1]] = [next[index + 1], next[index]];
                        onChange(next);
                      }
                    }}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9.5 p-0"
                    aria-label={`Remove item ${String(index + 1)}`}
                    onClick={() => {
                      onChange(items.filter((_, itemIndex) => itemIndex !== index));
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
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
                        updateItem(index, { ...item, prompt: event.target.value });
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
                        updateItem(index, { ...item, prompt: event.target.value });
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
                            updateItem(index, { ...item, options });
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
                            updateItem(index, { ...item, options });
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="size-9.5 p-0"
                          aria-label={`Remove option ${String(optionIndex + 1)}`}
                          disabled={item.options.length <= limits.options.min}
                          onClick={() => {
                            const options = item.options.filter(
                              (_, candidateIndex) => candidateIndex !== optionIndex,
                            );
                            updateItem(index, { ...item, options });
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
                      variant="outline"
                      className="w-fit rounded-full"
                      onClick={() => {
                        const options = [...item.options, { text: '', isCorrect: false }];
                        updateItem(index, { ...item, options });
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
                          : (item.config?.maxLength ?? limits.text.maxLength) ===
                              limits.text.maxLength
                            ? 'Paragraph'
                            : `Custom (${String(item.config?.maxLength ?? limits.text.maxLength)} characters)`
                      }
                      placeholder="Select response size"
                      onChange={(value) => {
                        updateItem(index, {
                          ...item,
                          config: { maxLength: Number(value) },
                        });
                      }}
                      useSearch={(search) =>
                        staticOptionSearch(
                          [
                            { value: '500', label: 'Short answer' },
                            {
                              value: String(limits.text.maxLength),
                              label: 'Paragraph',
                            },
                            ...((item.config?.maxLength ?? limits.text.maxLength) !== 500 &&
                            (item.config?.maxLength ?? limits.text.maxLength) !==
                              limits.text.maxLength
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
                          updateItem(index, {
                            ...item,
                            config: {
                              ...item.config,
                              maxFiles: Number(event.target.value),
                            },
                          });
                        }}
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Maximum size (MiB)"
                    error={errors[`item-${String(index)}-size`]}
                  >
                    {(aria) => (
                      <Input
                        {...aria}
                        type="number"
                        min={limits.fileUpload.minSizeMb}
                        max={limits.fileUpload.maxSizeMb}
                        value={item.config.maxSizeMb}
                        onChange={(event) => {
                          updateItem(index, {
                            ...item,
                            config: {
                              ...item.config,
                              maxSizeMb: Number(event.target.value),
                            },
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
                          option.types.every((type) =>
                            limits.fileUpload.allowedTypes.includes(type),
                          ),
                        );
                        return (
                          <AsyncSelect
                            {...aria}
                            value={selectionKey}
                            initialLabel={selectedOption?.label ?? 'Any supported file type'}
                            placeholder="Select accepted files"
                            onChange={(value) => {
                              const option = fileOptions.find(
                                (candidate) => candidate.value === value,
                              );
                              updateItem(index, {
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
            </fieldset>
          ))}
        </ol>
      )}
      {!archived && (
        <div className="mt-4 flex flex-wrap gap-2.5" role="group" aria-label="Add an item">
          {(['SINGLE_CHOICE', 'TEXT', 'FILE_UPLOAD'] as const).map((type) => (
            <Button
              key={type}
              type="button"
              variant="outline"
              className="rounded-full border-gray-200 bg-white px-4.5"
              disabled={
                busy ||
                atLimit ||
                (type === 'SINGLE_CHOICE' && hasOther) ||
                (type !== 'SINGLE_CHOICE' && hasChoice)
              }
              onClick={() => {
                addItem(type);
              }}
            >
              <Plus className="size-4" />
              {type === 'SINGLE_CHOICE'
                ? 'Single choice'
                : type === 'TEXT'
                  ? 'Text'
                  : 'File upload'}
            </Button>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <p className="mt-4 flex items-start gap-2 text-[13px] text-gray-500">
          <AlertTriangle className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
          {mixed
            ? 'Remove every item of the other type before mixing blueprint types.'
            : hasChoice
              ? 'This is a Single choice blueprint, so Text and File upload are unavailable.'
              : 'Text and File upload items can’t be mixed with Single choice.'}
        </p>
      )}
    </section>
  );
}
